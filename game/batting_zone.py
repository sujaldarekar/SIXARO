
import math


class BattingZone:

    def __init__(self):

        # Batting area on the lower end of the pitch.
        self.center_x = 320
        self.center_y = 325

        self.width = 150
        self.height = 90

        self.ball_detected = False

    def check_ball(self, ball):

        if not ball.active:
            self.ball_detected = False
            return False

        x, y = ball.get_position()

        left = self.center_x - self.width // 2
        right = self.center_x + self.width // 2

        top = self.center_y - self.height // 2
        bottom = self.center_y + self.height // 2

        inside = (
            left <= x <= right
            and top <= y <= bottom
        )

        self.ball_detected = inside

        return inside

    def draw(self, frame):

        import cv2

        left = self.center_x - self.width // 2
        right = self.center_x + self.width // 2

        top = self.center_y - self.height // 2
        bottom = self.center_y + self.height // 2

        color = (
            (0, 255, 0)
            if self.ball_detected
            else (0, 200, 255)
        )

        cv2.rectangle(
            frame,
            (left, top),
            (right, bottom),
            color,
            2
        )

        cv2.putText(
            frame,
            "BATTING ZONE",
            (left, top - 10),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            color,
            2
        )

        return frame

    def reset(self):

        self.ball_detected = False
