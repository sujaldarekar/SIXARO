
import cv2
import time


class Webcam:

    def __init__(self, camera_index=0):
        self.cap = cv2.VideoCapture(camera_index)

        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

        if not self.cap.isOpened():
            raise RuntimeError("SIXARO: Webcam not detected!")

        print("SIXARO: Webcam connected successfully!")

    def get_frame(self):
        ret, frame = self.cap.read()

        if not ret:
            return None

        return cv2.flip(frame, 1)

    def release(self):
        self.cap.release()
        cv2.destroyAllWindows()


def main():
    camera = Webcam()
    previous_time = time.perf_counter()

    try:
        while True:
            frame = camera.get_frame()

            if frame is None:
                print("Camera frame unavailable")
                break

            current_time = time.perf_counter()
            fps = 1 / max(current_time - previous_time, 0.0001)
            previous_time = current_time

            cv2.putText(
                frame,
                "SIXARO | CAMERA TEST",
                (25, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                1,
                (0, 255, 0),
                2
            )

            cv2.putText(
                frame,
                f"FPS: {fps:.1f}",
                (25, 80),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 255, 255),
                2
            )

            cv2.imshow("SIXARO - Live Camera", frame)

            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

    finally:
        camera.release()


if __name__ == "__main__":
    main()
