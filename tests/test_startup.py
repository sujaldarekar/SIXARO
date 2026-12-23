import asyncio
import socket
import unittest
from unittest.mock import Mock, patch
import launch
import multiplayer_server as match


class Startup(unittest.IsolatedAsyncioTestCase):
    def test_address_filter(self):
        ips = ['127.0.0.1','0.0.0.0','169.254.0.1','203.0.113.2','192.168.1.8','10.2.0.3','172.20.4.8']
        with patch.object(socket,'getaddrinfo',return_value=[(0,0,0,0,(ip,0)) for ip in ips]):
            self.assertEqual(match.lan_addresses(),sorted(ips[-3:]))

    async def test_conflict_is_not_reused(self):
        with patch.object(launch,'listening',return_value=True),patch.object(launch,'healthy',return_value=False):
            with self.assertRaisesRegex(RuntimeError,'8770'):
                await launch.existing(launch.LOCAL,8770)

    async def test_second_launcher_reuses_all(self):
        with patch.object(launch,'existing',return_value=True), patch.object(launch,'lan_addresses',return_value=['192.168.1.8']), \
             patch.object(launch,'http',return_value=b'SIXARO match v1\n127.0.0.1\n192.168.1.8'), \
             patch.object(launch,'service') as service,patch.object(launch.subprocess,'Popen') as popen, \
             patch.object(launch,'camera') as camera:
            await launch.launch(False)
            service.assert_not_called()
            popen.assert_not_called()
            camera.assert_not_called()

    async def test_cold_start_owns_services_and_cleans_up(self):
        ready=asyncio.Event()
        proc=Mock()
        proc.poll.return_value=None
        with patch.object(launch,'existing',return_value=False),patch.object(launch,'lan_addresses',return_value=[]), \
             patch.object(launch,'service') as service,patch.object(launch.subprocess,'Popen',return_value=proc), \
             patch.object(launch,'camera',side_effect=lambda stop:stop.wait(5)), \
             patch.object(launch,'listening',return_value=True),patch.object(launch,'healthy',return_value=True), \
             patch.object(launch.webbrowser,'open',side_effect=lambda url:ready.set()):
            task=asyncio.create_task(launch.launch())
            await asyncio.wait_for(ready.wait(),3)
            task.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await task
            proc.terminate.assert_called_once()
            service.assert_called_once_with(['127.0.0.1'])

    def test_child_exits_are_visible(self):
        proc=Mock()
        proc.poll.return_value=1
        with self.assertRaisesRegex(RuntimeError,'5173'):
            launch.check_children(None,proc)
        with self.assertRaisesRegex(RuntimeError,'8765'):
            launch.check_children(proc,None)
