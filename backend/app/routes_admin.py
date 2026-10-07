import csv
import io
import re
from datetime import datetime, timedelta
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Response
from pymongo.errors import DuplicateKeyError

from . import analytics as analytics_mod, config, db, queue_service as qs
from .routes_auth import user_public
from .schemas import ServiceIn, ServiceUpdate, UserCreate, UserUpdate
from .security import hash_password, require_roles
from .utils import oid

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_roles("admin"))])


# ---------- services ----------
def _unique_code(name):
    letters = re.sub(r"[^A-Za-z]", "", name).upper() or "S"
    candidates = [letters[:1], letters[:2], letters[:3]] + [f"{letters[:1]}{i}" for i in range(1, 10)]
    for c in candidates:
        if not db.services().find_one({"code": c}, {"_id": 1}):
            return c
    raise HTTPException(status_code=409, detail="Could not generate a unique token prefix. Provide one.")


@router.get("/services")
def admin_services():
    return [qs.service_stats(s) for s in db.services().find().sort("name", 1)]


@router.post("/services", status_code=201)
def create_service(body: ServiceIn):
    code = body.code.upper() if body.code else _unique_code(body.name)
    doc = {
        "name": body.name.strip(),
        "description": body.description.strip(),
        "code": code,
        "location": body.location.strip(),
        "avg_service_minutes": body.avg_service_minutes,
        "image": body.image or None,
        "active": body.active,
        "paused": False,
        "created_at": qs.now(),
    }
    try:
        doc["_id"] = db.services().insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="A service with that name or token prefix already exists.")
    qs.announce(doc["_id"])
    return qs.service_stats(doc)


@router.patch("/services/{service_id}")
def update_service(service_id: str, body: ServiceUpdate):
    service = qs.get_service_or_404(service_id)
    changes = body.model_dump(exclude_unset=True)
    for k in ("name", "description", "location"):
        if k in changes and changes[k] is not None:
            changes[k] = changes[k].strip()
    if changes:
        try:
            db.services().update_one({"_id": service["_id"]}, {"$set": changes})
        except DuplicateKeyError:
            raise HTTPException(status_code=409, detail="A service with that name already exists.")
    qs.announce(service["_id"])
    return qs.service_stats(qs.get_service_or_404(service["_id"]))


@router.delete("/services/{service_id}")
def delete_service(service_id: str):
    service = qs.get_service_or_404(service_id)
    if db.entries().count_documents({"service_id": service["_id"], "active": True}):
        raise HTTPException(status_code=409, detail="This service still has students in its queue. Deactivate it instead, or wait until the queue is clear.")
    db.services().delete_one({"_id": service["_id"]})
    db.users().update_many({"assigned_service_id": service["_id"]}, {"$set": {"assigned_service_id": None}})
    qs.announce(service["_id"])
    return {"ok": True}


# ---------- users ----------
def _service_id_or_none(value):
    if not value:
        return None
    return qs.get_service_or_404(value)["_id"]


@router.get("/users")
def list_users(role: Optional[str] = None, q: Optional[str] = None):
    query = {}
    if role in ("student", "staff", "admin"):
        query["role"] = role
    if q:
        pattern = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"name": pattern}, {"email": pattern}]
    rows = db.users().find(query).sort("created_at", -1).limit(300)
    return [user_public(u) for u in rows]


@router.post("/users", status_code=201)
def create_user(body: UserCreate):
    doc = {
        "name": body.name.strip(),
        "email": body.email,
        "password_hash": hash_password(body.password),
        "role": body.role,
        "student_id": None,
        "phone": None,
        "assigned_service_id": _service_id_or_none(body.assigned_service_id) if body.role == "staff" else None,
        "active": True,
        "created_at": qs.now(),
    }
    try:
        doc["_id"] = db.users().insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    return user_public(doc)


@router.patch("/users/{user_id}")
def update_user(user_id: str, body: UserUpdate, admin=Depends(require_roles("admin"))):
    target = db.users().find_one({"_id": oid(user_id, "user id")})
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    changes = body.model_dump(exclude_unset=True)
    if target["_id"] == admin["_id"] and (changes.get("active") is False or ("role" in changes and changes["role"] != "admin")):
        raise HTTPException(status_code=400, detail="You can't deactivate or demote your own account.")
    update = {}
    if changes.get("name"):
        update["name"] = changes["name"].strip()
    if "role" in changes and changes["role"]:
        update["role"] = changes["role"]
    if "active" in changes and changes["active"] is not None:
        update["active"] = changes["active"]
    if changes.get("password"):
        update["password_hash"] = hash_password(changes["password"])
    new_role = update.get("role", target["role"])
    if "assigned_service_id" in changes or "role" in changes:
        update["assigned_service_id"] = _service_id_or_none(changes.get("assigned_service_id", target.get("assigned_service_id"))) if new_role == "staff" else None
    if update:
        db.users().update_one({"_id": target["_id"]}, {"$set": update})
    if update.get("active") is False or (update.get("role") and update["role"] != "student"):
        qs.cancel_user_entries(target["_id"])
    return user_public(db.users().find_one({"_id": target["_id"]}))


@router.delete("/users/{user_id}")
def delete_user(user_id: str, admin=Depends(require_roles("admin"))):
    target = db.users().find_one({"_id": oid(user_id, "user id")})
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target["_id"] == admin["_id"]:
        raise HTTPException(status_code=400, detail="You can't delete your own account.")
    qs.cancel_user_entries(target["_id"])
    db.notifications().delete_many({"user_id": target["_id"]})
    db.users().delete_one({"_id": target["_id"]})
    return {"ok": True}


# ---------- live queues & statistics ----------
@router.get("/queues")
def live_queues():
    out = []
    for s in db.services().find().sort("name", 1):
        stats = qs.service_stats(s)
        staff = db.users().find({"role": "staff", "assigned_service_id": s["_id"], "active": True}, {"name": 1})
        stats["staff"] = [u["name"] for u in staff]
        out.append(stats)
    return out


@router.get("/stats")
def stats():
    start = qs.day_start()
    tz = ZoneInfo(config.APP_TIMEZONE) if config.APP_TIMEZONE else ZoneInfo("UTC")
    today = list(db.history().find({"outcome": "served", "completed_at": {"$gte": start}}))
    avg_wait = round(sum(h["wait_minutes"] for h in today) / len(today), 1) if today else 0
    svc_minutes = [h["service_minutes"] for h in today if h.get("service_minutes") is not None]
    avg_service = round(sum(svc_minutes) / len(svc_minutes), 1) if svc_minutes else 0

    week_start = start - timedelta(days=6)
    buckets = {}
    for i in range(7):
        d = (start + timedelta(days=i - 6)).astimezone(tz)
        buckets[d.strftime("%Y-%m-%d")] = {"date": d.strftime("%Y-%m-%d"), "label": d.strftime("%a"), "served": 0}
    for h in db.history().find({"outcome": "served", "completed_at": {"$gte": week_start}}, {"completed_at": 1}):
        key = h["completed_at"].astimezone(tz).strftime("%Y-%m-%d")
        if key in buckets:
            buckets[key]["served"] += 1

    services = [qs.service_stats(s) for s in db.services().find().sort("name", 1)]
    return {
        "total_students": db.users().count_documents({"role": "student"}),
        "total_staff": db.users().count_documents({"role": "staff"}),
        "total_users": db.users().count_documents({}),
        "active_services": db.services().count_documents({"active": True}),
        "waiting_now": db.entries().count_documents({"status": "waiting"}),
        "served_today": len(today),
        "avg_wait_minutes": avg_wait,
        "avg_service_minutes": avg_service,
        "daily": list(buckets.values()),
        "per_service": services,
    }


# ---------- analytics ----------
def _history_query(days, service_id):
    days = max(1, min(days, 90))
    query = {"completed_at": {"$gte": qs.day_start() - timedelta(days=days - 1)}}
    if service_id:
        query["service_id"] = oid(service_id, "service id")
    return days, query


@router.get("/analytics")
def analytics(days: int = 14, service_id: Optional[str] = None):
    days, query = _history_query(days, service_id)
    tz = qs._tz()
    rows = list(db.history().find(query))
    return analytics_mod.compute(rows, tz, days, datetime.now(tz).date())


def _csv_safe(value):
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@") else text  # stop spreadsheet formula injection


@router.get("/export/history.csv")
def export_history(days: int = 30, service_id: Optional[str] = None):
    days, query = _history_query(days, service_id)
    rows = list(db.history().find(query).sort("completed_at", 1))
    names = {u["_id"]: u["name"] for u in db.users().find({"_id": {"$in": list({r["user_id"] for r in rows})}}, {"name": 1})}
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["service", "token", "student", "outcome", "wait_minutes", "service_minutes", "joined_at", "completed_at"])
    for r in rows:
        writer.writerow([
            _csv_safe(r["service_name"]), r["token"], _csv_safe(names.get(r["user_id"], "(deleted user)")), r.get("outcome", "served"),
            r.get("wait_minutes"), r.get("service_minutes"), r["joined_at"].isoformat(), r["completed_at"].isoformat(),
        ])
    return Response(content=out.getvalue(), media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="queueless-history.csv"'})
