from fastapi import APIRouter, Depends

from . import db, queue_service as qs
from .schemas import JoinIn, LeaveIn
from .security import require_roles
from .utils import iso, oid

router = APIRouter(prefix="/api", tags=["student"])
student_only = require_roles("student")


@router.get("/services")
def list_services():
    rows = db.services().find().sort("name", 1)
    return [qs.service_stats(s) for s in rows]


@router.get("/services/{service_id}")
def get_service(service_id: str):
    return qs.service_stats(qs.get_service_or_404(service_id))


@router.post("/queue/join", status_code=201)
def join(body: JoinIn, user=Depends(student_only)):
    return qs.join_queue(user, body.service_id)


@router.post("/queue/leave")
def leave(body: LeaveIn, user=Depends(student_only)):
    return qs.leave_queue(user, body.entry_id)


@router.get("/queue/my")
def my_queue(user=Depends(student_only)):
    return qs.my_active_entries(user)


@router.get("/queue/history")
def my_history(user=Depends(student_only)):
    rows = db.history().find({"user_id": user["_id"]}).sort("completed_at", -1).limit(200)
    return [
        {
            "id": str(h["_id"]),
            "service": h["service_name"],
            "token": h["token"],
            "outcome": h.get("outcome", "served"),
            "wait_minutes": h.get("wait_minutes", 0),
            "service_minutes": h.get("service_minutes"),
            "date": iso(h["completed_at"]),
        }
        for h in rows
    ]


@router.get("/notifications")
def notifications(user=Depends(student_only)):
    rows = list(db.notifications().find({"user_id": user["_id"]}).sort("created_at", -1).limit(30))
    unread = db.notifications().count_documents({"user_id": user["_id"], "read": False})
    return {
        "unread": unread,
        "items": [
            {"id": str(n["_id"]), "type": n["type"], "title": n["title"], "message": n["message"], "read": n["read"], "created_at": iso(n["created_at"])}
            for n in rows
        ],
    }


@router.post("/notifications/read-all")
def read_all(user=Depends(student_only)):
    db.notifications().update_many({"user_id": user["_id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}


@router.post("/notifications/{notification_id}/read")
def read_one(notification_id: str, user=Depends(student_only)):
    db.notifications().update_one({"_id": oid(notification_id), "user_id": user["_id"]}, {"$set": {"read": True}})
    return {"ok": True}
