"""Start or reuse the three SIXARO services. Own only what this invocation starts."""
import asyncio
import json
from pathlib import Path
import socket
import subprocess
import sys
import threading
import urllib.request
import webbrowser
from contextlib import AsyncExitStack

from websockets.asyncio.client import connect
from multiplayer_server import service, lan_addresses

ROOT = Path(__file__).resolve().parent
LOCAL = "127.0.0.1"
URL = f"http://{LOCAL}:5173/"


def listening(host, port):
    with socket.socket() as probe:
        probe.settimeout(.5)
        return probe.connect_ex((host, port)) == 0


def http(host, port, path):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(f"http://{host}:{port}{path}", timeout=3) as response:
        return response.read(4096)


async def healthy(host, port):
    try:
        if port == 8765:
            async with connect(f"ws://{host}:8765/", open_timeout=2, close_timeout=1) as ws:
                frame = json.loads(await asyncio.wait_for(ws.recv(), 3))
                return isinstance(frame, dict) and {'swing_detected','session_id','frame_seq'} <= frame.keys()
        if port == 5173:
            page = await asyncio.to_thread(http,host,port,'/')
            return b'SIXARO' in page and b'/src/boot.js' in page
        return (await asyncio.to_thread(http,host,port,'/health')).startswith(b'SIXARO match v1\n')
    except Exception:
        return False


async def existing(host, port):
    if not listening(host, port):
        return False
    if not await healthy(host, port):
        raise RuntimeError(f'{host}:{port} is occupied or unresponsive. Check the listening process before retrying.')
    print(f'Reusing SIXARO on {host}:{port}')
    return True


def camera(stop):
    import webcam_server
    return asyncio.run(webcam_server.main(stop=stop))


async def launch(open_browser=True):
    stop = threading.Event()
    cam = vite = None
    async with AsyncExitStack() as stack:
        hosts = [LOCAL, *lan_addresses()]
        # Probe the service over loopback. A private interface may block self-connections.
        match = await existing(LOCAL,8770)
        if match:
            bound = (await asyncio.to_thread(http,LOCAL,8770,'/health')).decode().splitlines()[1:]
            if not set(hosts).issubset(bound):
                raise RuntimeError('The match server on 8770 lacks the current LAN interface. Restart its launcher.')
        web = await existing(LOCAL,5173)
        webcam = await existing(LOCAL,8765)
        if not match:
            await stack.enter_async_context(service(hosts))
        for host in hosts:
            print(f'SIXARO match URL: ws://{host}:8770')
        if len(hosts)==1:
            print('No private IPv4 address found. Waiting for a LAN connection.')
        try:
            if not webcam:
                cam = asyncio.create_task(asyncio.to_thread(camera,stop))
            if not web:
                vite = subprocess.Popen(['node','node_modules/vite/bin/vite.js','--host',LOCAL,
                                         '--port','5173','--strictPort'],cwd=ROOT/'frontend')
            pending = {port for port,ready in [(5173,web),(8765,webcam)] if not ready}
            deadline = asyncio.get_running_loop().time()+60
            while pending:
                check_children(cam,vite)
                for port in pending.copy():
                    if listening(LOCAL,port) and await healthy(LOCAL,port):
                        pending.remove(port)
                if asyncio.get_running_loop().time()>deadline:
                    raise RuntimeError(f'Startup timed out on {sorted(pending)}')
                await asyncio.sleep(.25)
            check_children(cam,vite)
            print(f'SIXARO ready: {URL} | webcam local only on 8765 | multiplayer on 8770')
            if open_browser:
                webbrowser.open(URL)
            if match and web and webcam:
                return
            print('Keep this window open. Press Ctrl+C to stop services started here.')
            while True:
                await asyncio.sleep(1)
                check_children(cam,vite)
        finally:
            stop.set()
            if vite and vite.poll() is None:
                vite.terminate()
                vite.wait()
            if cam:
                await cam


def check_children(cam,vite):
    if cam and cam.done():
        raise RuntimeError(f'Webcam service stopped on 8765 (exit {cam.result()}).')
    if vite and vite.poll() is not None:
        raise RuntimeError(f'Frontend stopped on 5173 (exit {vite.returncode}).')


if __name__=='__main__':
    try:
        asyncio.run(launch('--no-open' not in sys.argv))
    except KeyboardInterrupt:
        pass
    except Exception as error:
        print(f'SIXARO startup failed: {error}',file=sys.stderr)
        sys.exit(1)
