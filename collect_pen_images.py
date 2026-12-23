
import cv2
import os
import time

SAVE_DIR = "dataset/images"

os.makedirs(SAVE_DIR, exist_ok=True)

cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)

cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)

if not cap.isOpened():
    print("ERROR: Webcam not found.")
    exit()

count = len([
    f for f in os.listdir(SAVE_DIR)
    if f.lower().endswith((".jpg", ".png"))
])

print("SIXARO PEN DATASET COLLECTION")
print("C = Capture image")
print("Q = Quit")

while True:

    ret, frame = cap.read()

    if not ret:
        break

    frame = cv2.flip(frame, 1)

    display = frame.copy()

    cv2.putText(
        display,
        f"Images: {count}",
        (15, 35),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.8,
        (0, 255, 0),
        2
    )

    cv2.putText(
        display,
        "C: Capture | Q: Quit",
        (15, 70),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.6,
        (255, 255, 255),
        2
    )

    cv2.imshow("SIXARO Dataset Collection", display)

    key = cv2.waitKey(1) & 0xFF

    if key == ord("c"):

        filename = f"pen_{int(time.time() * 1000)}.jpg"
        filepath = os.path.join(SAVE_DIR, filename)

        if cv2.imwrite(filepath, frame):
            count += 1
            print(f"Saved image {count}: {filename}")

    elif key == ord("q"):
        break

cap.release()
cv2.destroyAllWindows()

print(f"\nTotal images collected: {count}")
