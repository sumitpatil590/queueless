"""
Real-time push. Mutations (join, serve next, ...) call publish(); connected WebSocket clients get a small
"something changed" message and immediately re-fetch the data they care about over the normal REST API.
publish() is safe to call from any thread (request threadpool, demo-traffic thread) - it hands the work to the
event loop that serves the WebSockets. Without a running loop (scripts, seeding) it silently does nothing.
"""
import asyncio

_loop = None


class Hub:
    def __init__(self):
        self._conns = {}  # WebSocket -> user id (str) or None for anonymous visitors

    async def connect(self, ws, user_id):
        await ws.accept()
        self._conns[ws] = user_id

    def disconnect(self, ws):
        self._conns.pop(ws, None)

    async def broadcast(self, message, user_id=None):
        """user_id=None -> everyone; otherwise only that user's connections."""
        for ws, uid in list(self._conns.items()):
            if user_id is not None and uid != user_id:
                continue
            try:
                await ws.send_json(message)
            except Exception:  # noqa: BLE001 - dead socket
                self._conns.pop(ws, None)

    @property
    def count(self):
        return len(self._conns)


hub = Hub()


def set_loop(loop):
    global _loop
    _loop = loop


def publish(message, user_id=None):
    if _loop is None or _loop.is_closed():
        return
    try:
        asyncio.run_coroutine_threadsafe(hub.broadcast(message, user_id), _loop)
    except Exception:  # noqa: BLE001
        pass
