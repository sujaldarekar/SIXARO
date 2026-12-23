
import cv2

from detection.pen_detector import PenDetector
from tracking.pen_geometry import PenGeometryTracker
from tracking.pen_trajectory import PenTrajectory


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

    print("SIXARO: Pen Trajectory Test")
    print("Q: Quit | R: Reset")

    try:

        while True:

            ret, frame = cap.read()

            if not ret:
                break

            frame = cv2.flip(frame, 1)

            detections = detector.detect(frame)

            if detections:

                box = detections[0]["box"]

                result = geometry.estimate(frame, box)

                if result is not None:

                    motion = trajectory.update(result)

                    ax, ay = result["endpoint_a"]
                    bx, by = result["endpoint_b"]
                    cx, cy = result["center"]

                    cv2.line(
                        frame,
                        (ax, ay),
                        (bx, by),
                        (0, 255, 255),
                        3
                    )

                    cv2.circle(
                        frame,
                        (cx, cy),
                        6,
                        (255, 255, 255),
                        -1
                    )

                    cv2.putText(
                        frame,
                        f"Pen Speed: {motion['speed']:.1f} px/s",
                        (15, 30),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (255, 255, 255),
                        2
                    )

                    cv2.putText(
                        frame,
                        f"Rotation: {motion['angular_speed']:.1f} deg/s",
                        (15, 60),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (0, 255, 255),
                        2
                    )

                    cv2.putText(
                        frame,
                        f"Angle: {motion['angle']:.1f} deg",
                        (15, 90),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (0, 255, 0),
                        2
                    )

                else:
                    trajectory.update(None)

            else:
                trajectory.update(None)

                cv2.putText(
                    frame,
                    "PEN NOT DETECTED",
                    (15, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (0, 0, 255),
                    2
                )

            cv2.imshow("SIXARO Trajectory Test", frame)

            key = cv2.waitKey(1) & 0xFF

            if key == ord("q"):
                break

            elif key == ord("r"):
                geometry.reset()
                trajectory.reset()
                print("Trajectory reset.")

    finally:

        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
