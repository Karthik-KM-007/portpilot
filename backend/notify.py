"""Tells the people a change concerns. The caller commits, so a message is saved with the change or not at all."""
from datetime import datetime, timezone

from sqlalchemy.orm import Session

import models

DECISIONS = {
    models.ReportStatusEnum.UNDER_REVIEW: "The port is reviewing {vessel}",
    models.ReportStatusEnum.ACCEPTED: "The port accepted {vessel}",
    models.ReportStatusEnum.CHANGES_REQUESTED: "The port asked for changes to {vessel}",
    models.ReportStatusEnum.REJECTED: "The port rejected {vessel}",
    models.ReportStatusEnum.BERTHED: "{vessel} is alongside",
    models.ReportStatusEnum.COMPLETED: "{vessel} has departed",
}

def add(db: Session, user_ids, report: models.VesselArrivalReport, message: str) -> None:
    now = datetime.now(timezone.utc)
    for user_id in user_ids:
        db.add(models.Notification(user_id=user_id, report_id=report.id, message=message[:300], created_at=now))

def tell_port(db: Session, report: models.VesselArrivalReport, message: str) -> None:
    users = db.query(models.User).filter(
        models.User.role == models.RoleEnum.PORT_AUTHORITY, models.User.is_active.is_(True)
    ).all()
    add(db, [u.id for u in users if (u.port_name or "Rotterdam") == report.receiver_port], report, message)

def tell_agent(db: Session, report: models.VesselArrivalReport, message: str) -> None:
    add(db, [report.sender_id], report, message)

def tell_agent_status(db: Session, report: models.VesselArrivalReport) -> None:
    if report.status in DECISIONS:
        tell_agent(db, report, DECISIONS[report.status].format(vessel=report.vessel_name))
