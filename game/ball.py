
import math
import time


class CricketBall:

    def __init__(self, width=640, height=480):

        self.width = width
        self.height = height

        self.x = 320.0
        self.y = 125.0

        self.velocity_x = 0.0
        self.velocity_y = 0.0

        self.radius = 8

        self.active = False
        self.delivered = False

        self.speed = 420.0
        self.last_update = time.perf_counter()

    def deliver(
        self,
        start_x=320,
        start_y=125,
        target_x=320,
        target_y=365
    ):

        self.x = float(start_x)
        self.y = float(start_y)

        dx = target_x - start_x
        dy = target_y - start_y

        distance = math.hypot(dx, dy)

        if distance == 0:
            return False

        self.velocity_x = (dx / distance) * self.speed
        self.velocity_y = (dy / distance) * self.speed

        self.active = True
        self.delivered = False

        self.last_update = time.perf_counter()

        return True

    def update(self):

        if not self.active:
            return

        current_time = time.perf_counter()

        dt = current_time - self.last_update
        self.last_update = current_time

        dt = min(dt, 0.04)

        self.x += self.velocity_x * dt
        self.y += self.velocity_y * dt

        # Stop at the batter's crease.
        if self.y >= 365:
            self.y = 365
            self.active = False
            self.delivered = True

    def get_position(self):

        return int(self.x), int(self.y)

    def reset(self):

        self.x = 320.0
        self.y = 125.0

        self.velocity_x = 0.0
        self.velocity_y = 0.0

        self.active = False
        self.delivered = False

        self.last_update = time.perf_counter()
