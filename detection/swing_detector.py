
import time
import math
from collections import deque


class SwingDetector:

    def __init__(
        self,
        history_size=6,
        min_speed=250,
        min_distance=35
    ):
        self.positions = deque(maxlen=history_size)

        self.min_speed = min_speed
        self.min_distance = min_distance

        self.last_swing_time = 0
        self.cooldown = 1.0

    def update(self, box, tracking_success=True):

        if box is None or not tracking_success:
            self.positions.clear()
            return False, 0

        x, y, w, h = box

        center_x = x + w / 2
        center_y = y + h / 2

        now = time.perf_counter()

        self.positions.append(
            (center_x, center_y, now)
        )

        if len(self.positions) < 2:
            return False, 0

        first = self.positions[0]
        last = self.positions[-1]

        elapsed = last[2] - first[2]

        if elapsed <= 0:
            return False, 0

        distance = math.hypot(
            last[0] - first[0],
            last[1] - first[1]
        )

        speed = distance / elapsed

        detected = (
            distance >= self.min_distance
            and speed >= self.min_speed
            and now - self.last_swing_time >= self.cooldown
        )

        if detected:
            self.last_swing_time = now
            self.positions.clear()

        return detected, speed

    def reset(self):
        self.positions.clear()
        self.last_swing_time = 0
