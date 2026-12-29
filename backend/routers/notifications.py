from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

import auth
import models
from database import get_db

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])

class NotificationResponse(BaseModel):
    id: int
    report_id: int
    message: str
    created_at: datetime
    read_at: Optional[datetime] = None

    class Config:
        from_attributes = True

@router.get("", response_model=List[NotificationResponse])
def list_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: models.User = Depends(auth.get_current_user),
):
    """The signed-in user's messages, newest first."""
    return (
        db.query(models.Notification)
        .filter(models.Notification.user_id == user.id)
        .order_by(models.Notification.id.desc())
        .limit(limit)
        .all()
    )

@router.post("/read")
def mark_read(
    up_to: int = Query(description="Mark this message and every older one as read"),
    db: Session = Depends(get_db),
    user: models.User = Depends(auth.get_current_user),
):
    changed = (
        db.query(models.Notification)
        .filter(models.Notification.user_id == user.id, models.Notification.id <= up_to, models.Notification.read_at.is_(None))
        .update({"read_at": datetime.now(timezone.utc)}, synchronize_session=False)
    )
    db.commit()
    return {"marked": changed}
