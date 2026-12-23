
import cv2

from detection.pen_detector import PenDetector
from tracking.pen_geometry import PenGeometryTracker
from game.virtual_bat import VirtualBat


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
    virtual_bat = VirtualBat()

    print("SIXARO: Virtual Bat Test")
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

                virtual_bat.update(result)

            else:

                virtual_bat.update(None)

            bat = virtual_bat.get_data()

            if bat is not None:

                ax, ay = bat["endpoint_a"]
                bx, by = bat["endpoint_b"]

                cx, cy = bat["center"]

                # Virtual bat body.
                cv2.line(
                    frame,
                    (ax, ay),
                    (bx, by),
                    (0, 255, 0),
                    8
                )

                # Bat endpoints.
                cv2.circle(
                    frame,
                    (ax, ay),
                    7,
                    (255, 0, 0),
                    -1
                )

                cv2.circle(
                    frame,
                    (bx, by),
                    7,
                    (0, 0, 255),
                    -1
                )

                # Bat centre.
                cv2.circle(
                    frame,
                    (cx, cy),
                    5,
                    (255, 255, 255),
                    -1
                )

                cv2.putText(
                    frame,
                    f"BAT ANGLE: {bat['angle']:.1f}",
                    (15, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (255, 255, 255),
                    2
                )

                cv2.putText(
                    frame,
                    f"BAT LENGTH: {bat['length']:.1f}px",
                    (15, 60),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (255, 255, 255),
                    2
                )

                cv2.putText(
                    frame,
                    "VIRTUAL BAT ACTIVE",
                    (15, 100),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (0, 255, 0),
                    2
                )

            else:

                cv2.putText(
                    frame,
                    "BAT NOT TRACKED",
                    (15, 35),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (0, 0, 255),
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
                "SIXARO Virtual Bat",
                frame
            )

            key = cv2.waitKey(1) & 0xFF

            if key == ord("q"):
                break

            elif key == ord("r"):
                geometry.reset()
                virtual_bat.reset()
                print("Virtual bat reset.")

    finally:

        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
