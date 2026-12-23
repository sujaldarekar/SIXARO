
import cv2
import numpy as np
import math


class PenGeometryTracker:

    def __init__(self, smoothing=0.45):

        self.smoothing = smoothing

        self.previous_a = None
        self.previous_b = None
        self.previous_angle = None

        self.min_length = 25
        self.min_aspect_ratio = 2.0

    def reset(self):

        self.previous_a = None
        self.previous_b = None
        self.previous_angle = None

    def smooth_point(self, previous, current):

        current = np.array(current, dtype=np.float32)

        if previous is None:
            return current

        return (
            self.smoothing * previous
            + (1 - self.smoothing) * current
        )

    def estimate(self, frame, box):

        if box is None:
            return None

        height, width = frame.shape[:2]

        x, y, w, h = map(int, box)

        x1 = max(0, x)
        y1 = max(0, y)
        x2 = min(width, x + w)
        y2 = min(height, y + h)

        if x2 <= x1 or y2 <= y1:
            return None

        roi = frame[y1:y2, x1:x2]

        gray = cv2.cvtColor(
            roi,
            cv2.COLOR_BGR2GRAY
        )

        gray = cv2.GaussianBlur(
            gray,
            (5, 5),
            0
        )

        edges = cv2.Canny(
            gray,
            50,
            150
        )

        kernel = np.ones((3, 3), np.uint8)

        edges = cv2.morphologyEx(
            edges,
            cv2.MORPH_CLOSE,
            kernel
        )

        contours, _ = cv2.findContours(
            edges,
            cv2.RETR_EXTERNAL,
            cv2.CHAIN_APPROX_SIMPLE
        )

        best_contour = None
        best_score = 0

        for contour in contours:

            area = cv2.contourArea(contour)

            if area < 5:
                continue

            rect = cv2.minAreaRect(contour)

            rect_w, rect_h = rect[1]

            long_side = max(rect_w, rect_h)
            short_side = min(rect_w, rect_h)

            if long_side < self.min_length:
                continue

            aspect_ratio = (
                long_side / max(short_side, 1)
            )

            if aspect_ratio < self.min_aspect_ratio:
                continue

            score = area * aspect_ratio

            if score > best_score:
                best_score = score
                best_contour = contour

        if best_contour is None:
            return None

        rect = cv2.minAreaRect(best_contour)

        corners = cv2.boxPoints(rect)
        corners = corners.astype(np.float32)

        distances = []

        for i in range(4):

            next_i = (i + 1) % 4

            distance = np.linalg.norm(
                corners[i] - corners[next_i]
            )

            distances.append(
                (distance, i, next_i)
            )

        distances.sort(reverse=True)

        _, i, j = distances[0]

        point_a = corners[i]
        point_b = corners[j]

        point_a += [x1, y1]
        point_b += [x1, y1]

        # Keep endpoint orientation consistent.
        if self.previous_a is not None:

            direct_distance = (
                np.linalg.norm(point_a - self.previous_a)
                + np.linalg.norm(point_b - self.previous_b)
            )

            reverse_distance = (
                np.linalg.norm(point_b - self.previous_a)
                + np.linalg.norm(point_a - self.previous_b)
            )

            if reverse_distance < direct_distance:
                point_a, point_b = point_b, point_a

        point_a = self.smooth_point(
            self.previous_a,
            point_a
        )

        point_b = self.smooth_point(
            self.previous_b,
            point_b
        )

        self.previous_a = point_a.copy()
        self.previous_b = point_b.copy()

        ax, ay = map(int, point_a)
        bx, by = map(int, point_b)

        center_x = int((ax + bx) / 2)
        center_y = int((ay + by) / 2)

        length = float(
            math.hypot(bx - ax, by - ay)
        )

        angle = float(
            math.degrees(
                math.atan2(by - ay, bx - ax)
            )
        )

        self.previous_angle = angle

        return {
            "endpoint_a": (ax, ay),
            "endpoint_b": (bx, by),
            "center": (center_x, center_y),
            "angle": round(angle, 2),
            "length": round(length, 2)
        }
