
import cv2
import time

from detection.hand_detector import HandDetector
from tracking.pen_tracker import PenTracker
from detection.swing_detector import SwingDetector


def main():

    cv2.setUseOptimized(True)

    cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    cap.set(cv2.CAP_PROP_FPS, 30)
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

    if not cap.isOpened():
        print("ERROR: Webcam not found.")
        return

    hand_detector = HandDetector()
    tracker = PenTracker()
    swing_detector = SwingDetector()

    selected = False

    fps = 0
    previous_time = time.perf_counter()

    swing_message_until = 0

    print("\n================================")
    print("       SIXARO MOTION SYSTEM")
    print("================================")
    print("S = Select pen")
    print("R = Reset tracking")
    print("Q = Quit")
    print("================================\n")

    try:

        while True:

            ret, frame = cap.read()

            if not ret:
                print("ERROR: Cannot read webcam.")
                break

            frame = cv2.flip(frame, 1)

            tracking_box = None
            tracking_success = False

            swing_detected = False
            speed = 0

            # ---------------------------------
            # HAND DETECTION BEFORE SELECTION
            # ---------------------------------

            if not selected:

                frame, landmarks = hand_detector.detect(frame)

                cv2.putText(
                    frame,
                    "Press S to select your pen",
                    (15, 35),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (255, 255, 255),
                    2
                )

            # ---------------------------------
            # PEN TRACKING
            # ---------------------------------

            else:

                tracking_box, tracking_success = tracker.update(frame)

                if tracking_box is not None:

                    swing_detected, speed = swing_detector.update(
                        tracking_box,
                        tracking_success
                    )

                    x, y, w, h = map(int, tracking_box)

                    if tracking_success:
                        box_color = (0, 255, 0)
                        status = "TRACKING"
                    else:
                        box_color = (0, 165, 255)
                        status = "PREDICTING"

                    cv2.rectangle(
                        frame,
                        (x, y),
                        (x + w, y + h),
                        box_color,
                        2
                    )

                    center_x = x + w // 2
                    center_y = y + h // 2

                    cv2.circle(
                        frame,
                        (center_x, center_y),
                        5,
                        (255, 0, 255),
                        -1
                    )

                    cv2.putText(
                        frame,
                        status,
                        (15, 70),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        box_color,
                        2
                    )

                else:

                    swing_detector.reset()

                    selected = False

                    cv2.putText(
                        frame,
                        "TRACKING LOST - SELECT AGAIN",
                        (15, 70),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (0, 0, 255),
                        2
                    )

                # ---------------------------------
                # SWING DETECTION
                # ---------------------------------

                if swing_detected:

                    swing_message_until = time.perf_counter() + 0.8

                    print(
                        f"Possible swing detected | "
                        f"Speed: {speed:.1f} px/s"
                    )

                if time.perf_counter() < swing_message_until:

                    cv2.putText(
                        frame,
                        "SWING DETECTED!",
                        (15, 110),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.9,
                        (0, 255, 255),
                        3
                    )

                # ---------------------------------
                # SPEED DISPLAY
                # ---------------------------------

                cv2.putText(
                    frame,
                    f"Movement: {speed:.1f} px/s",
                    (15, 35),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.65,
                    (255, 255, 255),
                    2
                )

            # ---------------------------------
            # FPS
            # ---------------------------------

            current_time = time.perf_counter()
            delta = current_time - previous_time

            if delta > 0:
                current_fps = 1 / delta
                fps = 0.9 * fps + 0.1 * current_fps

            previous_time = current_time

            cv2.putText(
                frame,
                f"FPS: {fps:.1f}",
                (500, 35),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (0, 255, 0),
                2
            )

            # ---------------------------------
            # DISPLAY
            # ---------------------------------

            cv2.imshow(
                "SIXARO - Pen Tracking and Swing Detection",
                frame
            )

            key = cv2.waitKey(1) & 0xFF

            # ---------------------------------
            # SELECT PEN
            # ---------------------------------

            if key == ord("s") and not selected:

                roi = cv2.selectROI(
                    "Select Your Pen",
                    frame,
                    fromCenter=False,
                    showCrosshair=True
                )

                cv2.destroyWindow("Select Your Pen")

                if roi[2] > 0 and roi[3] > 0:

                    success = tracker.start(frame, roi)

                    if success:

                        swing_detector.reset()
                        selected = True

                        print("Pen selected successfully.")

                    else:

                        print("Pen selection failed.")

            # ---------------------------------
            # RESET
            # ---------------------------------

            elif key == ord("r"):

                tracker.stop()
                swing_detector.reset()

                selected = False

                print("Tracking reset. Press S to select again.")

            # ---------------------------------
            # EXIT
            # ---------------------------------

            elif key == ord("q"):

                print("Closing SIXARO...")
                break

    finally:

        cap.release()

        hand_detector.close()

        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
