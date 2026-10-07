"""All queue business logic lives here so routes stay thin."""
import math
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from . import config, db, events
from .utils import iso, oid


# ---------- time helpers ----------
def now():
    return datetime.now(timezone.utc)


def _tz():
    try:
        return ZoneInfo(config.APP_TIMEZONE)
    except Exception:
        return ZoneInfo("UTC")


def day_start():
    local = datetime.now(_tz()).replace(hour=0, minute=0, second=0, microsecond=0)
    return local.astimezone(timezone.utc)


def day_key():
    return datetime.now(_tz()).strftime("%Y-%m-%d")


def minutes_between(a, b):
    return max(0.0, (b - a).total_seconds() / 60.0)


# ---------- lookups ----------
def get_service_or_404(service_id):
    sid = service_id if not isinstance(service_id, str) else oid(service_id, "service id")
    service = db.services().find_one({"_id": sid})
    if not service:
        raise HTTPException(status_code=404, detail="Service not found.")
    return service


def avg_minutes(service):
    """Average of the last 20 completed services (needs 3+), otherwise the service's configured default."""
    rows = list(
        db.entries()
        .find({"service_id": service["_id"], "status": "served", "service_minutes": {"$ne": None}}, {"service_minutes": 1})
        .sort("completed_at", -1)
        .limit(20)
    )
    if len(rows) >= 3:
        return max(1.0, sum(r["service_minutes"] for r in rows) / len(rows))
    return float(service.get("avg_service_minutes", 5))


def service_status(service):
    if not service.get("active", True):
        return "closed"
    if service.get("paused"):
        return "paused"
    return "open"


def service_stats(service):
    sid = service["_id"]
    waiting = db.entries().count_documents({"service_id": sid, "status": "waiting"})
    serving = db.entries().find_one({"service_id": sid, "status": "serving"}, {"token": 1})
    served_today = db.entries().count_documents({"service_id": sid, "status": "served", "completed_at": {"$gte": day_start()}})
    avg = avg_minutes(service)
    return {
        "id": str(sid),
        "name": service["name"],
        "description": service.get("description", ""),
        "code": service["code"],
        "location": service.get("location", ""),
        "image": service.get("image"),
        "active": service.get("active", True),
        "paused": bool(service.get("paused")),
        "status": service_status(service),
        "waiting": waiting,
        "now_serving": serving["token"] if serving else None,
        "served_today": served_today,
        "avg_service_minutes": round(avg, 1),
        "default_service_minutes": service.get("avg_service_minutes", 5),
        "est_wait_minutes": math.ceil(waiting * avg),
    }


def entry_view(entry, service):
    position = ahead = est = None
    avg = avg_minutes(service)
    if entry["status"] == "waiting":
        ahead = db.entries().count_documents(
            {"service_id": entry["service_id"], "status": "waiting", "token_number": {"$lt": entry["token_number"]}}
        )
        position = ahead + 1
        est = math.ceil(ahead * avg)
    serving = db.entries().find_one({"service_id": entry["service_id"], "status": "serving"}, {"token": 1})
    return {
        "id": str(entry["_id"]),
        "token": entry["token"],
        "status": entry["status"],
        "position": position,
        "people_ahead": ahead,
        "estimated_wait_minutes": est,
        "now_serving": serving["token"] if serving else None,
        "joined_at": iso(entry.get("joined_at")),
        "called_at": iso(entry.get("called_at")),
        "service": {
            "id": str(service["_id"]),
            "name": service["name"],
            "code": service["code"],
            "image": service.get("image"),
            "location": service.get("location", ""),
            "status": service_status(service),
        },
    }


def announce(service_id):
    """Tell connected browsers that a queue changed so they refresh instantly."""
    events.publish({"type": "queue", "service_id": str(service_id)})


# ---------- notifications ----------
def notify(user_id, ntype, title, message, entry_id=None):
    db.notifications().insert_one(
        {"user_id": user_id, "type": ntype, "title": title, "message": message, "entry_id": entry_id, "read": False, "created_at": now()}
    )
    events.publish({"type": "notification", "ntype": ntype}, user_id=str(user_id))


def check_notifications(service):
    """Send 'approaching' (<=4 people ahead) and 'almost up' (<=1 ahead) alerts exactly once per entry."""
    waiting = list(db.entries().find({"service_id": service["_id"], "status": "waiting"}).sort("token_number", 1))
    for i, e in enumerate(waiting):
        flags = e.get("notified", {})
        if i <= 1 and not flags.get("almost"):
            lead = "You're next in line." if i == 0 else "Only 1 person is ahead of you."
            notify(e["user_id"], "almost", "You're almost up!", f"{lead} Token {e['token']} at {service['name']} - please head to the counter.", e["_id"])
            db.entries().update_one({"_id": e["_id"]}, {"$set": {"notified.almost": True, "notified.approaching": True}})
        elif i <= 4 and not flags.get("approaching"):
            notify(e["user_id"], "approaching", "Your turn is approaching.", f"{i} people are ahead of token {e['token']} at {service['name']}.", e["_id"])
            db.entries().update_one({"_id": e["_id"]}, {"$set": {"notified.approaching": True}})


def write_history(entry, service, outcome, ended_at, service_minutes=None):
    wait = minutes_between(entry["joined_at"], entry.get("called_at") or ended_at)
    db.history().insert_one(
        {
            "user_id": entry["user_id"],
            "entry_id": entry["_id"],
            "service_id": entry["service_id"],
            "service_name": service["name"],
            "token": entry["token"],
            "outcome": outcome,
            "wait_minutes": round(wait, 1),
            "service_minutes": round(service_minutes, 1) if service_minutes is not None else None,
            "joined_at": entry["joined_at"],
            "completed_at": ended_at,
        }
    )


# ---------- student actions ----------
def join_queue(user, service_id):
    service = get_service_or_404(service_id)
    if not service.get("active", True):
        raise HTTPException(status_code=409, detail="This service is currently closed.")
    if service.get("paused"):
        raise HTTPException(status_code=409, detail="This queue is paused by staff. Please try again shortly.")
    if db.entries().find_one({"user_id": user["_id"], "service_id": service["_id"], "active": True}, {"_id": 1}):
        raise HTTPException(status_code=409, detail="You are already in this queue.")

    seq = db.counters().find_one_and_update(
        {"_id": f"{service['_id']}:{day_key()}"}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER
    )["seq"]
    entry = {
        "user_id": user["_id"],
        "service_id": service["_id"],
        "token_number": seq,
        "token": f"{service['code']}-{seq:02d}",
        "status": "waiting",
        "active": True,
        "notified": {"approaching": False, "almost": False},
        "joined_at": now(),
        "called_at": None,
        "completed_at": None,
        "service_minutes": None,
    }
    try:
        entry["_id"] = db.entries().insert_one(entry).inserted_id
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="You are already in this queue.")
    check_notifications(service)
    announce(service["_id"])
    return entry_view(entry, service)


def leave_queue(user, entry_id):
    eid = oid(entry_id, "entry id")
    entry = db.entries().find_one({"_id": eid, "user_id": user["_id"]})
    if not entry or not entry.get("active"):
        raise HTTPException(status_code=404, detail="Active queue entry not found.")
    if entry["status"] == "serving":
        raise HTTPException(status_code=409, detail="You're already being served - please speak to the staff member.")
    t = now()
    updated = db.entries().find_one_and_update(
        {"_id": eid, "status": "waiting"},
        {"$set": {"status": "left", "active": False, "completed_at": t}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=409, detail="This entry has already changed. Refresh and try again.")
    service = get_service_or_404(updated["service_id"])
    write_history(updated, service, "left", t)
    check_notifications(service)
    announce(service["_id"])
    return {"token": updated["token"], "service": service["name"]}


def cancel_user_entries(user_id):
    """Used when an account is deactivated/deleted."""
    for e in list(db.entries().find({"user_id": user_id, "active": True})):
        t = now()
        db.entries().update_one({"_id": e["_id"]}, {"$set": {"status": "left", "active": False, "completed_at": t}})
        svc = get_service_or_404(e["service_id"])
        check_notifications(svc)
        announce(svc["_id"])


def my_active_entries(user):
    rows = list(db.entries().find({"user_id": user["_id"], "active": True}).sort("joined_at", 1))
    out = []
    for e in rows:
        service = db.services().find_one({"_id": e["service_id"]})
        if service:
            out.append(entry_view(e, service))
    return out


# ---------- staff actions ----------
def _names(user_ids):
    rows = db.users().find({"_id": {"$in": list(user_ids)}}, {"name": 1})
    return {r["_id"]: r["name"] for r in rows}


def staff_queue_view(service):
    sid = service["_id"]
    serving = db.entries().find_one({"service_id": sid, "status": "serving"})
    waiting = list(db.entries().find({"service_id": sid, "status": "waiting"}).sort("token_number", 1))
    skipped = list(
        db.entries().find({"service_id": sid, "status": "skipped", "completed_at": {"$gte": day_start()}}).sort("completed_at", -1).limit(5)
    )
    names = _names({e["user_id"] for e in ([serving] if serving else []) + waiting + skipped})
    t = now()
    stats = service_stats(service)
    return {
        "service": stats,
        "serving": None
        if not serving
        else {
            "id": str(serving["_id"]),
            "token": serving["token"],
            "name": names.get(serving["user_id"], "Student"),
            "called_at": iso(serving.get("called_at")),
            "waited_minutes": round(minutes_between(serving["joined_at"], serving.get("called_at") or t), 1),
        },
        "waiting": [
            {
                "id": str(e["_id"]),
                "token": e["token"],
                "name": names.get(e["user_id"], "Student"),
                "position": i + 1,
                "joined_at": iso(e["joined_at"]),
                "waited_minutes": round(minutes_between(e["joined_at"], t), 1),
            }
            for i, e in enumerate(waiting)
        ],
        "skipped": [{"id": str(e["_id"]), "token": e["token"], "name": names.get(e["user_id"], "Student")} for e in skipped],
    }


def serve_next(service):
    if not service.get("active", True):
        raise HTTPException(status_code=409, detail="This service is deactivated.")
    if service.get("paused"):
        raise HTTPException(status_code=409, detail="Queue is paused. Resume it to serve students.")
    t = now()
    # 1. finish whoever is currently being served
    current = db.entries().find_one_and_update(
        {"service_id": service["_id"], "status": "serving"},
        {"$set": {"status": "served", "active": False, "completed_at": t}},
        return_document=ReturnDocument.AFTER,
    )
    if current:
        minutes = minutes_between(current.get("called_at") or t, t)
        db.entries().update_one({"_id": current["_id"]}, {"$set": {"service_minutes": round(minutes, 2)}})
        write_history(current, service, "served", t, minutes)
        notify(current["user_id"], "served", "Thanks for visiting", f"Token {current['token']} at {service['name']} is complete.", current["_id"])
    # 2. call the next waiting student
    nxt = db.entries().find_one_and_update(
        {"service_id": service["_id"], "status": "waiting"},
        {"$set": {"status": "serving", "called_at": t}},
        sort=[("token_number", 1)],
        return_document=ReturnDocument.AFTER,
    )
    if nxt:
        notify(nxt["user_id"], "turn", "It's your turn!", f"Token {nxt['token']} - please go to {service.get('location') or service['name']} now.", nxt["_id"])
    check_notifications(service)
    announce(service["_id"])
    if nxt:
        return f"Now serving {nxt['token']}"
    return "Queue is empty - nobody is waiting."


def skip_current(service):
    t = now()
    current = db.entries().find_one_and_update(
        {"service_id": service["_id"], "status": "serving"},
        {"$set": {"status": "skipped", "active": False, "completed_at": t}},
        return_document=ReturnDocument.AFTER,
    )
    if not current:
        raise HTTPException(status_code=409, detail="Nobody is being served right now.")
    write_history(current, service, "skipped", t)
    notify(current["user_id"], "skipped", "You were skipped", f"Token {current['token']} at {service['name']} was skipped because you weren't at the counter. Rejoin the queue if you still need help.", current["_id"])
    announce(service["_id"])
    return f"Skipped {current['token']}"


def recall(service):
    serving = db.entries().find_one({"service_id": service["_id"], "status": "serving"})
    if serving:
        notify(serving["user_id"], "turn", "It's your turn!", f"Staff is calling token {serving['token']} again - please come to the counter.", serving["_id"])
        return f"Re-called {serving['token']}"
    last = db.entries().find_one(
        {"service_id": service["_id"], "status": "skipped", "completed_at": {"$gte": day_start()}}, sort=[("completed_at", -1)]
    )
    if not last:
        raise HTTPException(status_code=409, detail="There is nobody to recall.")
    try:
        restored = db.entries().find_one_and_update(
            {"_id": last["_id"], "status": "skipped"},
            {"$set": {"status": "serving", "active": True, "called_at": now(), "completed_at": None}},
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="That student has already rejoined the queue.")
    if not restored:
        raise HTTPException(status_code=409, detail="That entry has already changed.")
    db.history().delete_one({"entry_id": last["_id"], "outcome": "skipped"})
    notify(restored["user_id"], "turn", "It's your turn!", f"You've been recalled. Token {restored['token']} - please come to the counter.", restored["_id"])
    announce(service["_id"])
    return f"Recalled {restored['token']}"


def set_paused(service, paused):
    db.services().update_one({"_id": service["_id"]}, {"$set": {"paused": paused}})
    announce(service["_id"])
    return "Queue paused" if paused else "Queue resumed"
