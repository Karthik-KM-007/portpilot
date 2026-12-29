from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from database import get_db
import models
import os
import secrets
from dotenv import load_dotenv

load_dotenv()


def load_secret() -> str:
    """The key that signs sign-ins. Without a private one in .env, this computer makes and keeps its own."""
    configured = os.getenv("JWT_SECRET", "")
    if configured and not configured.startswith("supersecretkey"):
        return configured
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".jwt_secret")
    try:
        with open(path, "x", encoding="ascii") as f:
            f.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    with open(path, encoding="ascii") as f:
        return f.read().strip()

SECRET_KEY = load_secret()
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 # 24 hours for demo

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    user = db.query(models.User).filter(models.User.email == email).first()
    if user is None or not user.is_active:
        raise credentials_exception
    return user

def get_current_shipping_agent(current_user: models.User = Depends(get_current_user)):
    if current_user.role != models.RoleEnum.SHIPPING_AGENT:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return current_user

def get_current_port_authority(current_user: models.User = Depends(get_current_user)):
    if current_user.role != models.RoleEnum.PORT_AUTHORITY:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return current_user
