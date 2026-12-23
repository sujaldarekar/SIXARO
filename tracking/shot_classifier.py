
import time


class ShotClassifier:

    def __init__(self, cooldown=0.45):

        self.cooldown = cooldown
        self.last_shot_time = 0

        self.drive_speed = 250
        self.rotation_speed = 75
        self.defensive_speed = 45

    def classify(self, motion):

        if motion is None:
            return "NO MOVEMENT"

        speed = motion["speed"]
        angular_speed = abs(motion["angular_speed"])

        if speed < self.defensive_speed and angular_speed < 30:
            return "STATIONARY"

        now = time.perf_counter()

        if now - self.last_shot_time < self.cooldown:
            return "WAITING"

        if speed >= self.drive_speed:
            self.last_shot_time = now
            return "DRIVE"

        if angular_speed >= self.rotation_speed:
            self.last_shot_time = now
            return "ROTATION"

        if speed >= self.defensive_speed:
            return "DEFENSIVE"

        return "STATIONARY"

    def reset(self):
        self.last_shot_time = 0
