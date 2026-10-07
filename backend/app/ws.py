import jwt
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from . import config
from .events import hub

router = APIRouter()


@router.websocket("/ws")
async def websocket_endpoint(ws: WebSocket, token: str | None = None):
    """Anyone may connect and hear 'queue changed' pings. A valid login token also receives that user's notifications."""
    user_id = None
    if token:
        try:
            user_id = jwt.decode(token, config.SECRET_KEY, algorithms=["HS256"])["sub"]
        except (jwt.PyJWTError, KeyError):
            user_id = None
    await hub.connect(ws, user_id)
    try:
        await ws.send_json({"type": "hello", "authenticated": user_id is not None})
        while True:
            text = await ws.receive_text()
            if text == "ping":
                await ws.send_text("pong")
    except WebSocketDisconnect:
        pass
    finally:
        hub.disconnect(ws)
