
import cv2

from detection.pen_detector import PenDetector
from tracking.pen_geometry import PenGeometryTracker
from tracking.pen_trajectory import PenTrajectory
from tracking.shot_classifier import ShotClassifier


def main():

    cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

    if not cap.isOpened():
        print("ERROR: Webcam not found.")
        return

    detector = PenDetector()
    geometry = PenGeometryTracker()
    trajectory = PenTrajectory()
    classifier = ShotClassifier()

    print("\nSIXARO: Shot Classification Diagnostic")
    print("Q: Quit | R: Reset")
    print("-" * 55)

    try:

        while True:

            ret, frame = cap.read()

            if not ret:
                break

            frame = cv2.flip(frame, 1)

            detections = detector.detect(frame)

            shot = "NO MOVEMENT"
            speed = 0.0
            angular_speed = 0.0

            if detections:

                box = detections[0]["box"]

                result = geometry.estimate(
                    frame,
                    box
                )

                if result is not None:

                    motion = trajectory.update(result)

                    shot = classifier.classify(motion)

                    speed = motion["speed"]
                    angular_speed = motion["angular_speed"]

                    ax, ay = result["endpoint_a"]
                    bx, by = result["endpoint_b"]

                    cv2.rectangle(
                        frame,
                        (box[0], box[1]),
                        (box[0] + box[2], box[1] + box[3]),
                        (0, 255, 0),
                        2
                    )

                    cv2.line(
                        frame,
                        (ax, ay),
                        (bx, by),
                        (0, 255, 255),
                        3
                    )

                    cv2.circle(
                        frame,
                        result["center"],
                        5,
                        (255, 255, 255),
                        -1
                    )

                    print(
                        f"Speed: {speed:8.1f} px/s | "
                        f"Rotation: {angular_speed:8.1f} deg/s | "
                        f"Shot: {shot}"
                    )

                else:

                    trajectory.update(None)

            else:

                trajectory.update(None)

                cv2.putText(
                    frame,
                    "PEN NOT DETECTED",
                    (15, 35),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (0, 0, 255),
                    2
                )

            cv2.putText(
                frame,
                f"SHOT: {shot}",
                (15, 35),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.9,
                (0, 255, 0),
                2
            )

            cv2.putText(
                frame,
                f"Speed: {speed:.1f} px/s",
                (15, 75),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (255, 255, 255),
                2
            )

            cv2.putText(
                frame,
                f"Rotation: {angular_speed:.1f} deg/s",
                (15, 110),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (255, 255, 255),
                2
            )

            cv2.putText(
                frame,
                "Q: Quit | R: Reset",
                (15, 455),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                (255, 255, 255),
                1
            )

            cv2.imshow(
                "SIXARO Shot Classifier Diagnostic",
                frame
            )

            key = cv2.waitKey(1) & 0xFF

            if key == ord("q"):
                break

            elif key == ord("r"):
                geometry.reset()
                trajectory.reset()
                classifier.reset()
                print("\nSIXARO: Tracking reset.")

    finally:

        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
