"""Gathers what the models need to know about a ship and the port right now, and saves their answers."""
import json
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

import models
from features import work_ahead
from predictor import VERSION, Predictor

CLOSED = (models.ResourceStatusEnum.MAINTENANCE, models.ResourceStatusEnum.CRITICAL)
Status = models.ReportStatusEnum
LONGEST = 30 * 24.0

def as_utc(value: Optional[datetime]) -> Optional[datetime]:
    """SQLite returns times without a zone. They are all stored in UTC."""
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)

def hours_between(start: datetime, end: datetime) -> float:
    return (as_utc(end) - as_utc(start)).total_seconds() / 3600

def holder(berth: models.Berth) -> str:
    return (berth.current_vessel_name or "").split(" (")[0].strip()

def port_facts(db: Session, port: str, eta: datetime, report_id: Optional[int] = None, imo: Optional[str] = None) -> dict:
    """The queue, the berths and the last month at this port, as a ship arriving at that time will find them."""
    berths = db.query(models.Berth).filter(models.Berth.port_name == port, models.Berth.status.not_in(CLOSED)).all()
    if not berths:
        return {}
    now = datetime.now(timezone.utc)
    arrives = max(as_utc(eta), now)
    given = db.query(models.BerthVisit.report_id).filter(models.BerthVisit.withdrawn_at.is_(None))
    here = db.query(models.VesselArrivalReport).filter(models.VesselArrivalReport.receiver_port == port)
    in_berths = [holder(b) for b in berths if holder(b)]
    expected = here.filter(
        models.VesselArrivalReport.status == Status.ACCEPTED, models.VesselArrivalReport.id.not_in(given),
        models.VesselArrivalReport.vessel_name.not_in(in_berths), models.VesselArrivalReport.id != (report_id or 0),
    ).all()
    ahead = [r for r in expected if as_utc(r.eta) < as_utc(eta)]
    behind = [r for r in expected if as_utc(eta) <= as_utc(r.eta) <= arrives + timedelta(hours=24)]
    waited = [min(LONGEST, max(0.0, hours_between(r.eta, arrives))) for r in ahead]
    facts = {
        "berths": len(berths),
        "busy": sum(b.status == models.ResourceStatusEnum.IN_USE for b in berths) / len(berths),
        "queue": len(ahead) / len(berths),
        "queue_age": sum(waited) / len(berths), "queue_oldest": max(waited, default=0.0),
        "next24": len(behind) / len(berths), "next_teu": sum(r.total_containers or 0 for r in behind) / len(berths),
    }
    past = [(v, r, max(0.0, hours_between(r.eta, v.alongside_at))) for v, r in db.query(models.BerthVisit, models.VesselArrivalReport).join(
        models.VesselArrivalReport, models.VesselArrivalReport.id == models.BerthVisit.report_id
    ).filter(models.VesselArrivalReport.receiver_port == port, models.BerthVisit.alongside_at.is_not(None), models.BerthVisit.withdrawn_at.is_(None)).order_by(models.BerthVisit.alongside_at.desc())]
    # A longer wait than this is a report that was forgotten, not a ship at anchor
    past = [p for p in past if p[2] <= LONGEST]
    average = lambda values: sum(values) / len(values)
    stayed = lambda v: hours_between(v.alongside_at, v.departed_at)
    done = [p for p in past if p[0].departed_at and as_utc(p[0].departed_at) >= now - timedelta(days=30)]
    # Fewer than this many finished visits say little, so the training data's typical values stand in
    if len(done) >= 5:
        week = [p for p in done if as_utc(p[0].departed_at) >= now - timedelta(days=7)]
        stays = sum(stayed(v) for v, _, _ in done)
        facts.update(wait30=average([w for _, _, w in done]), stay30=stays / len(done), calls7=len(week) / len(berths), last3=average([w for _, _, w in past[:3]]))
        if week:
            facts["wait7"] = average([w for _, _, w in week])
        if stays > 0:
            facts["pace30"] = sum(r.total_containers or 0 for _, r, _ in done) / stays
    before = [p for p in past if imo and p[1].imo_number == imo and p[0].departed_at]
    if before:
        facts.update(ship_wait=average([w for _, _, w in before]), ship_stay=average([stayed(v) for v, _, _ in before]))
    typical = Predictor().report["typical"]
    stay30, pace30 = facts.get("stay30", typical["stay30"]), facts.get("pace30") or typical["pace30"]
    alongside = []
    for name in in_berths:
        r = here.filter(models.VesselArrivalReport.vessel_name == name, models.VesselArrivalReport.status.in_((Status.ACCEPTED, Status.BERTHED))
                        ).order_by(models.VesselArrivalReport.id.desc()).first()
        began = r.actual_arrival if r and r.status == Status.BERTHED else None
        alongside.append(((r.total_containers if r else None) or typical["teu"], max(0.0, hours_between(began, arrives)) if began else 0.0))
    facts["backlog"] = work_ahead(stay30, pace30, alongside, [r.total_containers or typical["teu"] for r in ahead], len(berths))
    return facts

def forecast(db: Session, port: str, eta: datetime, containers: Optional[int], report_id: Optional[int] = None, imo: Optional[str] = None) -> dict:
    # Reports do not say whether a voyage is coastal, so the more common kind is assumed
    return Predictor().predict({**port_facts(db, port, as_utc(eta), report_id, imo), "teu": containers or None})

def level(long_wait_percent: float) -> str:
    return "LOW" if long_wait_percent < 15 else "MODERATE" if long_wait_percent < 35 else "HIGH" if long_wait_percent < 60 else "SEVERE"

def score(db: Session, report: models.VesselArrivalReport) -> Optional[dict]:
    """Predicts for a report, and keeps the answer on it and in the log. The caller commits. None if the models are missing."""
    try:
        answer = forecast(db, report.receiver_port, report.eta, report.total_containers, report.id, report.imo_number)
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
