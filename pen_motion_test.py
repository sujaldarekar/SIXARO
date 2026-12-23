
import cv2

from detection.pen_detector import PenDetector
from tracking.pen_motion_tracker import PenMotionTracker


def main():

    detector = PenDetector()
    motion_tracker = PenMotionTracker()

    cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

    if not cap.isOpened():
        print("ERROR: Webcam not available")
        return

    print("SIXARO Motion Tracking Started")
    print("Press Q to quit")

    try:

        while True:

            ret, frame = cap.read()

            if not ret:
                print("ERROR: Cannot read webcam frame")
                break

            frame = cv2.flip(frame, 1)

            detections = detector.detect(frame)

            if detections:

                detection = detections[0]

                x, y, w, h = detection["box"]
                confidence = detection["confidence"]

                motion = motion_tracker.update(
                    (x, y, w, h)
                )

                cv2.rectangle(
                    frame,
                    (x, y),
                    (x + w, y + h),
                    (0, 255, 0),
                    2
                )

                cv2.putText(
                    frame,
                    f"Confidence: {confidence:.2f}",
                    (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (0, 255, 0),
                    2
                )

                if motion:

                    cv2.putText(
                        frame,
                        f"Speed: {motion['speed']} px/s",
                        (10, 60),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (255, 255, 0),
                        2
                    )

                    cv2.putText(
                        frame,
                        f"Direction: {motion['direction']}",
                        (10, 90),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (255, 255, 0),
                        2
                    )

                    cv2.circle(
                        frame,
                        (motion["x"], motion["y"]),
                        5,
                        (0, 0, 255),
                        -1
                    )

            else:

                motion_tracker.update(None)

                cv2.putText(
                    frame,
                    "PEN NOT DETECTED",
                    (10, 40),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (0, 0, 255),
                    2
                )

            cv2.imshow(
                "SIXARO - Motion Tracking",
                frame
            )

            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

    finally:

        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
