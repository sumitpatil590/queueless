import re
from typing import Optional

from pydantic import BaseModel, Field, field_validator

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _check_email(v: str) -> str:
    v = v.strip().lower()
    if not EMAIL_RE.match(v):
        raise ValueError("Enter a valid email address")
    return v


def _check_password(v: str) -> str:
    if len(v) < 8 or not re.search(r"[A-Za-z]", v) or not re.search(r"\d", v):
        raise ValueError("Password must be at least 8 characters and include a letter and a number")
    return v


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: str
    password: str = Field(max_length=64)
    student_id: Optional[str] = Field(default=None, max_length=30)

    _email = field_validator("email")(_check_email)
    _password = field_validator("password")(_check_password)


class LoginIn(BaseModel):
    email: str
    password: str = Field(min_length=1, max_length=64)

    @field_validator("email")
    @classmethod
    def lower(cls, v):
        return v.strip().lower()


class ProfileIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=60)
    student_id: Optional[str] = Field(default=None, max_length=30)
    phone: Optional[str] = Field(default=None, max_length=20)


class PasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=64)
    new_password: str = Field(max_length=64)

    _pw = field_validator("new_password")(_check_password)


class JoinIn(BaseModel):
    service_id: str


class LeaveIn(BaseModel):
    entry_id: str


class ServiceIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: str = Field(default="", max_length=220)
    code: Optional[str] = Field(default=None, pattern=r"^[A-Za-z]{1,3}$")
    location: str = Field(default="", max_length=80)
    avg_service_minutes: float = Field(default=5, ge=1, le=120)
    image: Optional[str] = Field(default=None, max_length=40)
    active: bool = True


class ServiceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=60)
    description: Optional[str] = Field(default=None, max_length=220)
    location: Optional[str] = Field(default=None, max_length=80)
    avg_service_minutes: Optional[float] = Field(default=None, ge=1, le=120)
    image: Optional[str] = Field(default=None, max_length=40)
    active: Optional[bool] = None


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: str
    password: str = Field(max_length=64)
    role: str = Field(pattern=r"^(student|staff|admin)$")
    assigned_service_id: Optional[str] = None

    _email = field_validator("email")(_check_email)
    _password = field_validator("password")(_check_password)


class UserUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=60)
    role: Optional[str] = Field(default=None, pattern=r"^(student|staff|admin)$")
    assigned_service_id: Optional[str] = None
    active: Optional[bool] = None
    password: Optional[str] = Field(default=None, max_length=64)

    @field_validator("password")
    @classmethod
    def pw(cls, v):
        return _check_password(v) if v else None
