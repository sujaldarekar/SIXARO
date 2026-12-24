import unittest

import cv2
import numpy as np

from detection.pen_detector import PenDetector


class PreprocessingTests(unittest.TestCase):
    def test_reused_input_matches_original_letterbox(self):
        rng = np.random.default_rng(125)
        detector = PenDetector()
        storage = None
        for height, width in [(480, 640), (641, 359), (416, 416), (719, 1280), (480, 640)]:
            frame = rng.integers(0, 256, (height, width, 3), dtype=np.uint8)
            scale = min(416 / width, 416 / height)
            w, h = int(width * scale), int(height * scale)
            x, y = (416-w)//2, (416-h)//2
            canvas = np.full((416, 416, 3), 114, dtype=np.uint8)
            canvas[y:y+h, x:x+w] = cv2.resize(frame, (w, h))
            rgb = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
            actual, *metadata = detector.preprocess(frame)
            np.testing.assert_array_equal(actual, rgb.transpose(2, 0, 1)[None], strict=True)
            self.assertEqual(metadata, [scale, x, y, width, height])
            self.assertTrue(actual.flags.c_contiguous)
            if storage is not None:
                self.assertIs(actual, storage)
            storage = actual
