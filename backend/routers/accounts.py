import re
import threading
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import auth
import models
import schemas
from database import get_db

router = APIRouter(prefix="/api/auth", tags=["Accounts"])

MAX_FAILURES, WINDOW_SECONDS = 8, 300
_failures: dict = {}
_lock = threading.Lock()

def _recent(key: str) -> list:
    recent = [t for t in _failures.get(key, []) if time.monotonic() - t < WINDOW_SECONDS]
    if recent:
        _failures[key] = recent
    else:
        _failures.pop(key, None)
    return recent

def token_for(user: models.User) -> dict:
    token = auth.create_access_token(
        data={"sub": user.email, "role": user.role, "port_name": user.port_name},
        expires_delta=auth.timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    return {"access_token": token, "token_type": "bearer"}

def find_user(db: Session, email: str) -> Optional[models.User]:
    return db.query(models.User).filter(func.lower(models.User.email) == email.strip().lower()).first()

class NewPassword(BaseModel):
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def strong_enough(cls, value: str) -> str:
        if len(value.encode()) > 72:
            raise ValueError("Use a shorter password.")
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("Use at least one letter and one number.")
        return value

class Registration(NewPassword):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    company_name: str = Field(min_length=2, max_length=160)
    phone: Optional[str] = Field(default=None, max_length=40)

class ProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    company_name: Optional[str] = Field(default=None, max_length=160)
    phone: Optional[str] = Field(default=None, max_length=40)

class PasswordChange(NewPassword):
    current_password: str

@router.post("/login", response_model=schemas.Token)
def login(data: schemas.LoginRequest, request: Request, db: Session = Depends(get_db)):
    key = f"{request.client.host if request.client else ''}|{data.email.strip().lower()}"
    with _lock:
        if len(_recent(key)) >= MAX_FAILURES:
            raise HTTPException(status_code=429, detail="Too many wrong passwords. Wait five minutes, then try again.")
    user = find_user(db, data.email)
    if not user or not auth.verify_password(data.password, user.password_hash):
        with _lock:
            _failures.setdefault(key, []).append(time.monotonic())
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is closed.")
    with _lock:
        _failures.pop(key, None)
    return token_for(user)

@router.post("/register", response_model=schemas.Token, status_code=status.HTTP_201_CREATED)
def register(data: Registration, db: Session = Depends(get_db)):
    """A shipping agent opens their own account. Port authority accounts are only made by the port."""
    if find_user(db, data.email):
        raise HTTPException(status_code=409, detail="An account with this email already exists. Sign in instead.")
    user = models.User(
        name=data.name.strip(), email=data.email.strip().lower(), password_hash=auth.get_password_hash(data.password),
        role=models.RoleEnum.SHIPPING_AGENT, company_name=data.company_name.strip(), phone=(data.phone or "").strip() or None,
    )
    db.add(user)
    try:
        db.flush()
        db.add(models.ShippingAgent(user_id=user.id, agency_name=user.company_name, contact_person=user.name, phone=user.phone, email=user.email))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists. Sign in instead.")
    return token_for(user)

@router.get("/me", response_model=schemas.UserResponse)
def me(user: models.User = Depends(auth.get_current_user)):
    return user

@router.patch("/me", response_model=schemas.UserResponse)
def update_me(data: ProfileUpdate, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    user.name = data.name.strip()
    user.company_name = (data.company_name or "").strip() or None
    user.phone = (data.phone or "").strip() or None
    db.commit()
    db.refresh(user)
    return user

@router.post("/password")
def change_password(data: PasswordChange, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    if not auth.verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="The current password is not right.")
    user.password_hash = auth.get_password_hash(data.password)
    db.commit()
    return {"changed": True}
