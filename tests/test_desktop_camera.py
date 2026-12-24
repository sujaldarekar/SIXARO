import asyncio
import threading
import unittest
from unittest.mock import patch

from desktop import server


class DesktopCameraTests(unittest.IsolatedAsyncioTestCase):
    async def test_missing_camera_keeps_keyboard_session_alive(self):
        stop = threading.Event()
        with patch.object(server, 'stop', stop), patch.object(server, 'listening', return_value=False), \
                patch.object(server, 'report') as report, patch('cv2.VideoCapture') as capture:
            capture.return_value.isOpened.return_value = False
            task = asyncio.create_task(server.monitor_camera())
            try:
                async with asyncio.timeout(4):
                    while not report.called:
                        await asyncio.sleep(.02)
                report.assert_called_once_with('@Keyboard ready')
                capture.return_value.release.assert_called_once()
                self.assertFalse(task.done())
            finally:
                stop.set()
                await task

    async def test_device_loss_does_not_restart_game(self):
        stop, disconnected = threading.Event(), threading.Event()
        signals = []

        def camera(_):
            disconnected.wait(3)
            return 0

        def report(message):
            signals.append(message)
            if message == '@Webcam ready':
                disconnected.set()
            else:
                stop.set()

        with patch.object(server, 'stop', stop), patch.object(server, 'camera', camera), \
                patch.object(server, 'report', report), patch.object(server, 'listening', return_value=True), \
                patch.object(server, 'healthy', return_value=True):
            await asyncio.wait_for(server.monitor_camera(), 5)
        self.assertEqual(signals, ['@Webcam ready', '@Webcam offline'])

    async def test_other_service_errors_remain_fatal(self):
        with patch.object(server, 'listening', return_value=False), patch.object(server, 'camera') as camera:
            camera.return_value = 1
            with self.assertRaisesRegex(RuntimeError, 'exit 1'):
                await server.monitor_camera()
            camera.side_effect = RuntimeError('model missing')
            with self.assertRaisesRegex(RuntimeError, 'model missing'):
                await server.monitor_camera()
