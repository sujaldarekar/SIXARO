
import cv2
import numpy as np
import math


class ObjectSelector:

    def __init__(self):

        # Background-based object detection
        self.background = cv2.createBackgroundSubtractorMOG2(
            history=300,
            varThreshold=35,
            detectShadows=False
        )

        # CSRT tracker
        self.tracker = None
        self.tracking = False

        # Object position
        self.bbox = None
        self.previous_center = None

        # Reacquisition settings
        self.lost_frames = 0
        self.max_lost_frames = 15

    # -----------------------------------
    # CREATE CSRT TRACKER
    # -----------------------------------

    def create_tracker(self):

        if hasattr(cv2, "TrackerCSRT_create"):
            return cv2.TrackerCSRT_create()

        if hasattr(cv2, "legacy"):
            return cv2.legacy.TrackerCSRT_create()

        raise RuntimeError("CSRT tracker is unavailable.")

    # -----------------------------------
    # DETECT ELONGATED OBJECTS
    # -----------------------------------

    def detect(self, frame):

        mask = self.background.apply(frame)

        kernel = np.ones((3, 3), np.uint8)

        mask = cv2.morphologyEx(
            mask,
            cv2.MORPH_OPEN,
            kernel
        )

        mask = cv2.morphologyEx(
            mask,
            cv2.MORPH_CLOSE,
            kernel
        )

        contours, _ = cv2.findContours(
            mask,
            cv2.RETR_EXTERNAL,
            cv2.CHAIN_APPROX_SIMPLE
        )

        candidates = []

        for contour in contours:

            area = cv2.contourArea(contour)

            if area < 25:
                continue

            rect = cv2.minAreaRect(contour)

            (cx, cy), (width, height), angle = rect

            if width <= 0 or height <= 0:
                continue

            long_side = max(width, height)
            short_side = min(width, height)

            ratio = long_side / short_side

            if ratio < 2.5:
                continue

            if long_side < 30:
                continue

            if long_side > 500:
                continue

            center = (int(cx), int(cy))

            candidates.append({
                "rect": rect,
                "center": center,
                "area": area,
                "ratio": ratio
            })

        if not candidates:
            return None

        # Initial automatic selection
        if self.previous_center is None:

            selected = max(
                candidates,
                key=lambda c: c["ratio"] * math.sqrt(c["area"])
            )

        else:

            # Find the closest candidate to the last position
            selected = min(
                candidates,
                key=lambda c: math.dist(
                    c["center"],
                    self.previous_center
                )
            )

            distance = math.dist(
                selected["center"],
                self.previous_center
            )

            if distance > 180:
                return None

        return selected

    # -----------------------------------
    # INITIALIZE TRACKER
    # -----------------------------------

    def start_tracking(self, frame, result):

        rect = result["rect"]

        points = cv2.boxPoints(rect)
        points = np.int32(points)

        x, y, w, h = cv2.boundingRect(points)

        # Add padding around the object
        padding = 15

        x = max(0, x - padding)
        y = max(0, y - padding)

        w = min(frame.shape[1] - x, w + padding * 2)
        h = min(frame.shape[0] - y, h + padding * 2)

        if w < 10 or h < 10:
            return

        self.bbox = (x, y, w, h)

        self.tracker = self.create_tracker()

        self.tracker.init(frame, self.bbox)

        self.tracking = True
        self.lost_frames = 0

        self.previous_center = (
            x + w / 2,
            y + h / 2
        )

        print("SIXARO: Object tracking initialized.")

    # -----------------------------------
    # UPDATE TRACKER
    # -----------------------------------

    def update(self, frame):

        if not self.tracking:

            result = self.detect(frame)

            if result is not None:

                self.start_tracking(frame, result)

            else:

                self.lost_frames += 1

                if self.lost_frames > self.max_lost_frames:
                    self.previous_center = None

        else:

            success, new_bbox = self.tracker.update(frame)

            if success:

                x, y, w, h = map(int, new_bbox)

                if (
                    w > 0 and h > 0
                    and x >= 0 and y >= 0
                    and x + w <= frame.shape[1]
                    and y + h <= frame.shape[0]
                ):

                    self.bbox = (x, y, w, h)

                    self.previous_center = (
                        x + w / 2,
                        y + h / 2
                    )

                    self.lost_frames = 0

                else:
                    self.tracking = False
                    self.tracker = None
                    self.lost_frames = 0

            else:

                print("SIXARO: Tracking lost. Searching again.")

                self.tracking = False
                self.tracker = None
                self.bbox = None
                self.lost_frames = 0

        self.draw(frame)

        return frame

    # -----------------------------------
    # DRAW TRACKING BOX
    # -----------------------------------

    def draw(self, frame):

        if self.tracking and self.bbox is not None:

            x, y, w, h = self.bbox

            cv2.rectangle(
                frame,
                (x, y),
                (x + w, y + h),
                (0, 255, 0),
                2
            )

            cv2.putText(
                frame,
                "SIXARO: CSRT TRACKING",
                (20, 35),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 255, 0),
                2
            )

            cx = x + w // 2
            cy = y + h // 2

            cv2.circle(
                frame,
                (cx, cy),
                5,
                (0, 0, 255),
                -1
            )

        else:

            cv2.putText(
                frame,
                "SEARCHING FOR OBJECT...",
                (20, 35),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 0, 255),
                2
            )

        return frame
