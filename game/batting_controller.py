
import time


class BattingController:

    def __init__(self):

        self.swing_active = False
        self.shot_played = False

        self.shot_time = 0
        self.last_result = "WAITING"

        self.cooldown = 1.0

        self.timing = "WAITING"
        self.timing_score = 0

        # Ideal contact position
        self.ideal_y = 325

        # Timing tolerance in pixels
        self.perfect_range = 15
        self.early_range = 35

    def update(
        self,
        swing_detected,
        ball_in_zone,
        ball_active,
        ball_y=None
    ):

        current_time = time.perf_counter()

        if not ball_active:

            self.swing_active = False
            self.shot_played = False

            self.last_result = "WAITING"
            self.timing = "WAITING"
            self.timing_score = 0

            return False

        if (
            swing_detected
            and ball_in_zone
            and not self.shot_played
            and current_time - self.shot_time >= self.cooldown
        ):

            self.swing_active = True
            self.shot_played = True

            self.shot_time = current_time

            if ball_y is None:
                ball_y = self.ideal_y

            difference = ball_y - self.ideal_y

            if abs(difference) <= self.perfect_range:

                self.timing = "PERFECT"
                self.timing_score = 100

            elif difference < -self.perfect_range:

                self.timing = "EARLY"
                self.timing_score = 60

            else:

                self.timing = "LATE"
                self.timing_score = 30

            self.last_result = self.timing

            print(
                f"SIXARO: {self.timing} SHOT "
                f"| Timing Score: {self.timing_score}"
            )

            return True

        self.swing_active = False

        return False

    def get_result(self):

        return self.last_result

    def get_timing(self):

        return {
            "timing": self.timing,
            "timing_score": self.timing_score
        }

    def reset(self):

        self.swing_active = False
        self.shot_played = False

        self.shot_time = 0
        self.last_result = "WAITING"

        self.timing = "WAITING"
        self.timing_score = 0
