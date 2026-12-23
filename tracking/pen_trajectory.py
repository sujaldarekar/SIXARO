
import time
import math
from collections import deque


class PenTrajectory:

    def __init__(self, history_size=5):

        self.history = deque(maxlen=history_size)

    def update(self, geometry):

        if geometry is None:
            self.history.clear()
            return None

        now = time.perf_counter()

        center_x, center_y = geometry["center"]
        angle = geometry["angle"]

        self.history.append({
            "x": center_x,
            "y": center_y,
            "angle": angle,
            "time": now
        })

        if len(self.history) < 2:
            return self.get_data(0, 0)

        first = self.history[0]
        last = self.history[-1]

        elapsed = last["time"] - first["time"]

        if elapsed <= 0:
            return self.get_data(0, 0)

        dx = last["x"] - first["x"]
        dy = last["y"] - first["y"]

        distance = math.hypot(dx, dy)

        speed = distance / elapsed

        angle_change = (
            last["angle"] - first["angle"] + 180
        ) % 360 - 180

        angular_speed = angle_change / elapsed

        return self.get_data(speed, angular_speed)

    def get_data(self, speed, angular_speed):

        latest = self.history[-1] if self.history else None

        return {
            "center": (
                (latest["x"], latest["y"])
                if latest else None
            ),
            "speed": round(speed, 2),
            "angular_speed": round(angular_speed, 2),
            "angle": latest["angle"] if latest else None
        }

    def reset(self):
        self.history.clear()
