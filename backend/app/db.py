from pymongo import MongoClient, ASCENDING, DESCENDING
from . import config

client = None
database = None


def init_db():
    """Connect, verify the connection and create indexes."""
    global client, database
    client = MongoClient(config.MONGODB_URI, tz_aware=True, serverSelectionTimeoutMS=5000)
    client.admin.command("ping")  # raises if MongoDB is unreachable
    database = client[config.MONGODB_DB]

    database.users.create_index("email", unique=True)
    database.services.create_index("name", unique=True)
    database.services.create_index("code", unique=True)
    database.queue_entries.create_index([("service_id", ASCENDING), ("status", ASCENDING), ("token_number", ASCENDING)])
    database.queue_entries.create_index([("user_id", ASCENDING), ("joined_at", DESCENDING)])
    # A student can only have ONE active (waiting/serving) entry per service - enforced by the database.
    database.queue_entries.create_index(
        [("user_id", ASCENDING), ("service_id", ASCENDING)],
        unique=True,
        partialFilterExpression={"active": True},
        name="one_active_entry_per_user_service",
    )
    database.notifications.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    database.queue_history.create_index([("user_id", ASCENDING), ("completed_at", DESCENDING)])
    database.queue_history.create_index([("service_id", ASCENDING), ("completed_at", DESCENDING)])


def users():
    return database.users


def services():
    return database.services


def entries():
    return database.queue_entries


def notifications():
    return database.notifications


def history():
    return database.queue_history


def counters():
    return database.counters
