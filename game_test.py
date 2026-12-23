
import cv2

from game.game_engine import CricketGameEngine
from game.renderer import CricketRenderer
from game.batting_zone import BattingZone
from game.batting_controller import BattingController


WIDTH = 640
HEIGHT = 480


def main():

    game = CricketGameEngine(WIDTH, HEIGHT)
    renderer = CricketRenderer(WIDTH, HEIGHT)

    batting_zone = BattingZone()
    batting_controller = BattingController()

    print("\n========== SIXARO BATTING TEST ==========")
    print("SPACE = Deliver ball")
    print("1, 2, 3 = Runs")
    print("4 = Four")
    print("6 = Six")
    print("W = Wicket")
    print("R = Reset")
    print("Q = Quit")
    print("=========================================")

    while True:

        frame = renderer.draw_ground(
            cv2.UMat(
                HEIGHT,
                WIDTH,
                cv2.CV_8UC3
            ).get()
        )

        game.update()

        ball_in_zone = batting_zone.check_ball(game.ball)

        # Draw batting zone.
        batting_zone.draw(frame)

        # Draw cricket ball.
        renderer.draw_ball(frame, game.ball)

        # Get scoreboard.
        game_data = game.get_score()
        renderer.draw_scoreboard(frame, game_data)

        # Display batting zone status.
        if ball_in_zone:

            cv2.putText(
                frame,
                "BALL IN BATTING ZONE!",
                (160, 440),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.65,
                (0, 255, 0),
                2
            )

        # Display batting controller status.
        cv2.putText(
            frame,
            batting_controller.get_result(),
            (270, 65),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.6,
            (255, 255, 255),
            2
        )

        cv2.imshow("SIXARO - Batting Controller Test", frame)

        key = cv2.waitKey(1) & 0xFF

        if key == ord(" "):

            batting_zone.reset()
            batting_controller.reset()

            game.start_delivery()

        elif key == ord("1"):
            game.add_runs(1)

        elif key == ord("2"):
            game.add_runs(2)

        elif key == ord("3"):
            game.add_runs(3)

        elif key == ord("4"):
            game.add_runs(4)

        elif key == ord("6"):
            game.add_runs(6)

        elif key == ord("w"):
            game.add_wicket()

        elif key == ord("r"):

            game.reset()
            batting_zone.reset()
            batting_controller.reset()

        elif key == ord("q"):
            break

    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
