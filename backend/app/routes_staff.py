from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from . import db, queue_service as qs
from .security import require_roles

router = APIRouter(prefix="/api/staff", tags=["staff"])
staff_or_admin = require_roles("staff", "admin")


def resolve_service(user, service_id: Optional[str]):
    """Staff always work on their assigned service; admins pick one via ?service_id=."""
    if user["role"] == "staff":
        if not user.get("assigned_service_id"):
            raise HTTPException(status_code=409, detail="No service is assigned to your account yet. Ask an admin to assign one.")
        return qs.get_service_or_404(user["assigned_service_id"])
    if service_id:
        return qs.get_service_or_404(service_id)
    first = db.services().find_one(sort=[("name", 1)])
    if not first:
        raise HTTPException(status_code=404, detail="No services exist yet.")
    return first


@router.get("/queue")
def queue(service_id: Optional[str] = None, user=Depends(staff_or_admin)):
    return qs.staff_queue_view(resolve_service(user, service_id))


def _action(fn, service_id, user):
    service = resolve_service(user, service_id)
    message = fn(service)
    service = qs.get_service_or_404(service["_id"])  # re-read (pause flag may have changed)
    return {"message": message, "queue": qs.staff_queue_view(service)}


@router.post("/serve-next")
def serve_next(service_id: Optional[str] = None, user=Depends(staff_or_admin)):
    return _action(qs.serve_next, service_id, user)


@router.post("/skip")
def skip(service_id: Optional[str] = None, user=Depends(staff_or_admin)):
    return _action(qs.skip_current, service_id, user)


@router.post("/recall")
def recall(service_id: Optional[str] = None, user=Depends(staff_or_admin)):
    return _action(qs.recall, service_id, user)


@router.post("/pause")
def pause(service_id: Optional[str] = None, user=Depends(staff_or_admin)):
    return _action(lambda s: qs.set_paused(s, True), service_id, user)


@router.post("/resume")
def resume(service_id: Optional[str] = None, user=Depends(staff_or_admin)):
    return _action(lambda s: qs.set_paused(s, False), service_id, user)
