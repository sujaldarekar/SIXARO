"""Production services. Parent owns stdin and closing it ends this process."""
import asyncio
import os
import re
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from launch import LOCAL, camera, healthy, listening, service, lan_addresses
from game.webcam_batting import WebcamUnavailable

stop = threading.Event()
done = threading.Event()
def report(message):
    print(message, file=sys.__stdout__, flush=True)
web = Path(__file__).resolve().parent / 'web'
types = {'.js':'text/javascript','.html':'text/html','.css':'text/css',
         '.svg':'image/svg+xml','.glb':'model/gltf-binary','.mp3':'audio/mpeg'}
assets = {'/'+p.relative_to(web).as_posix():p for p in web.rglob('*')
          if p.is_file() and p.suffix in types}
assets['/'] = web/'index.html'


class Page(BaseHTTPRequestHandler):
    def do_GET(self):
        path = assets.get(self.path.split('?')[0])
        if not path or self.headers.get('Host') != '127.0.0.1:5173':
            return self.send_error(404)
        size=path.stat().st_size
        first,last=0,size-1
        partial=path.suffix=='.mp3' and 'Range' in self.headers
        if partial:
            match=re.fullmatch(r'bytes=(\d{0,16})-(\d{0,16})',self.headers['Range'])
            if match and any(match.groups()):
                start,end=match.groups()
                first=int(start) if start else max(0,size-int(end))
                if start and end:last=min(last,int(end))
            else:first=size
            if first>last:
                self.send_response(416)
                self.send_header('Content-Range',f'bytes */{size}')
                self.end_headers()
                return
        self.send_response(206 if partial else 200)
        if path.suffix=='.mp3':self.send_header('Accept-Ranges','bytes')
        if partial:self.send_header('Content-Range',f'bytes {first}-{last}/{size}')
        self.send_header('Content-Type', types[path.suffix])
        remaining=last-first+1
        self.send_header('Content-Length',str(remaining))
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
            "connect-src 'self' blob: data: ws: wss:; worker-src 'self' blob:; "
            "object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        with path.open('rb') as f:
            f.seek(first)
            try:
                while remaining and (chunk := f.read(min(262144,remaining))):
                    self.wfile.write(chunk)
                    remaining-=len(chunk)
            except ConnectionError:
                pass  # Browser cancelled a pending media range on seek or exit.


def parent():
    sys.stdin.readline()
    stop.set()
    if not done.wait(8):
        os._exit(1)


async def monitor_camera():
    cam = asyncio.create_task(asyncio.to_thread(camera, stop))
    ready = False
    while not stop.is_set():
        if cam.done():
            try:
                code = await cam
            except WebcamUnavailable:
                pass
            else:
                # A failed capture read ends the webcam loop normally. Binding
                # failures and detector exceptions must still fail startup.
                if code != 0:
                    raise RuntimeError(f'Webcam service failed (exit {code}).')
            report('@Webcam offline' if ready else '@Keyboard ready')
            await asyncio.to_thread(stop.wait)
            return
        if not ready and listening(LOCAL,8765) and await healthy(LOCAL,8765):
            report('@Webcam ready')
            ready = True
        await asyncio.sleep(.3)


async def main():
    for port in (5173,8765,8770):
        if listening(LOCAL, port):
            raise RuntimeError(f'Port {port} is busy. Close the browser launcher or other server and retry.')
    for key in ('/','/models/batter.glb','/sixaro.svg'):
        if key not in assets or not assets[key].is_file():
            raise RuntimeError('Missing game asset '+key)
    with ThreadingHTTPServer((LOCAL,5173),Page) as http:
        threading.Thread(target=http.serve_forever,daemon=True).start()
        try:
            report('@Frontend ready')
            async with service([LOCAL,*lan_addresses()]):
                if not await healthy(LOCAL,8770):
                    raise RuntimeError('Match server health check failed.')
                report('@Multiplayer ready')
                await monitor_camera()
        finally:
            stop.set()
            http.shutdown()


if __name__ == '__main__':
    # Reserve stdout for protocol records. Camera prints run on another thread.
    sys.stdout = sys.stderr
    # Load native extensions before a blocking CRT pipe read on Windows.
    import webcam_server
    threading.Thread(target=parent,daemon=True).start()
    try:
        asyncio.run(main())
    except Exception as exc:
        report('!'+str(exc))
        sys.exit(1)
    finally:
        done.set()
