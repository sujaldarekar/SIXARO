
import cv2
import mediapipe as mp


class HandDetector:
    def __init__(self):
        self.base_options = mp.tasks.BaseOptions
        self.vision = mp.tasks.vision

        options = self.vision.HandLandmarkerOptions(
            base_options=self.base_options(
                model_asset_path="models/hand_landmarker.task"
            ),
            running_mode=self.vision.RunningMode.VIDEO,
            num_hands=1,
            min_hand_detection_confidence=0.6,
            min_hand_presence_confidence=0.6,
            min_tracking_confidence=0.6
        )

        self.detector = self.vision.HandLandmarker.create_from_options(
            options
        )

        self.timestamp = 0

    def detect(self, frame, draw=True):
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

        mp_image = mp.Image(
            image_format=mp.ImageFormat.SRGB,
            data=rgb
        )

        self.timestamp += 33

        results = self.detector.detect_for_video(
            mp_image,
            self.timestamp
        )

        if results.hand_landmarks and draw:
            height, width, _ = frame.shape

            for hand in results.hand_landmarks:
                for point in hand:
                    x = int(point.x * width)
                    y = int(point.y * height)

                    cv2.circle(frame, (x, y), 4, (0, 255, 0), -1)

        return frame, results.hand_landmarks

    def close(self):
        self.detector.close()
