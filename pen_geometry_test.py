
import cv2

from detection.pen_detector import PenDetector
from tracking.pen_geometry import PenGeometryTracker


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

    print("SIXARO: Pen Geometry Test Started")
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

                result = geometry.estimate(
                    frame,
                    box
                )

                x, y, w, h = box

                cv2.rectangle(
                    frame,
                    (x, y),
                    (x + w, y + h),
                    (0, 255, 0),
                    2
                )

                if result is not None:

                    ax, ay = result["endpoint_a"]
                    bx, by = result["endpoint_b"]

                    cx, cy = result["center"]

                    # Draw estimated pen axis.
                    cv2.line(
                        frame,
                        (ax, ay),
                        (bx, by),
                        (0, 255, 255),
                        3
                    )

                    # Draw endpoints.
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

                    # Draw centre.
                    cv2.circle(
                        frame,
                        (cx, cy),
                        5,
                        (255, 255, 255),
                        -1
                    )

                    cv2.putText(
                        frame,
                        f"Angle: {result['angle']:.1f}",
                        (15, 30),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (255, 255, 255),
                        2
                    )

                    cv2.putText(
                        frame,
                        f"Length: {result['length']:.1f}px",
                        (15, 60),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (255, 255, 255),
                        2
                    )

                else:

                    cv2.putText(
                        frame,
                        "GEOMETRY NOT FOUND",
                        (15, 30),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.6,
                        (0, 0, 255),
                        2
                    )

            else:

                cv2.putText(
                    frame,
                    "PEN NOT DETECTED",
                    (15, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (0, 0, 255),
                    2
                )

            cv2.imshow(
                "SIXARO Pen Geometry",
                frame
            )

            key = cv2.waitKey(1) & 0xFF

            if key == ord("q"):
                break

            elif key == ord("r"):
                geometry.reset()
                print("Geometry reset.")

    finally:

        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
