import asyncio
import errno
import io
import json
import unittest
from contextlib import redirect_stderr
from unittest.mock import AsyncMock, patch

import numpy as np

import webcam_server
from detection.pen_detector import PenDetector
from detection.onnx_swing_detector import ONNXSwingDetector
from game.webcam_batting import WebcamBatting
from tracking.pen_motion_tracker import PenMotionTracker


class StabilizationTests(unittest.TestCase):
    @patch("game.webcam_batting.cv2.VideoCapture")
    @patch("game.webcam_batting.PenDetector")
    def test_preview_disabled_does_not_draw_annotations(self, detector, camera):
        camera.return_value.read.return_value = (True, np.zeros((480, 640, 3), np.uint8))
        detector.return_value.detect.return_value = [
            dict(box=(10, 30, 10, 20), confidence=.9)
        ]
        webcam = WebcamBatting(show_window=False)
        webcam.set_preview_enabled(False)
        webcam.update()
        self.assertIsNone(webcam.preview_frame)
    @patch("detection.pen_detector.ort.InferenceSession")
    def test_weak_pen_must_match_a_recent_box(self, session):
        detector = PenDetector()
        frame = np.zeros((416, 416, 3), np.uint8)

        def detect(x, confidence, width=100):
            session.return_value.run.return_value = [
                np.array([[[x], [180], [width], [25], [confidence]]], np.float32)]
            return detector.detect(frame)

        self.assertFalse(detect(100, .29))
        self.assertTrue(detect(100, .40))
        self.assertTrue(detect(105, .29))
        self.assertFalse(detect(230, .29))
        self.assertFalse(detect(105, .29, 15))
        self.assertFalse(detect(110, .29))
        self.assertTrue(detect(110, .8))
        self.assertLessEqual(detect(115, .8)[0]["box"][0], 62)
        self.assertGreaterEqual(detect(160, .8)[0]["box"][0], 100)

    def test_power_speed_limits_isolated_jump_without_changing_recognition(self):
        detector = ONNXSwingDetector()
        for i, x in enumerate([0, 0, 150]):
            fired, speed = detector.update(dict(x=x, y=0), 1+i*.05)
        self.assertTrue(fired)
        self.assertEqual(speed, 1500)
        self.assertEqual(detector.power_speed, 330)
        detector.reset()
        self.assertIsNone(detector.power_speed)
        for i, x in enumerate([0, 40, 80]):
            fired, speed = detector.update(dict(x=x, y=0), 2+i*.05)
        self.assertTrue(fired)
        self.assertEqual(detector.power_speed, speed)

    @patch("game.webcam_batting.cv2.VideoCapture")
    @patch("game.webcam_batting.PenDetector")
    def test_power_is_only_sent_with_recognized_event(self, detector, camera):
        camera.return_value.read.return_value = (True, np.zeros((480, 640, 3), np.uint8))
        detector.return_value.detect.side_effect = [
            [dict(box=(x, 30, 10, 20), confidence=.9)] for x in (10, 50, 90, 90)]
        webcam = WebcamBatting(show_window=False)
        # A consistent capture interval independent of the CPU running the test.
        import itertools
        ticks = itertools.count()
        with patch("game.webcam_batting.time.perf_counter", side_effect=lambda: 1+next(ticks)*.005):
            frames = [webcam.update() for _ in range(4)]
        self.assertEqual([f["swing_id"] for f in frames], [None, None, 1, None])
        self.assertGreater(frames[2]["power_speed"], 220)
        self.assertEqual(frames[2]["power_speed"], frames[2]["swing_speed"])
        self.assertIsNone(frames[3]["power_speed"])

    @patch("game.webcam_batting.cv2.VideoCapture")
    def test_unavailable_camera_released(self, camera):
        camera.return_value.isOpened.return_value = False
        with self.assertRaisesRegex(RuntimeError, "Webcam not found"):
            WebcamBatting()
        camera.return_value.release.assert_called_once()

    def test_measurement_failure_preserves_event(self):
        detector = ONNXSwingDetector()
        with patch.object(detector, "_estimate_recognition", side_effect=ValueError):
            for i in range(3):
                swing, speed = detector.update(dict(x=i*30, y=0), 1+i*.04)
        self.assertTrue(swing)
        self.assertGreater(speed, 0)
        self.assertFalse(detector.armed)
        self.assertIsNone(detector.recognition_ms)

    @patch("game.webcam_batting.cv2.waitKey", return_value=0)
    @patch("game.webcam_batting.cv2.imshow")
    @patch("detection.pen_detector.ort.InferenceSession")
    @patch("game.webcam_batting.cv2.VideoCapture")
    def test_model_output_to_strict_json(self, camera, session, show, keys):
        camera.return_value.read.return_value = (True, np.zeros((480, 640, 3), np.uint8))
        session.return_value.run.return_value = [np.array([[[160], [160], [20], [40], [.95]]], np.float32)]
        webcam = WebcamBatting()
        frame = webcam.update()
        self.assertTrue(frame["selected"])
        frame.update(recognition_ms=np.nan, inference_ms=np.float32(3), tracking_ms=object())
        client = AsyncMock()
        with patch.object(webcam_server, "clients", {client}):
            asyncio.run(webcam_server.broadcast(frame))
        payload = json.loads(client.send.await_args.args[0])
        self.assertEqual(payload["tracking_box"], list(frame["tracking_box"]))
        self.assertEqual(payload["inference_ms"], 3)
        self.assertIsNone(payload["recognition_ms"])
        self.assertIsNone(payload["tracking_ms"])

    def test_confirmation_time_excludes_stationary_history(self):
        detector = ONNXSwingDetector()
        for i, x in enumerate([0, 0, 0, 30, 60]):
            swing, _ = detector.update(dict(x=x, y=0), 1+i*.05)
        self.assertTrue(swing)
        self.assertAlmostEqual(detector.recognition_ms, 100)

    def test_deliberate_swings_with_slow_return_and_dropout(self):
        detector = ONNXSwingDetector()
        events = []
        # Return at 125 px/s, above the old 110 px/s rearming threshold.
        path = [0, 20, 40] + list(range(35, -61, -5)) + [None, 80, 60, 40]
        for i, x in enumerate(path):
            motion = None if x is None else dict(x=x, y=0)
            if detector.update(motion, 1+i*.04)[0]:
                events.append(detector.get_direction())
        self.assertEqual(events, ["RIGHT", "LEFT"])

    def test_cooldown_motion_cannot_fire_after_stopping(self):
        detector = ONNXSwingDetector()
        path = [0, 20, 40] + [40]*14 + [60, 80, 100, 100, 100]
        events = [detector.update(dict(x=x, y=0), 1+i*.04)[0] for i,x in enumerate(path)]
        self.assertEqual(sum(events), 1)

    def test_gap_preserves_only_confirmed_movement(self):
        for dx, dy, expected in [(15, 0, "RIGHT"), (-15, 0, "LEFT"), (0, 15, "STRAIGHT")]:
            detector = ONNXSwingDetector()
            detector.update(dict(x=0, y=0), 1)
            detector.update(dict(x=dx, y=dy), 1.04)
            detector.update(None, 1.08)
            self.assertFalse(detector.update(dict(x=100, y=100), 1.12)[0])
            swing, speed = detector.update(dict(x=100+dx, y=100+dy), 1.16)
            self.assertTrue(swing)
            self.assertEqual(speed, 375)
            self.assertEqual(detector.get_direction(), expected)

    def test_short_gap_then_prolonged_loss(self):
        tracker = PenMotionTracker()
        tracker.update((0, 0, 4, 4), 1)
        tracker.update(None, 1.04)
        self.assertEqual(len(tracker.positions), 1)
        self.assertIsNone(tracker.update((130, 0, 4, 4), 1.08))
        self.assertEqual(tracker.speed, 0)
        tracker.update(None, 1.4)
        self.assertFalse(tracker.positions)

    def test_reacquisition_and_continuous_motion(self):
        detector = ONNXSwingDetector()
        for i, x in enumerate([0, 20, None, 150, 150, 150]):
            motion = None if x is None else dict(x=x, y=0)
            self.assertFalse(detector.update(motion, 2+i*.04)[0])
        events = [detector.update(dict(x=150+i*20, y=0), 2.24+i*.04)[0]
                  for i in range(30)]
        self.assertEqual(sum(events), 1)
        self.assertEqual(detector.get_direction(), "RIGHT")

    def test_reset_restarts_motion_history(self):
        tracker = PenMotionTracker(history_size=7)
        with patch("tracking.pen_motion_tracker.time.perf_counter", side_effect=[1, 2, 3]):
            tracker.update((0, 0, 10, 10))
            self.assertEqual(tracker.update((20, 0, 10, 10))["direction"], "RIGHT")
            tracker.reset()
            self.assertFalse(tracker.positions)
            self.assertEqual(tracker.positions.maxlen, 7)
            self.assertEqual(tracker.speed, 0)
            self.assertEqual(tracker.direction, "STATIONARY")
            self.assertIsNone(tracker.update((200, 0, 10, 10)))

    @patch("game.webcam_batting.cv2.waitKey", side_effect=[0, 0, ord("r")])
    @patch("game.webcam_batting.cv2.imshow")
    @patch("detection.pen_detector.ort.InferenceSession")
    @patch("game.webcam_batting.cv2.VideoCapture")
    def test_direction_broadcast_and_keyboard_reset(self, camera, session, show, keys):
        camera.return_value.read.return_value = (True, np.zeros((480, 640, 3), np.uint8))
        webcam = WebcamBatting()
        boxes = [[{"box": (x, 10, 10, 20), "confidence": 0.9}] for x in (10, 40, 70)]
        with patch.object(webcam.detector, "detect", side_effect=boxes):
            webcam.update()
            message = webcam.update()
            client = AsyncMock()
            with patch.object(webcam_server, "clients", {client}):
                asyncio.run(webcam_server.broadcast(message))
            payload = json.loads(client.send.await_args.args[0])
            for field in ("read_ms", "detection_ms", "tracking_ms", "recognition_cpu_ms"):
                self.assertGreaterEqual(payload[field], 0)
            self.assertEqual(payload["direction"], "RIGHT")
            self.assertEqual(payload["swing_direction"], "STRAIGHT")
            self.assertTrue(payload["selected"])

            webcam.detector.previous_center = (10, 20)
            webcam.detector.previous_box = (5, 10, 10, 20)
            webcam.detector.lost_frames = 3
            webcam.swing_detector.last_direction = "LEFT"
            webcam.swing_detector.last_swing_time = 1
            webcam.swing_message_until = 100
            result = webcam.update()
            self.assertEqual(result["frame_seq"], 3)
            self.assertIsNone(result["swing_id"])
            self.assertEqual({k: result[k] for k in payload if k in
                              ("direction","swing_direction","swing_detected","selected","speed","tracking_box")},
                             dict(direction="STATIONARY", swing_direction="STRAIGHT",
                                          swing_detected=False, selected=False,
                                          speed=0, tracking_box=None))
            self.assertIsNone(webcam.detector.previous_center)
            self.assertIsNone(webcam.detector.previous_box)
            self.assertEqual(webcam.detector.lost_frames, 0)
            self.assertFalse(webcam.motion_tracker.positions)
            self.assertFalse(webcam.swing_detector.positions)
            self.assertEqual(webcam.swing_detector.last_swing_time, 0)
            self.assertEqual(webcam.swing_detector.last_direction, "STRAIGHT")
            self.assertEqual(webcam.swing_message_until, 0)

    def test_port_conflict_reports_clear_diagnostic_without_opening_webcam(self):
        err = OSError(errno.EADDRINUSE, "Address already in use")
        err.winerror = 10048
        stderr = io.StringIO()
        with patch("webcam_server.ensure_port_available", side_effect=err), \
             patch("webcam_server.WebcamBatting") as webcam_cls, \
             redirect_stderr(stderr):
            code = asyncio.run(webcam_server.main(play=False))
        self.assertEqual(code, 1)
        webcam_cls.assert_not_called()
        output = stderr.getvalue()
        self.assertIn("8765", output)
        self.assertIn("already occupied", output)

    def test_serve_bind_oserror_closes_webcam_cleanly(self):
        err = OSError(errno.EADDRINUSE, "Address already in use")
        err.winerror = 10048
        stderr = io.StringIO()
        with patch("webcam_server.ensure_port_available"), \
             patch("webcam_server.WebcamBatting") as webcam_cls, \
             patch("webcam_server.websockets.serve", side_effect=err), \
             redirect_stderr(stderr):
            code = asyncio.run(webcam_server.main(play=False))
        self.assertEqual(code, 1)
        webcam_cls.return_value.close.assert_called_once()
        self.assertIn("8765", stderr.getvalue())
