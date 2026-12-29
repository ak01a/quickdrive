#!/usr/bin/env python3
"""
Quickdrive Local Development & Multiplayer Server (Zero External Dependencies).
- Automatically compiles TypeScript modules (src/*.ts -> dist/*.js) on startup & reload.
- Serves static HTML5/CSS3/ES Module assets over HTTP (default http://localhost:8080).
- Hosts a built-in RFC-6455 WebSocket multiplayer room server on ws://localhost:8080/ws
  supporting up to 12 players per room, deterministic track seed sync, live vehicle
  telemetry, crash state, and Ride-Along Passenger interactions (Horn, Lights, Wipers).
"""

from __future__ import annotations
import asyncio
import base64
import hashlib
import json
import mimetypes
import struct
import sys
import time
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT_DIR / "tools"))
import build_ts  # noqa: E402

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_PLAYERS_PER_ROOM = 12

MIME_OVERRIDES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".ts": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
}


class PlayerConn:
    def __init__(self, player_id: str, writer: asyncio.StreamWriter):
        self.player_id = player_id
        self.writer = writer
        self.room_code = "PUBLIC"
        self.name = "Driver"
        self.car_id = "apex-gt"
        self.color = "#ff3355"
        self.ready = False
        self.crashed = False
        self.finished = False
        self.finish_time = 0.0


class RoomState:
    def __init__(self, code: str):
        self.code = code
        self.track_id = 0
        self.host_id: str | None = None
        self.status = "lobby"  # lobby | countdown | racing
        self.race_start_epoch_ms = 0
        self.players: dict[str, PlayerConn] = {}

    def snapshot(self) -> dict:
        return {
            "type": "room_state",
            "roomCode": self.code,
            "trackId": self.track_id,
            "hostId": self.host_id,
            "status": self.status,
            "players": [
                {
                    "id": p.player_id,
                    "name": p.name,
                    "carId": p.car_id,
                    "color": p.color,
                    "ready": p.ready,
                    "crashed": p.crashed,
                    "finished": p.finished,
                    "finishTime": p.finish_time,
                }
                for p in self.players.values()
            ],
        }


ROOMS: dict[str, RoomState] = {}


async def ws_send_json(writer: asyncio.StreamWriter, payload: dict) -> bool:
    try:
        raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        length = len(raw)
        header = bytearray([0x81])  # FIN + text frame
        if length < 126:
            header.append(length)
        elif length < 65536:
            header.append(126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(127)
            header.extend(struct.pack("!Q", length))
        writer.write(bytes(header) + raw)
        await writer.drain()
        return True
    except Exception:
        return False


async def broadcast_room(room: RoomState, payload: dict, exclude_id: str | None = None) -> None:
    dead: list[str] = []
    for pid, p in list(room.players.items()):
        if pid == exclude_id:
            continue
        ok = await ws_send_json(p.writer, payload)
        if not ok:
            dead.append(pid)
    for pid in dead:
        room.players.pop(pid, None)


async def ws_read_frame(reader: asyncio.StreamReader) -> tuple[int, bytes] | None:
    try:
        head = await reader.readexactly(2)
    except Exception:
        return None
    b1, b2 = head[0], head[1]
    opcode = b1 & 0x0F
    masked = (b2 & 0x80) != 0
    length = b2 & 0x7F
    try:
        if length == 126:
            length = struct.unpack("!H", await reader.readexactly(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", await reader.readexactly(8))[0]
        mask_key = await reader.readexactly(4) if masked else b""
        data = await reader.readexactly(length)
    except Exception:
        return None
    if masked:
        unmasked = bytearray(length)
        for idx in range(length):
            unmasked[idx] = data[idx] ^ mask_key[idx & 3]
        data = bytes(unmasked)
    return opcode, data


async def handle_websocket(reader: asyncio.StreamReader, writer: asyncio.StreamWriter, headers: dict[str, str]) -> None:
    ws_key = headers.get("sec-websocket-key", "")
    accept = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode("ascii")).digest()).decode("ascii")
    handshake = (
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
    )
    writer.write(handshake.encode("ascii"))
    await writer.drain()

    player_id = f"p_{int(time.time() * 1000) % 1000000}_{id(writer) % 10000}"
    conn = PlayerConn(player_id, writer)
    current_room: RoomState | None = None

    await ws_send_json(writer, {"type": "welcome", "playerId": player_id})

    try:
        while True:
            frame = await ws_read_frame(reader)
            if frame is None:
                break
            opcode, data = frame
            if opcode == 0x8:  # Close
                break
            if opcode == 0x9:  # Ping -> Pong
                writer.write(bytes([0x8A, len(data)]) + data)
                await writer.drain()
                continue
            if opcode != 0x1:
                continue

            try:
                msg = json.loads(data.decode("utf-8"))
            except Exception:
                continue

            mtype = msg.get("type")
            if mtype == "join_room":
                code = str(msg.get("roomCode", "PUBLIC")).upper()[:12] or "PUBLIC"
                if current_room and conn.player_id in current_room.players:
                    current_room.players.pop(conn.player_id, None)
                    await broadcast_room(current_room, current_room.snapshot())

                room = ROOMS.get(code)
                if room is None:
                    room = RoomState(code)
                    ROOMS[code] = room

                if len(room.players) >= MAX_PLAYERS_PER_ROOM:
                    await ws_send_json(writer, {"type": "error", "message": "Room is full (12/12 players)."})
                    continue

                conn.room_code = code
                conn.name = str(msg.get("name", "Driver"))[:18]
                conn.car_id = str(msg.get("carId", "apex-gt"))
                conn.color = str(msg.get("color", "#ff3355"))
                conn.crashed = False
                conn.finished = False
                room.players[conn.player_id] = conn
                if room.host_id not in room.players:
                    room.host_id = conn.player_id
                current_room = room
                await broadcast_room(room, room.snapshot())

            elif mtype == "update_profile" and current_room:
                conn.name = str(msg.get("name", conn.name))[:18]
                conn.car_id = str(msg.get("carId", conn.car_id))
                conn.color = str(msg.get("color", conn.color))
                conn.ready = bool(msg.get("ready", conn.ready))
                if "trackId" in msg and current_room.host_id == conn.player_id:
                    current_room.track_id = int(msg["trackId"])
                await broadcast_room(current_room, current_room.snapshot())

            elif mtype == "start_race" and current_room:
                if current_room.host_id == conn.player_id or len(current_room.players) >= 1:
                    if "trackId" in msg:
                        current_room.track_id = int(msg["trackId"])
                    current_room.status = "racing"
                    for p in current_room.players.values():
                        p.crashed = False
                        p.finished = False
                        p.finish_time = 0.0
                    await broadcast_room(current_room, {
                        "type": "race_start",
                        "trackId": current_room.track_id,
                        "serverTime": time.time() * 1000.0,
                    })
                    await broadcast_room(current_room, current_room.snapshot())

            elif mtype == "telemetry" and current_room:
                msg["id"] = conn.player_id
                await broadcast_room(current_room, msg, exclude_id=conn.player_id)

            elif mtype == "player_crashed" and current_room:
                conn.crashed = True
                await broadcast_room(current_room, {
                    "type": "player_crashed",
                    "id": conn.player_id,
                    "progress": msg.get("progress", 0),
                })

            elif mtype == "player_finished" and current_room:
                conn.finished = True
                conn.finish_time = float(msg.get("time", 0.0))
                await broadcast_room(current_room, {
                    "type": "player_finished",
                    "id": conn.player_id,
                    "time": conn.finish_time,
                })

            elif mtype == "passenger_action" and current_room:
                # Forward horn / headlights / wipers interaction to target driver & spectators
                await broadcast_room(current_room, {
                    "type": "passenger_action",
                    "fromId": conn.player_id,
                    "fromName": conn.name,
                    "targetId": msg.get("targetId"),
                    "action": msg.get("action"),  # 'horn' | 'lights' | 'wipers'
                })
    finally:
        if current_room and conn.player_id in current_room.players:
            current_room.players.pop(conn.player_id, None)
            if current_room.host_id == conn.player_id:
                current_room.host_id = next(iter(current_room.players.keys()), None)
            if not current_room.players:
                ROOMS.pop(current_room.code, None)
            else:
                await broadcast_room(current_room, current_room.snapshot())
        try:
            writer.close()
        except Exception:
            pass


async def handle_client(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    try:
        raw_req = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=5.0)
    except Exception:
        writer.close()
        return

    lines = raw_req.decode("latin-1", errors="replace").split("\r\n")
    if not lines or " " not in lines[0]:
        writer.close()
        return

    parts = lines[0].split(" ")
    method = parts[0].upper()
    raw_target = parts[1] if len(parts) > 1 else "/"
    headers: dict[str, str] = {}
    for line in lines[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            headers[k.strip().lower()] = v.strip()

    parsed = urlparse(raw_target)
    url_path = unquote(parsed.path)

    # Upgrade WebSocket connections on /ws
    if headers.get("upgrade", "").lower() == "websocket" and url_path.startswith("/ws"):
        await handle_websocket(reader, writer, headers)
        return

    if method not in ("GET", "HEAD"):
        resp = b"HTTP/1.1 405 Method Not Allowed\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        writer.write(resp)
        await writer.drain()
        writer.close()
        return

    if url_path == "/" or url_path == "":
        url_path = "/index.html"

    # Security: prevent path traversal
    safe_rel = url_path.lstrip("/")
    file_path = (ROOT_DIR / safe_rel).resolve()
    if not str(file_path).startswith(str(ROOT_DIR)):
        writer.write(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 9\r\nConnection: close\r\n\r\nForbidden")
        await writer.drain()
        writer.close()
        return

    # Support Vite-style /src/*.ts or /src/*.js requests transparently as well as /dist/*.js
    if not file_path.exists() and safe_rel.startswith("src/") and safe_rel.endswith(".js"):
        ts_candidate = (ROOT_DIR / (safe_rel[:-3] + ".ts")).resolve()
        if ts_candidate.exists():
            body = build_ts.strip_typescript(ts_candidate.read_text(encoding="utf-8")).encode("utf-8")
            hdr = (
                "HTTP/1.1 200 OK\r\n"
                "Content-Type: application/javascript; charset=utf-8\r\n"
                f"Content-Length: {len(body)}\r\n"
                "Cache-Control: no-store, no-cache, must-revalidate, max-age=0\r\n"
                "Connection: close\r\n\r\n"
            ).encode("ascii")
            writer.write(hdr + (b"" if method == "HEAD" else body))
            await writer.drain()
            writer.close()
            return

    if file_path.exists() and file_path.is_file():
        ext = file_path.suffix.lower()
        if ext == ".ts":
            body = build_ts.strip_typescript(file_path.read_text(encoding="utf-8")).encode("utf-8")
        else:
            body = file_path.read_bytes()
        ctype = MIME_OVERRIDES.get(ext) or mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
        hdr = (
            "HTTP/1.1 200 OK\r\n"
            f"Content-Type: {ctype}\r\n"
            f"Content-Length: {len(body)}\r\n"
            "Cache-Control: no-cache\r\n"
            "Connection: close\r\n\r\n"
        ).encode("ascii")
        writer.write(hdr + (b"" if method == "HEAD" else body))
    else:
        msg = b"Not Found"
        hdr = (
            "HTTP/1.1 404 Not Found\r\n"
            "Content-Type: text/plain\r\n"
            f"Content-Length: {len(msg)}\r\n"
            "Connection: close\r\n\r\n"
        ).encode("ascii")
        writer.write(hdr + (b"" if method == "HEAD" else msg))

    await writer.drain()
    writer.close()


async def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    open_browser = "--open" in sys.argv[1:]
    base_port = int(args[0]) if args else 8080

    compiled = build_ts.build_all(ROOT_DIR)
    print(f"[Quickdrive] Compiled {compiled} TypeScript modules -> dist/", flush=True)

    server = None
    port = base_port
    for candidate in range(base_port, base_port + 20):
        try:
            server = await asyncio.start_server(handle_client, "127.0.0.1", candidate)
            port = candidate
            break
        except OSError:
            continue

    if server is None:
        raise RuntimeError("Could not bind local HTTP/WebSocket port.")

    url = f"http://localhost:{port}"
    print(f"[Quickdrive] HTTP & WebSocket Multiplayer Server running at {url}", flush=True)
    print(f"[Quickdrive] Multiplayer WebSocket endpoint ready at ws://localhost:{port}/ws (up to 12 players/room)", flush=True)

    if open_browser:
        import webbrowser
        webbrowser.open(url)

    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n[Quickdrive] Server stopped.")
