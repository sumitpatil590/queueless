import os
from dotenv import load_dotenv

load_dotenv()

MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
MONGODB_DB = os.getenv("MONGODB_DB", "queueless")
SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-me")
TOKEN_EXPIRE_HOURS = int(os.getenv("TOKEN_EXPIRE_HOURS", "12"))
CLIENT_ORIGINS = [
    o.strip()
    for o in os.getenv("CLIENT_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
]
APP_TIMEZONE = os.getenv("APP_TIMEZONE", "UTC")
SEED_DEMO_DATA = os.getenv("SEED_DEMO_DATA", "true").lower() == "true"

# Demo traffic: keeps every queue populated and moving (turn OFF for real production use)
DEMO_TRAFFIC = os.getenv("DEMO_TRAFFIC", "false").lower() == "true"
DEMO_MIN_WAITING = int(os.getenv("DEMO_MIN_WAITING", "4"))
DEMO_TICK_SECONDS = int(os.getenv("DEMO_TICK_SECONDS", "5"))
# "Autopilot": how long a demo student stays at the counter (seconds, random between MIN and MAX)
DEMO_SERVE_MIN_SECONDS = int(os.getenv("DEMO_SERVE_MIN_SECONDS", "20"))
DEMO_SERVE_MAX_SECONDS = int(os.getenv("DEMO_SERVE_MAX_SECONDS", "45"))
# A REAL student's token is auto-completed this many seconds after they are called (0 = leave it to staff)
DEMO_REAL_SERVE_SECONDS = int(os.getenv("DEMO_REAL_SERVE_SECONDS", "60"))
