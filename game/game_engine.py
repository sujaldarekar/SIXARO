
import time
from game.ball import CricketBall


class CricketGameEngine:

    def __init__(self, width=640, height=480):

        self.width = width
        self.height = height

        self.ball = CricketBall(width, height)

        self.score = 0
        self.wickets = 0
        self.balls = 0
        self.max_balls = 6

        self.game_state = "READY"

        self.last_delivery = 0
        self.delivery_delay = 1.5

        self.message = "Press SPACE to start"

    def start_delivery(self):

        if self.game_state == "GAME_OVER":
            return False

        if self.balls >= self.max_balls:
            self.game_state = "GAME_OVER"
            self.message = "INNINGS COMPLETE"
            return False

        if self.ball.active:
            return False

        success = self.ball.deliver()

        if success:
            self.game_state = "BOWLING"
            self.message = "BALL DELIVERED"
            self.last_delivery = time.perf_counter()

        return success

    def update(self):

        if self.game_state == "BOWLING":

            self.ball.update()

            if self.ball.delivered:

                self.balls += 1
                self.game_state = "READY"

                self.message = "Delivery completed"

                self.last_delivery = time.perf_counter()

        if self.balls >= self.max_balls:
            self.game_state = "GAME_OVER"
            self.message = "INNINGS COMPLETE"

    def add_runs(self, runs):

        if self.game_state != "BOWLING":
            return False

        if runs not in (0, 1, 2, 3, 4, 6):
            return False

        self.score += runs

        self.ball.active = False
        self.ball.delivered = True

        self.balls += 1
        self.game_state = "READY"

        self.message = f"{runs} RUNS!"

        if self.balls >= self.max_balls:
            self.game_state = "GAME_OVER"
            self.message = "INNINGS COMPLETE"

        return True

    def add_wicket(self):

        if self.game_state != "BOWLING":
            return False

        self.wickets += 1

        self.ball.active = False
        self.ball.delivered = True

        self.balls += 1
        self.game_state = "READY"

        self.message = "WICKET!"

        if self.balls >= self.max_balls:
            self.game_state = "GAME_OVER"
            self.message = "INNINGS COMPLETE"

        return True

    def reset(self):

        self.ball.reset()

        self.score = 0
        self.wickets = 0
        self.balls = 0

        self.game_state = "READY"
        self.last_delivery = 0

        self.message = "Press SPACE to start"

    def get_score(self):

        return {
            "score": self.score,
            "wickets": self.wickets,
            "balls": self.balls,
            "max_balls": self.max_balls,
            "state": self.game_state,
            "message": self.message
        }
