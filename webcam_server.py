
import asyncio
import cv2
import errno
import socket
import subprocess
import sys
import json
import math
import numpy as np
import time
import websockets

from game.webcam_batting import WebcamBatting


HOST = "127.0.0.1"
PORT = 8765

clients = set()
viewers = set()
tracking_enabled = True
game_origins = {"http://127.0.0.1:5173", "http://localhost:5173"}


async def handle_client(connection, webcam):
    global tracking_enabled
    clients.add(connection)
    preview = (connection.request.path == "/game" and
               connection.request.headers.get("Origin") in game_origins)
    if preview:
        viewers.add(connection)
    print("Three.js browser connected.")

    try:
        if preview:
            async for command in connection:
                if command == "reset":
                    webcam.reset()
                elif command == "preview:off":
                    viewers.discard(connection)
                elif command == "preview:on":
                    viewers.add(connection)
                elif command == "tracking:off":
                    tracking_enabled = False
                elif command == "tracking:on":
                    tracking_enabled = True
        else:
            await connection.wait_closed()

    finally:
        clients.discard(connection)
        viewers.discard(connection)
        print("Three.js browser disconnected.")


def wire_value(value):
    if isinstance(value, np.generic):
        value = value.item()
    if isinstance(value, (tuple, list)):
        return [wire_value(item) for item in value]
    if isinstance(value, float) and not math.isfinite(value):
        return None
    return value if isinstance(value, (str, int, float, bool)) else None


async def broadcast(data):
    if not clients:
        return

    targets = tuple(clients)
    payload = {key: wire_value(value) for key, value in data.items()}
    payload["sent_ms"] = time.time_ns() // 1_000_000
    message = json.dumps(payload, allow_nan=False)

    results = await asyncio.gather(
        *(asyncio.wait_for(client.send(message), .25) for client in targets),
        return_exceptions=True
    )

    for client, result in zip(targets, results):
        if isinstance(result, Exception):
            clients.discard(client)
            viewers.discard(client)
            if isinstance(result, TimeoutError):
                asyncio.create_task(client.close(1013, "Camera client too slow"))


def send_preview(frame):
    if frame is None:
        return
    ready = [ws for ws in viewers if ws.transport.get_write_buffer_size() == 0]
    if not ready:
        return
    try:
        small = cv2.resize(frame, (320, 240), interpolation=cv2.INTER_AREA)
        ok, jpeg = cv2.imencode(".jpg", small, [cv2.IMWRITE_JPEG_QUALITY, 75])
        if ok:
            websockets.broadcast(ready, jpeg.tobytes())
    except cv2.error as error:
        print("Camera preview skipped", error)


def _is_port_in_use_error(error):
    return (
        getattr(error, "winerror", None) == 10048
        or getattr(error, "errno", None) in (errno.EADDRINUSE, 10048)
    )


def _format_bind_error(host, port, error):
    if _is_port_in_use_error(error):
        return (
            f"SIXARO: WebSocket port {port} on {host} is already occupied ({error}). "
            f"Another process is already listening on ws://{host}:{port}. "
            "Stop the existing server before starting a new instance."
        )
    return f"SIXARO: Failed to bind WebSocket server on ws://{host}:{port}: {error}"


def ensure_port_available(host=HOST, port=PORT):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.bind((host, port))


async def main(play=False, stop=None):
    webcam = None
    vite = None

    try:
        try:
            ensure_port_available(HOST, PORT)
        except OSError as error:
            print(_format_bind_error(HOST, PORT, error), file=sys.stderr)
            return 1

        webcam = WebcamBatting(show_window=False)

        try:
            server = websockets.serve(
                lambda ws: handle_client(ws, webcam),
                HOST,
                PORT,
                origins=[None, *game_origins],
                compression=None
            )
            async with server:
                print("--------------------------------")
                print("SIXARO WEBCAM SERVER READY")
                print(f"WebSocket: ws://{HOST}:{PORT}")
                print("Press Ctrl+C here to stop.")
                print("--------------------------------")
                if play:
                    vite = subprocess.Popen([
                        "node", "node_modules/vite/bin/vite.js", "--host", HOST,
                        "--port", "5173", "--strictPort", "--open"
                    ], cwd="frontend")

                while webcam.running and not (stop and stop.is_set()) and (vite is None or vite.poll() is None):
                    if tracking_enabled:
                        webcam.set_preview_enabled(bool(viewers))
                        result = webcam.update()

                        if result is None:
                            break

                        await broadcast(result)
                        if viewers:
                            send_preview(webcam.preview_frame)

                        await asyncio.sleep(0.001)
                    else:
                        await asyncio.sleep(0.05)
        except OSError as error:
            print(_format_bind_error(HOST, PORT, error), file=sys.stderr)
            return 1

    except KeyboardInterrupt:
        print("SIXARO server stopped.")

    finally:
        if vite is not None and vite.poll() is None:
            vite.terminate()
            vite.wait()
        if webcam is not None:
            webcam.close()

    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(main("--play" in sys.argv)))
    except KeyboardInterrupt:
        pass
