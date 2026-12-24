
import cv2
import time
import uuid

from detection.pen_detector import PenDetector
from tracking.pen_motion_tracker import PenMotionTracker
from detection.onnx_swing_detector import ONNXSwingDetector


class WebcamUnavailable(RuntimeError):
    """The capture device could not be opened."""


class WebcamBatting:

    def __init__(self, camera_index=0, *, show_window=True):

        self.show_window = show_window
        self.preview_enabled = True
        self.preview_frame = None
        self.cap = cv2.VideoCapture(
            camera_index,
            cv2.CAP_DSHOW
        )

        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        self.cap.set(cv2.CAP_PROP_FPS, 30)
        self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

        if not self.cap.isOpened():
            self.cap.release()
            raise WebcamUnavailable("SIXARO: Webcam not found.")

        try:
            self.detector = PenDetector()
        except Exception:
            self.cap.release()
            raise
        self.motion_tracker = PenMotionTracker()
        self.swing_detector = ONNXSwingDetector(max_gap=self.motion_tracker.max_gap)
        self.last_seen = None

        self.running = True
        self.session_id = uuid.uuid4().hex
        self.frame_seq = 0
        self.previous_capture = None
        self.frame_period = 0.0
        self.swing_id = 0
        self.selected = False

        self.swing_detected = False
        self.speed = 0.0
        self.tracking_box = None

        self.swing_direction = "STRAIGHT"

        self.swing_message_until = 0

        print("SIXARO: ONNX webcam batting initialized.")

    def set_preview_enabled(self, enabled):
        self.preview_enabled = bool(enabled)

    def update(self):

        if not self.running:
            return None

        read_start = time.perf_counter()
        ret, frame = self.cap.read()
        captured = time.perf_counter()
        capture_ms = time.time_ns() // 1_000_000
        if self.previous_capture is not None:
            period = captured - self.previous_capture
            self.frame_period = 0.85 * (self.frame_period or period) + 0.15 * period
        self.previous_capture = captured
        self.frame_seq += 1
        detected_ms = None
        swing_speed = 0.0

        if not ret or frame is None or not frame.size:
            self.running = False
            return None

        frame = cv2.flip(frame, 1)
        preview_frame = frame if self.preview_enabled or self.show_window else None

        self.swing_detected = False
        self.speed = 0.0
        self.tracking_box = None

        if self.last_seen is not None and captured - self.last_seen > self.motion_tracker.max_gap:
            self.detector.reset()
            self.motion_tracker.reset()
            self.swing_detector.update(None, captured)
            self.last_seen = None
        detection_start = time.perf_counter()
        detections = self.detector.detect(frame)
        detection_ms = (time.perf_counter() - detection_start) * 1000
        tracking_ms = recognition_cpu_ms = 0.0

        motion = None

        if detections:
            self.last_seen = captured

            detection = detections[0]

            x, y, w, h = map(int, detection["box"])
            confidence = detection["confidence"]

            self.tracking_box = (x, y, w, h)
            self.selected = True

            track_start = time.perf_counter()
            motion = self.motion_tracker.update(
                self.tracking_box, captured
            )
            recognition_start = time.perf_counter()
            tracking_ms = (recognition_start - track_start) * 1000

            if motion is None:
                # First observation is a position anchor, never an event.
                self.swing_detector.update({"x": int(x + w/2), "y": int(y + h/2)}, captured)
            else:

                self.speed = motion["speed"]

                self.swing_detected, swing_speed = (
                    self.swing_detector.update(motion, captured)
                )

                if self.swing_detected:

                    # Get direction from complete swing history.
                    self.swing_direction = (
                        self.swing_detector.get_direction()
                    )

                    self.swing_id += 1
                    detected_ms = time.time_ns() // 1_000_000

            recognition_cpu_ms = (time.perf_counter() - recognition_start) * 1000
            if preview_frame is not None:
                cv2.rectangle(
                    preview_frame,
                    (x, y),
                    (x + w, y + h),
                    (0, 255, 0),
                    2
                )

                if motion:
                    cv2.circle(
                        preview_frame,
                        (motion["x"], motion["y"]),
                        5,
                        (255, 0, 255),
                        -1
                    )
                    cv2.putText(
                        preview_frame,
                        f"Direction: {motion['direction']}",
                        (15, 90),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (255, 255, 0),
                        2
                    )

                cv2.putText(
                    preview_frame,
                    f"Pen Confidence: {confidence:.2f}",
                    (15, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (0, 255, 0),
                    2
                )
                cv2.putText(
                    preview_frame,
                    f"Movement: {self.speed:.1f} px/s",
                    (15, 60),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (255, 255, 255),
                    2
                )
                cv2.putText(
                    preview_frame,
                    f"Shot Direction: {self.swing_direction}",
                    (15, 120),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (0, 255, 255),
                    2
                )

        else:

            self.selected = False

            self.motion_tracker.update(None, captured)
            self.swing_detector.update(None, captured)

            if preview_frame is not None:
                cv2.putText(
                    preview_frame,
                    "PEN NOT DETECTED",
                    (15, 40),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (0, 0, 255),
                    2
                )

        if self.swing_detected:

            self.swing_message_until = (
                time.perf_counter() + 0.8
            )


        if time.perf_counter() < self.swing_message_until:
            if preview_frame is not None:
                cv2.putText(
                    preview_frame,
                    "SWING DETECTED!",
                    (15, 155),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.8,
                    (0, 255, 255),
                    2
                )

        self.preview_frame = preview_frame
        if self.show_window:
            cv2.putText(frame, "R: Reset | Q: Quit", (15, 455),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
            cv2.imshow("SIXARO Webcam Batting", frame)
            key = cv2.waitKey(1) & 0xFF
            if key == ord("r"):
                self.reset()
            elif key == ord("q"):
                self.running = False

        return {
            "session_id": self.session_id,
            "frame_seq": self.frame_seq,
            "swing_id": self.swing_id if self.swing_detected else None,
            "capture_ms": capture_ms,
            "read_ms": round((captured - read_start) * 1000, 2),
            "detection_ms": round(detection_ms, 2),
            "tracking_ms": round(tracking_ms, 3),
            "recognition_cpu_ms": round(recognition_cpu_ms, 3),
            "recognition_ms": getattr(self.swing_detector, "recognition_ms", None) if self.swing_detected else None,
            "camera_fps": round(1 / self.frame_period, 1) if self.frame_period else 0,
            "inference_ms": getattr(self.detector, "inference_ms", None),
            "armed": self.swing_detector.armed,
            "processing_ms": round((time.perf_counter() - captured) * 1000, 2),
            "detected_ms": detected_ms if self.swing_detected else None,
            "swing_speed": swing_speed if self.swing_detected else 0.0,
            "power_speed": getattr(self.swing_detector, "power_speed", None) if self.swing_detected else None,
            "swing_detected": self.swing_detected,
            "swing_direction": self.swing_direction,
            "direction": self.motion_tracker.direction,
            "speed": self.speed,
            "tracking_box": self.tracking_box,
            "selected": self.selected
        }

    def reset(self):

        self.last_seen = None
        self.detector.reset()
        self.motion_tracker.reset()
        self.swing_detector.reset()

        self.selected = False
        self.swing_detected = False
        self.speed = 0.0
        self.tracking_box = None

        self.swing_direction = "STRAIGHT"
        self.swing_message_until = 0

        print("SIXARO: Tracking reset.")

    def close(self):

        self.running = False

        self.cap.release()
        self.preview_frame = None
        if self.show_window:
            cv2.destroyAllWindows()
