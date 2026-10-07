from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError

from . import db
from .queue_service import now
from .schemas import LoginIn, PasswordIn, ProfileIn, RegisterIn
from .security import create_access_token, get_current_user, hash_password, verify_password
from .utils import iso

router = APIRouter(prefix="/api/auth", tags=["auth"])


def user_public(u):
    service_name = None
    if u.get("assigned_service_id"):
        s = db.services().find_one({"_id": u["assigned_service_id"]}, {"name": 1})
        service_name = s["name"] if s else None
    return {
        "id": str(u["_id"]),
        "name": u["name"],
        "email": u["email"],
        "role": u["role"],
        "student_id": u.get("student_id"),
        "phone": u.get("phone"),
        "active": u.get("active", True),
        "assigned_service_id": str(u["assigned_service_id"]) if u.get("assigned_service_id") else None,
        "assigned_service_name": service_name,
        "created_at": iso(u.get("created_at")),
    }


@router.post("/register", status_code=201)
def register(body: RegisterIn):
    doc = {
        "name": body.name.strip(),
        "email": body.email,
        "password_hash": hash_password(body.password),
        "role": "student",  # self-registration can only create students
        "student_id": (body.student_id or "").strip() or None,
        "phone": None,
        "active": True,
        "created_at": now(),
    }
    try:
        doc["_id"] = db.users().insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    return {"token": create_access_token(doc), "user": user_public(doc)}


@router.post("/login")
def login(body: LoginIn):
    user = db.users().find_one({"email": body.email})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    if not user.get("active", True):
        raise HTTPException(status_code=403, detail="This account has been deactivated. Contact an administrator.")
    return {"token": create_access_token(user), "user": user_public(user)}


@router.get("/me")
def me(user=Depends(get_current_user)):
    return user_public(user)


@router.patch("/me")
def update_me(body: ProfileIn, user=Depends(get_current_user)):
    changes = body.model_dump(exclude_unset=True)
    for key in ("student_id", "phone"):
        if key in changes:
            changes[key] = (changes[key] or "").strip() or None
    if "name" in changes and changes["name"]:
        changes["name"] = changes["name"].strip()
    if changes:
        db.users().update_one({"_id": user["_id"]}, {"$set": changes})
    return user_public(db.users().find_one({"_id": user["_id"]}))


@router.post("/change-password")
def change_password(body: PasswordIn, user=Depends(get_current_user)):
    if not verify_password(body.current_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    db.users().update_one({"_id": user["_id"]}, {"$set": {"password_hash": hash_password(body.new_password)}})
    return {"message": "Password updated."}
