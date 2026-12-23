
import cv2
from detection.hand_detector import HandDetector

camera = cv2.VideoCapture(0, cv2.CAP_DSHOW)
detector = HandDetector()

print("SIXARO Hand Detection Started")
print("Press Q to exit")

try:
    while True:
        success, frame = camera.read()

        if not success:
            print("Camera error")
            break

        frame = cv2.flip(frame, 1)

        frame, landmarks = detector.detect(frame)

        if landmarks:
            cv2.putText(
                frame,
                "HAND DETECTED",
                (20, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                1,
                (0, 255, 0),
                2
            )
        else:
            cv2.putText(
                frame,
                "SEARCHING FOR HAND",
                (20, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.8,
                (0, 0, 255),
                2
            )

        cv2.imshow("SIXARO - Hand Detection", frame)

        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

finally:
    detector.close()
    camera.release()
    cv2.destroyAllWindows()
