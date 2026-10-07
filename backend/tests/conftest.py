"""
Integration tests run against a REAL MongoDB (local, docker, or CI service) in a throw-away database
named `queueless_test`. Your real data is never touched. Override the server with TEST_MONGODB_URI.
"""
import os

# must be set before the app is imported
os.environ["MONGODB_URI"] = os.getenv("TEST_MONGODB_URI", "mongodb://localhost:27017")
os.environ["MONGODB_DB"] = "queueless_test"
os.environ["SEED_DEMO_DATA"] = "false"
os.environ["DEMO_TRAFFIC"] = "false"
os.environ["APP_TIMEZONE"] = "UTC"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only"

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo import MongoClient

COLLECTIONS = ["users", "services", "queue_entries", "notifications", "queue_history", "counters"]


@pytest.fixture(scope="session")
def client():
    try:
        MongoClient(os.environ["MONGODB_URI"], serverSelectionTimeoutMS=2000).admin.command("ping")
    except Exception:  # noqa: BLE001
        pytest.skip("MongoDB is not reachable - start it (or `docker compose up -d mongo`) to run integration tests")
    from app.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture
def clean(client):
    from app import db

    for name in COLLECTIONS:
        db.database[name].delete_many({})
    yield


@pytest.fixture
def make_user(clean):
    from app import db
    from app.queue_service import now
    from app.security import create_access_token, hash_password

    def _make(role="student", name=None, email=None, service=None, password="Password1"):
        doc = {
            "name": name or f"Test {role.title()}", "email": email or f"{role}.{ObjectId()}@test.edu",
            "password_hash": hash_password(password), "role": role, "student_id": None, "phone": None,
            "assigned_service_id": service["_id"] if service else None, "active": True, "created_at": now(),
        }
        doc["_id"] = db.users().insert_one(doc).inserted_id
        token = create_access_token(doc)
        return {"doc": doc, "id": str(doc["_id"]), "email": doc["email"], "password": password, "token": token,
                "headers": {"Authorization": f"Bearer {token}"}}

    return _make


@pytest.fixture
def make_service(clean):
    from app import db
    from app.queue_service import now

    counter = {"n": 0}

    def _make(name=None, code=None, avg=5, **extra):
        counter["n"] += 1
        doc = {"name": name or f"Service {counter['n']}", "code": code or chr(64 + counter["n"]), "description": "", "location": "Room 1",
               "avg_service_minutes": avg, "image": None, "active": True, "paused": False, "created_at": now(), **extra}
        doc["_id"] = db.services().insert_one(doc).inserted_id
        doc["id"] = str(doc["_id"])
        return doc

    return _make
