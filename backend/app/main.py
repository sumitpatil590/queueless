import asyncio
import re
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config, db
from .routes_admin import router as admin_router
from .routes_auth import router as auth_router
from .routes_staff import router as staff_router
from .routes_student import router as student_router
from . import demo_traffic, events
from .seed import seed_demo_data
from .ws import router as ws_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        db.init_db()
    except Exception as exc:  # noqa: BLE001
        print(f"\n[QueueLess] Could not connect to MongoDB at {re.sub(r'//[^@/]+@', '//***@', config.MONGODB_URI)}\n  -> {exc}\n"
              "  Local MongoDB: start the service. Atlas: check the password in MONGODB_URI (URL-encode special characters)\n"
              "  and that your IP is allowed under Atlas > Network Access.\n", file=sys.stderr)
        raise
    seed_demo_data()
    events.set_loop(asyncio.get_running_loop())
    print(f"[QueueLess] Connected to MongoDB database '{config.MONGODB_DB}'.")
    demo_traffic.start()
    yield
    demo_traffic.stop()
    events.set_loop(None)
    db.client.close()


app = FastAPI(title="QueueLess API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CLIENT_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    messages = []
    for err in exc.errors():
        field = ".".join(str(p) for p in err["loc"] if p not in ("body", "query", "path"))
        msg = str(err.get("msg", "Invalid value"))
        if msg.startswith("Value error, "):
            messages.append(msg[len("Value error, "):])
        else:
            messages.append(f"{field}: {msg}" if field else msg)
    return JSONResponse(status_code=422, content={"detail": " ".join(messages) or "Invalid request."})


@app.get("/api/health")
def health():
    db.client.admin.command("ping")
    return {"status": "ok", "database": config.MONGODB_DB, "websocket_clients": events.hub.count}


app.include_router(ws_router)
app.include_router(auth_router)
app.include_router(student_router)
app.include_router(staff_router)
app.include_router(admin_router)
