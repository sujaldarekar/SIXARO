
import cv2
import numpy as np


class PenTracker:

    def __init__(self):
        self.tracker = None
        self.kalman = None
        self.active = False
        self.lost_frames = 0
        self.max_lost_frames = 5

        self._create_kalman()

    def _create_kalman(self):

        self.kalman = cv2.KalmanFilter(8, 4)

        self.kalman.transitionMatrix = np.array([
            [1, 0, 1, 0, 0, 0, 0, 0],
            [0, 1, 0, 1, 0, 0, 0, 0],
            [0, 0, 1, 0, 0, 0, 0, 0],
            [0, 0, 0, 1, 0, 0, 0, 0],
            [0, 0, 0, 0, 1, 0, 1, 0],
            [0, 0, 0, 0, 0, 1, 0, 1],
            [0, 0, 0, 0, 0, 0, 1, 0],
            [0, 0, 0, 0, 0, 0, 0, 1]
        ], dtype=np.float32)

        self.kalman.measurementMatrix = np.array([
            [1, 0, 0, 0, 0, 0, 0, 0],
            [0, 1, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 1, 0, 0, 0],
            [0, 0, 0, 0, 0, 1, 0, 0]
        ], dtype=np.float32)

        self.kalman.processNoiseCov = (
            np.eye(8, dtype=np.float32) * 0.03
        )

        self.kalman.measurementNoiseCov = (
            np.eye(4, dtype=np.float32) * 5
        )

        self.kalman.errorCovPost = np.eye(
            8, dtype=np.float32
        )

    def start(self, frame, box):

        x, y, w, h = map(int, box)

        if w <= 0 or h <= 0:
            return False

        self.stop()
        self._create_kalman()

        self.tracker = cv2.TrackerCSRT_create()

        self.tracker.init(frame, (x, y, w, h))

        cx = x + w / 2
        cy = y + h / 2

        self.kalman.statePost = np.array([
            [cx], [cy], [0], [0],
            [w], [h], [0], [0]
        ], dtype=np.float32)

        self.active = True
        self.lost_frames = 0

        return True

    def update(self, frame):

        if not self.active or self.tracker is None:
            return None, False

        success, measured_box = self.tracker.update(frame)

        if success:

            x, y, w, h = measured_box

            measurement = np.array([
                [x + w / 2],
                [y + h / 2],
                [w],
                [h]
            ], dtype=np.float32)

            self.kalman.correct(measurement)

            self.lost_frames = 0

            x = max(0, int(x))
            y = max(0, int(y))

            w = min(int(w), frame.shape[1] - x)
            h = min(int(h), frame.shape[0] - y)

            return (x, y, w, h), True

        prediction = self.kalman.predict()

        self.lost_frames += 1

        if self.lost_frames > self.max_lost_frames:
            self.active = False
            return None, False

        cx = float(prediction[0, 0])
        cy = float(prediction[1, 0])

        w = max(1, float(prediction[4, 0]))
        h = max(1, float(prediction[5, 0]))

        x = int(cx - w / 2)
        y = int(cy - h / 2)

        x = max(0, min(x, frame.shape[1] - 1))
        y = max(0, min(y, frame.shape[0] - 1))

        w = min(int(w), frame.shape[1] - x)
        h = min(int(h), frame.shape[0] - y)

        return (x, y, w, h), False

    def stop(self):

        self.tracker = None
        self.active = False
        self.lost_frames = 0
