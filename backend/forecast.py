"""Gathers what the models need to know about a ship and the port right now, and saves their answers."""
import json
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

import models
from predictor import VERSION, Predictor

CLOSED = (models.ResourceStatusEnum.MAINTENANCE, models.ResourceStatusEnum.CRITICAL)
Status = models.ReportStatusEnum

def as_utc(value: Optional[datetime]) -> Optional[datetime]:
    """SQLite returns times without a zone. They are all stored in UTC."""
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)

def hours_between(start: datetime, end: datetime) -> float:
    return (as_utc(end) - as_utc(start)).total_seconds() / 3600

def port_facts(db: Session, port: str, eta: datetime, report_id: Optional[int] = None) -> dict:
    """Berths in use, ships ahead in the queue, and how the last month went at this port."""
    berths = db.query(models.Berth).filter(models.Berth.port_name == port, models.Berth.status.not_in(CLOSED)).all()
    if not berths:
        return {}
    given = db.query(models.BerthVisit.report_id).filter(models.BerthVisit.withdrawn_at.is_(None))
    ahead = db.query(models.VesselArrivalReport).filter(
        models.VesselArrivalReport.receiver_port == port,
        models.VesselArrivalReport.status == Status.ACCEPTED,
        models.VesselArrivalReport.eta < eta,
        models.VesselArrivalReport.id.not_in(given),
        models.VesselArrivalReport.id != (report_id or 0),
    ).count()
    facts = {
        "berths": len(berths),
        "busy": sum(b.status == models.ResourceStatusEnum.IN_USE for b in berths) / len(berths),
        "queue": ahead / len(berths),
    }
    now = datetime.now(timezone.utc)
    done = db.query(models.BerthVisit, models.VesselArrivalReport).join(
        models.VesselArrivalReport, models.VesselArrivalReport.id == models.BerthVisit.report_id
    ).filter(
        models.VesselArrivalReport.receiver_port == port,
        models.BerthVisit.departed_at >= now - timedelta(days=30), models.BerthVisit.alongside_at.is_not(None),
    ).all()
    # Fewer than this many finished visits say little, so the training data's typical values stand in
    if len(done) >= 5:
        week = [(v, r) for v, r in done if as_utc(v.departed_at) >= now - timedelta(days=7)]
        wait = lambda pairs: sum(max(0.0, hours_between(r.eta, v.alongside_at)) for v, r in pairs) / len(pairs)
        stays = sum(hours_between(v.alongside_at, v.departed_at) for v, _ in done)
        facts.update(wait30=wait(done), stay30=stays / len(done), calls7=len(week) / len(berths))
        if week:
            facts["wait7"] = wait(week)
        if stays > 0:
            facts["pace30"] = sum(r.total_containers or 0 for _, r in done) / stays
    return facts

def forecast(db: Session, port: str, eta: datetime, containers: Optional[int], report_id: Optional[int] = None) -> dict:
    # Reports do not say whether a voyage is coastal, so the more common kind is assumed
    return Predictor().predict({**port_facts(db, port, as_utc(eta), report_id), "teu": containers or None})

def level(long_wait_percent: float) -> str:
    return "LOW" if long_wait_percent < 15 else "MODERATE" if long_wait_percent < 35 else "HIGH" if long_wait_percent < 60 else "SEVERE"

def score(db: Session, report: models.VesselArrivalReport) -> Optional[dict]:
    """Predicts for a report, and keeps the answer on it and in the log. The caller commits. None if the models are missing."""
    try:
        answer = forecast(db, report.receiver_port, report.eta, report.total_containers, report.id)
    except Exception as e:
        print(f"Warning: no prediction for {report.report_number}: {e}")
        return None
    wait, stay = answer["wait"], answer["stay"]
    in_range = Predictor().report["wait"]["in_range_percent"]
    report.predicted_wait_hours = wait["hours"]
    report.predicted_stay_hours = stay["hours"]
    report.congestion_level = level(answer["long_wait_percent"])
    report.confidence_score = in_range
    db.add(models.MLPredictionLog(
        report_id=report.id, vessel_name=report.vessel_name, imo_number=report.imo_number, vessel_type=report.vessel_type,
        model_name="XGBoost", model_version=VERSION,
        predicted_waiting_time_hours=wait["hours"], wait_low_hours=wait["low"], wait_high_hours=wait["high"],
        predicted_stay_hours=stay["hours"], stay_low_hours=stay["low"], stay_high_hours=stay["high"],
        long_wait_percent=answer["long_wait_percent"],
        # How often the range held for the test ships
        confidence_score_percent=in_range,
        congestion_level=report.congestion_level, features_json=json.dumps(answer),
    ))
    return answer
