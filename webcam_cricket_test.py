
import cv2
import numpy as np
import time

from game.webcam_batting import WebcamBatting
from game.game_engine import CricketGameEngine
from game.batting_controller import BattingController
from game.batting_zone import BattingZone
from game.renderer import CricketRenderer


def check_bat_ball_collision(ball, bat_box, tolerance=18):

    if not ball.active or bat_box is None:
        return False

    x, y = ball.get_position()

    bx, by, bw, bh = bat_box

    # Expand the bat bounding box slightly.
    left = bx - tolerance
    right = bx + bw + tolerance

    top = by - tolerance
    bottom = by + bh + tolerance

    # Check whether the ball centre is inside the expanded box.
    return (
        left <= x <= right
        and top <= y <= bottom
    )


def main():

    webcam = None

    try:

        webcam = WebcamBatting()

        engine = CricketGameEngine()
        controller = BattingController()
        zone = BattingZone()
        renderer = CricketRenderer()

        print("SIXARO MATCH STARTED")
        print("SPACE: Start delivery")
        print("R: Reset match")
        print("Q: Quit")

        running = True

        while running:

            # 1. Webcam detection
            webcam_result = webcam.update()

            if webcam_result is None:
                break

            swing_detected = webcam_result["swing_detected"]
            bat_box = webcam_result["tracking_box"]

            # 2. Update ball movement
            engine.update()

            # 3. Check batting zone
            ball_in_zone = zone.check_ball(engine.ball)

            # 4. Check actual bat-ball contact
            bat_ball_contact = check_bat_ball_collision(
                engine.ball,
                bat_box
            )

            # 5. Validate swing and contact
            valid_contact = (
                ball_in_zone
                and bat_ball_contact
            )

            shot_played = controller.update(
                swing_detected,
                valid_contact,
                engine.ball.active,
                engine.ball.y
            )

            # 6. Award runs only after contact
            if shot_played:

                engine.add_runs(1)

                print("SIXARO: BAT-BALL CONTACT!")
                print("SIXARO: 1 RUN")

            # 7. Automatic delivery
            if (
                engine.game_state == "READY"
                and not engine.ball.active
                and engine.balls < engine.max_balls
                and time.perf_counter() - engine.last_delivery
                >= engine.delivery_delay
            ):

                engine.start_delivery()

            # 8. Draw cricket ground
            frame = np.zeros(
                (480, 640, 3),
                dtype=np.uint8
            )

            renderer.draw_ground(frame)

            zone.draw(frame)

            renderer.draw_ball(
                frame,
                engine.ball
            )

            # Draw detected bat position for debugging.
            if bat_box is not None:

                bx, by, bw, bh = bat_box

                color = (
                    (0, 255, 0)
                    if bat_ball_contact
                    else (255, 0, 255)
                )

                cv2.rectangle(
                    frame,
                    (bx, by),
                    (bx + bw, by + bh),
                    color,
                    2
                )

                cv2.putText(
                    frame,
                    "CONTACT" if bat_ball_contact else "BAT TRACKED",
                    (bx, max(20, by - 10)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.5,
                    color,
                    2
                )

            # Show contact status.
            status = (
                "BAT-BALL CONTACT!"
                if bat_ball_contact
                else "WAITING FOR CONTACT"
            )

            cv2.putText(
                frame,
                status,
                (350, 75),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                (0, 255, 0) if bat_ball_contact else (255, 255, 255),
                2
            )

            # 9. Scoreboard
            game_data = engine.get_score()

            renderer.draw_scoreboard(
                frame,
                game_data
            )

            cv2.imshow(
                "SIXARO Cricket Match",
                frame
            )

            # 10. Keyboard controls
            key = cv2.waitKey(1) & 0xFF

            if key == ord("q"):

                running = False

            elif key == ord("r"):

                engine.reset()
                controller.reset()
                zone.reset()

                print("SIXARO: MATCH RESET")

            elif (
                key == ord(" ")
                and engine.game_state == "READY"
            ):

                engine.start_delivery()

    finally:

        if webcam is not None:
            webcam.close()

        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
