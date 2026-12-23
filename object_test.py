
import cv2
import traceback
from tracking.object_selector import ObjectSelector

def main():
    camera = None

    try:
        print("1. Starting SIXARO...")

        camera = cv2.VideoCapture(0, cv2.CAP_DSHOW)

        print("2. Camera opened:", camera.isOpened())

        if not camera.isOpened():
            input("Camera unavailable. Press Enter...")
            return

        selector = ObjectSelector()
        print("3. ObjectSelector initialized.")

        while True:
            success, frame = camera.read()

            if not success:
                print("ERROR: Frame unavailable")
                break

            print("4. Frame received")

            frame = cv2.flip(frame, 1)

            frame = selector.update(frame)

            cv2.imshow("SIXARO Tracking", frame)

            key = cv2.waitKey(1) & 0xFF

            if key == ord("q"):
                print("Q pressed. Closing...")
                break

    except Exception:
        traceback.print_exc()

    finally:
        if camera is not None:
            camera.release()

        cv2.destroyAllWindows()

        print("5. Program stopped.")
        input("Press Enter to close terminal...")

if __name__ == "__main__":
    main()
