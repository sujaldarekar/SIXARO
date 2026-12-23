
import cv2
import math


class CricketRenderer:

    def __init__(self, width=640, height=480):

        self.width = width
        self.height = height

    def draw_ground(self, frame):

        # Ground
        frame[:] = (45, 110, 45)

        # Outer boundary
        cv2.ellipse(
            frame,
            (self.width // 2, self.height // 2 + 40),
            (290, 210),
            0, 0, 360,
            (80, 170, 80),
            2
        )

        # Pitch
        cv2.rectangle(
            frame,
            (210, 70),
            (430, 420),
            (125, 105, 75),
            -1
        )

        cv2.rectangle(
            frame,
            (210, 70),
            (430, 420),
            (190, 170, 125),
            2
        )

        # Creases
        cv2.line(
            frame,
            (195, 110),
            (445, 110),
            (255, 255, 255),
            2
        )

        cv2.line(
            frame,
            (195, 380),
            (445, 380),
            (255, 255, 255),
            2
        )

        # Stumps
        self.draw_stumps(frame, 320, 125)
        self.draw_stumps(frame, 320, 365)

        return frame

    def draw_stumps(self, frame, x, y):

        for offset in [-10, 0, 10]:

            cv2.line(
                frame,
                (x + offset, y - 12),
                (x + offset, y + 12),
                (230, 230, 230),
                4
            )

        cv2.line(
            frame,
            (x - 13, y - 14),
            (x + 13, y - 14),
            (230, 230, 230),
            3
        )

    def draw_ball(self, frame, ball):

        if not ball.active:
            return frame

        x, y = ball.get_position()

        cv2.circle(
            frame,
            (x, y),
            ball.radius,
            (30, 30, 230),
            -1
        )

        cv2.circle(
            frame,
            (x, y),
            ball.radius,
            (255, 255, 255),
            1
        )

        return frame

    def draw_scoreboard(self, frame, game_data):

        score_text = (
            f"Score: {game_data['score']}/"
            f"{game_data['wickets']}"
        )

        balls_text = (
            f"Balls: {game_data['balls']}/"
            f"{game_data['max_balls']}"
        )

        cv2.rectangle(
            frame,
            (10, 10),
            (250, 95),
            (25, 25, 25),
            -1
        )

        cv2.putText(
            frame,
            score_text,
            (20, 42),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.8,
            (255, 255, 255),
            2
        )

        cv2.putText(
            frame,
            balls_text,
            (20, 76),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.65,
            (200, 200, 200),
            2
        )

        cv2.putText(
            frame,
            game_data["message"],
            (270, 35),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (0, 255, 255),
            2
        )

        return frame
