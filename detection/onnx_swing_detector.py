
import time
import math
from collections import deque


class ONNXSwingDetector:

    def __init__(
        self,
        min_speed=220,
        min_distance=25,
        history_size=5,
        cooldown=0.7,
        max_gap=0.18,
        rearm_ratio=0.7
    ):

        self.min_speed = min_speed
        self.min_distance = min_distance

        self.positions = deque(maxlen=history_size)

        self.cooldown = cooldown
        self.max_gap = max_gap
        self.rearm_ratio = rearm_ratio
        self.interrupted = False
        self.confirm_reacquisition = False
        self.armed = True
        self.last_swing_time = 0
        self.recognition_ms = None

        self.last_direction = "STRAIGHT"
        self.last_speed = 0.0
        self.power_speed = None

    def update(self, motion, timestamp=None):

        now = time.perf_counter() if timestamp is None else timestamp
        if self.positions and now - self.positions[-1][2] > self.max_gap:
            self.positions.clear()
            self.armed = True
            self.confirm_reacquisition = False
            self.last_speed = 0.0
        if motion is None:
            self.interrupted = True
            return False, 0

        x = motion["x"]
        y = motion["y"]

        # Translate the short pre-gap path onto the new anchor. Neither the
        # unknown jump nor time spent invisible contributes to measured speed.
        if self.interrupted:
            self.interrupted = False
            if self.positions:
                px, py, pt = self.positions[-1]
                self.positions = deque(
                    ((x + u - px, y + v - py, now + t - pt)
                     for u, v, t in self.positions),
                    maxlen=self.positions.maxlen
                )
                self.confirm_reacquisition = True
                return False, 0
        if self.confirm_reacquisition:
            self.confirm_reacquisition = False
            px, py, pt = self.positions[-1]
            # Old motion alone cannot fire a swing. Require fresh motion
            # above threshold in the same direction, or start a new path.
            ox, oy, _ = self.positions[0]
            if (math.hypot(x-px, y-py) < self.min_speed * (now-pt)
                    or (x-px)*(px-ox) + (y-py)*(py-oy) <= 0):
                self.positions.clear()
                self.positions.append((px, py, pt))
        if not self.armed:
            if self.positions:
                px, py, pt = self.positions[-1]
                if math.hypot(x - px, y - py) <= self.min_speed * self.rearm_ratio * (now - pt):
                    self.armed = True
            self.positions.clear()
        self.positions.append((x, y, now))

        # Keep just the most recent anchor until another swing is eligible.
        if self.last_swing_time and now - self.last_swing_time < self.cooldown:
            self.positions.clear()
            self.positions.append((x, y, now))
            return False, 0
        if len(self.positions) < 3:
            return False, 0
        first = self.positions[0]
        last = self.positions[-1]

        elapsed = last[2] - first[2]

        if elapsed <= 0:
            return False, 0

        dx = last[0] - first[0]
        dy = last[1] - first[1]

        distance = math.hypot(dx, dy)

        # Calculate actual travelled distance across the window.
        path_distance = 0
        segments = []

        for i in range(1, len(self.positions)):

            previous = self.positions[i - 1]
            current = self.positions[i]

            length = math.hypot(
                current[0] - previous[0],
                current[1] - previous[1]
            )
            path_distance += length
            segments.append(length)

        speed = path_distance / elapsed

        self.last_speed = speed

        swing_detected = (
            speed >= self.min_speed
            and distance >= self.min_distance
        )

        if not swing_detected:
            return False, round(speed, 2)

        # Classify the dominant movement direction.
        if abs(dx) >= abs(dy) * 0.65 and abs(dx) >= 12:

            self.last_direction = (
                "RIGHT" if dx > 0 else "LEFT"
            )

        else:

            self.last_direction = "STRAIGHT"

        self.last_swing_time = now
        self.armed = False
        # Keep recognition unchanged. Limit the influence of one box jump
        # on power unless a second segment supports the same movement.
        largest, runner_up = sorted(segments, reverse=True)[:2]
        limit = max(self.min_speed * elapsed * 1.5, 2 * runner_up)
        filtered = path_distance - max(0, largest - limit)
        self.power_speed = round(filtered / elapsed, 2)
        try:
            self.recognition_ms = self._estimate_recognition(now)
        except Exception:
            # A failed measurement must never consume a confirmed swing.
            self.recognition_ms = None

        self.positions.clear()
        self.positions.append((x, y, now))

        return True, round(speed, 2)

    def _estimate_recognition(self, now):
        # Estimate onset from the first moving segment of this confirmation
        # window. Stationary samples before the gesture aren't input latency.
        for i in range(1, len(self.positions)):
            px, py, pt = self.positions[i - 1]
            cx, cy, ct = self.positions[i]
            if math.hypot(cx - px, cy - py) >= max(3, self.min_speed * (ct - pt) / 2):
                return round((now - pt) * 1000, 2)
        return None

    def get_direction(self):

        return self.last_direction

    def reset(self):

        self.power_speed = None
        self.recognition_ms = None
        self.positions.clear()
        self.interrupted = False
        self.confirm_reacquisition = False
        self.armed = True

        self.last_swing_time = 0
        self.last_direction = "STRAIGHT"
        self.last_speed = 0.0
