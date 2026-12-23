
import time
import math
from collections import deque


class PenMotionTracker:

    def __init__(self, history_size=3, max_gap=0.18):
        self.max_gap = max_gap
        self.positions = deque(maxlen=history_size)
        self.reset()

    def reset(self):
        self.positions.clear()
        self.missing = False
        self.last_position = None
        self.speed = 0.0
        self.direction = "STATIONARY"

    def update(self, box, timestamp=None):

        current_time = time.perf_counter() if timestamp is None else timestamp
        if (self.missing or box is None) and self.last_position and current_time - self.last_position[2] > self.max_gap:
            self.reset()

        if box is None:
            self.missing = True
            self.speed = 0.0
            self.direction = "STATIONARY"
            return None

        x, y, w, h = box

        center_x = x + w / 2
        center_y = y + h / 2

        self.positions.append(
            (center_x, center_y, current_time)
        )

        if self.last_position is None or self.missing:
            self.missing = False
            self.last_position = (
                center_x,
                center_y,
                current_time
            )
            return None

        previous_x, previous_y, previous_time = self.last_position

        dx = center_x - previous_x
        dy = center_y - previous_y
        dt = current_time - previous_time

        self.last_position = (
            center_x,
            center_y,
            current_time
        )

        if dt <= 0:
            return None

        distance = math.sqrt(dx ** 2 + dy ** 2)

        self.speed = distance / dt

        # Direction detection
        if distance < 3:
            self.direction = "STATIONARY"

        elif abs(dx) > abs(dy):
            if dx > 0:
                self.direction = "RIGHT"
            else:
                self.direction = "LEFT"

        else:
            if dy > 0:
                self.direction = "DOWN"
            else:
                self.direction = "UP"

        return {
            "x": int(center_x),
            "y": int(center_y),
            "speed": round(self.speed, 2),
            "direction": self.direction
        }
