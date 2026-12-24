
import cv2
import time
import numpy as np
import onnxruntime as ort


class PenDetector:

    def __init__(
        self,
        model_path="runs/detect/runs/sixaro_pen/weights/best.onnx",
        inference_threads=0, smoothing=0.65
    ):

        self.input_size = 416
        self._canvas = np.empty((self.input_size, self.input_size, 3), np.uint8)
        self._input = np.empty((1, 3, self.input_size, self.input_size), np.float32)
        self.confidence_threshold = 0.35
        self.tracking_threshold = 0.25
        self.iou_threshold = 0.45

        # Higher alpha follows the current detection more quickly.
        self.smoothing = smoothing
        self.inference_ms = 0.0

        self.previous_box = None
        self.previous_center = None

        self.lost_frames = 0
        self.max_lost_frames = 6

        self.max_match_distance = 220

        options = ort.SessionOptions()
        # Camera reads leave gaps between runs. Sleep instead of busy-waiting.
        options.add_session_config_entry("session.intra_op.allow_spinning", "0")
        options.intra_op_num_threads = inference_threads
        self.session = ort.InferenceSession(
            model_path,
            sess_options=options,
            providers=["CPUExecutionProvider"]
        )

        self.input_name = self.session.get_inputs()[0].name

        print("SIXARO: ONNX Pen Detector Loaded")

    def preprocess(self, frame):
        """Return a borrowed tensor consumed synchronously by detect()."""

        height, width = frame.shape[:2]

        scale = min(
            self.input_size / width,
            self.input_size / height
        )

        new_width = int(width * scale)
        new_height = int(height * scale)

        pad_x = (self.input_size - new_width) // 2
        pad_y = (self.input_size - new_height) // 2

        # Reset the letterbox even if the camera changes aspect ratio.
        self._canvas.fill(114)
        region = self._canvas[
            pad_y:pad_y + new_height,
            pad_x:pad_x + new_width
        ]
        cv2.resize(frame, (new_width, new_height), dst=region)
        # BGR -> RGB and HWC -> CHW are views. Write normalized values directly
        # into contiguous ONNX input storage, avoiding a copy at session.run.
        rgb = self._canvas[:, :, ::-1].transpose(2, 0, 1)
        np.divide(rgb, np.float32(255), out=self._input[0], dtype=np.float32)

        return self._input, scale, pad_x, pad_y, width, height

    def detect(self, frame):

        image, scale, pad_x, pad_y, width, height = (
            self.preprocess(frame)
        )

        started = time.perf_counter()
        outputs = self.session.run(
            None,
            {self.input_name: image}
        )

        self.inference_ms = round((time.perf_counter() - started) * 1000, 2)
        predictions = outputs[0][0].T
        # Filter the one-class output in NumPy before decoding candidate boxes.
        # A weak observation can continue a nearby track but cannot start one.
        threshold = (self.tracking_threshold if self.previous_center is not None
                     and self.lost_frames <= 1 else self.confidence_threshold)
        predictions = predictions[predictions[:, 4] >= threshold]

        boxes = []
        scores = []

        for prediction in predictions:

            center_x, center_y, box_w, box_h, confidence = (
                prediction[:5]
            )

            # Remove letterbox padding and restore original coordinates.
            x1 = (center_x - box_w / 2 - pad_x) / scale
            y1 = (center_y - box_h / 2 - pad_y) / scale

            x2 = (center_x + box_w / 2 - pad_x) / scale
            y2 = (center_y + box_h / 2 - pad_y) / scale

            x1 = int(max(0, min(x1, width - 1)))
            y1 = int(max(0, min(y1, height - 1)))

            x2 = int(max(0, min(x2, width)))
            y2 = int(max(0, min(y2, height)))

            w = x2 - x1
            h = y2 - y1

            if w <= 0 or h <= 0:
                continue

            boxes.append([x1, y1, w, h])
            scores.append(float(confidence))

        if not boxes:
            return self.handle_missing_detection()

        indices = cv2.dnn.NMSBoxes(
            boxes,
            scores,
            threshold,
            self.iou_threshold
        )

        if len(indices) == 0:
            return self.handle_missing_detection()

        indices = np.array(indices).flatten()

        # First detection: use confidence.
        if self.previous_center is None:

            best_index = max(
                indices,
                key=lambda i: scores[i]
            )

        else:

            # Following detections: combine confidence and proximity.
            previous_x, previous_y = self.previous_center

            best_index = None
            best_score = float("-inf")

            for index in indices:

                x, y, w, h = boxes[index]

                center_x = x + w / 2
                center_y = y + h / 2

                distance = np.hypot(
                    center_x - previous_x,
                    center_y - previous_y
                )

                # Avoid switching to a completely unrelated detection.
                if distance > self.max_match_distance:
                    continue
                if scores[index] < self.confidence_threshold:
                    previous_size = max(self.previous_box[2:])
                    if distance > min(65, previous_size * .6) or not (
                        .5 * previous_size <= max(w, h) <= 1.8 * previous_size
                    ):
                        continue

                distance_score = (
                    distance / self.max_match_distance
                )

                selection_score = (
                    scores[index] - 0.35 * distance_score
                )

                if selection_score > best_score:
                    best_score = selection_score
                    best_index = index

            if best_index is None:
                return self.handle_missing_detection()

        current_box = np.array(
            boxes[best_index],
            dtype=np.float32
        )

        if self.previous_box is not None and self.lost_frames == 0:

            # Suppress small stationary jitter, but follow a moving pen closely.
            center = current_box[:2] + current_box[2:] / 2
            shift = np.linalg.norm(center - self.previous_center)
            alpha = self.smoothing
            if shift < 6:
                alpha = min(alpha, .35)
            elif shift > 20 and scores[best_index] >= self.confidence_threshold:
                alpha = max(alpha, .85)
            current_box = alpha * current_box + (1 - alpha) * self.previous_box

        x, y, w, h = map(int, current_box)

        self.previous_box = current_box

        self.previous_center = (
            x + w / 2,
            y + h / 2
        )

        self.lost_frames = 0

        return [{
            "box": (x, y, w, h),
            "confidence": scores[best_index]
        }]

    def handle_missing_detection(self):

        self.lost_frames += 1

        # Preserve tracking reference briefly.
        if self.lost_frames > self.max_lost_frames:

            self.previous_box = None
            self.previous_center = None
            self.lost_frames = 0

        return []

    def reset(self):

        self.previous_box = None
        self.previous_center = None
        self.lost_frames = 0
