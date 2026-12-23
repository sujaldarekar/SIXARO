
import cv2

from detection.pen_detector import PenDetector
from tracking.pen_motion_tracker import PenMotionTracker
from detection.onnx_swing_detector import ONNXSwingDetector


def main():

    detector = PenDetector()
    tracker = PenMotionTracker()
    swing_detector = ONNXSwingDetector()

    cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)

    if not cap.isOpened():
        print("Webcam unavailable")
        return

    print("SIXARO Swing Detection Started")
    print("Move the pen quickly to test.")
    print("Press Q to quit.")

    try:

        while True:

            ret, frame = cap.read()

            if not ret:
                break

            frame = cv2.flip(frame, 1)

            detections = detector.detect(frame)

            motion = None
            swing = False
            swing_speed = 0

            if detections:

                x, y, w, h = detections[0]["box"]

                motion = tracker.update((x, y, w, h))

                cv2.rectangle(
                    frame,
                    (x, y),
                    (x + w, y + h),
                    (0, 255, 0),
                    2
                )

            else:

                tracker.update(None)

            swing, swing_speed = swing_detector.update(motion)

            if motion:

                cv2.putText(
                    frame,
                    f"Speed: {motion['speed']} px/s",
                    (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (255, 255, 0),
                    2
                )

                cv2.putText(
                    frame,
                    f"Direction: {motion['direction']}",
                    (10, 60),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (255, 255, 0),
                    2
                )

            if swing:

                cv2.putText(
                    frame,
                    "SWING DETECTED!",
                    (140, 220),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    1,
                    (0, 255, 0),
                    3
                )

                print(
                    f"SWING DETECTED | Speed: {swing_speed} px/s"
                )

            cv2.imshow("SIXARO - Swing Detection", frame)

            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

    finally:

        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
