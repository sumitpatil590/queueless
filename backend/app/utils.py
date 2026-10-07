from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException


def oid(value, label="id"):
    try:
        return ObjectId(str(value))
    except (InvalidId, TypeError):
        raise HTTPException(status_code=400, detail=f"Invalid {label}")


def iso(dt):
    return dt.isoformat() if dt else None
