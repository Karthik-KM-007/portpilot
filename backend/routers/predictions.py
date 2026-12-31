import json
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

import auth
import forecast
import models
from database import get_db
from features import work_ahead
from predictor import Predictor

router = APIRouter(prefix="/api/ml", tags=["Predictions"])

class PredictionResponse(BaseModel):
    id: int
    report_id: Optional[int] = None
    vessel_name: str
    model_name: str
    model_version: str
    predicted_waiting_time_hours: float
    wait_low_hours: Optional[float] = None
    wait_high_hours: Optional[float] = None
    predicted_stay_hours: Optional[float] = None
    stay_low_hours: Optional[float] = None
    stay_high_hours: Optional[float] = None
    long_wait_percent: Optional[float] = None
    congestion_level: str
    created_at: datetime
    # The reasons, and what had to be assumed. Older predictions have none.
    details: Optional[dict] = None

def as_response(log: models.MLPredictionLog) -> dict:
    details = json.loads(log.features_json) if log.features_json and log.model_version == forecast.VERSION else None
    return {**{f: getattr(log, f) for f in PredictionResponse.model_fields if f != "details"}, "details": details}

@router.post("/predict/{report_id}", response_model=PredictionResponse)
def predict(report_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_port_authority)):
    """Predicts one ship's wait and berth stay from the port as it is now."""
    report = db.get(models.VesselArrivalReport, report_id)
    if not report or report.receiver_port != (user.port_name or "Rotterdam") or report.sent_at is None:
        raise HTTPException(status_code=404, detail="Report not found")
    if not forecast.score(db, report):
        raise HTTPException(status_code=503, detail="The models are not ready. Run ml/train.py first.")
    db.commit()
    log = db.query(models.MLPredictionLog).filter(models.MLPredictionLog.report_id == report_id).order_by(models.MLPredictionLog.id.desc()).first()
    return as_response(log)

class TryShip(BaseModel):
    containers: int = Field(ge=1, le=9000)
    berths: int = Field(ge=1, le=8)
    busy: int = Field(ge=0, le=8)
    waiting: int = Field(ge=0, le=20)
    recent_wait: float = Field(ge=0, le=96)

@router.post("/try")
def try_ship(ship: TryShip, _: models.User = Depends(auth.get_current_user)):
    """Predicts a made-up ship at a made-up port, to see what the models react to. Nothing is saved."""
    if ship.busy > ship.berths:
        raise HTTPException(status_code=422, detail="There cannot be more busy berths than berths.")
    typical = Predictor().report["typical"]
    # The ships ahead are taken to be ordinary ones, halfway through their stay or their wait
    alongside = [(typical["teu"], typical["stay30"] / 2)] * ship.busy
    return Predictor().predict({
        "teu": ship.containers, "berths": ship.berths, "busy": ship.busy / ship.berths, "queue": ship.waiting / ship.berths,
        "wait7": ship.recent_wait, "wait30": ship.recent_wait, "last3": ship.recent_wait,
        "queue_age": ship.waiting * ship.recent_wait / 2 / ship.berths, "queue_oldest": ship.recent_wait if ship.waiting else 0,
        "backlog": work_ahead(typical["stay30"], typical["pace30"], alongside, [typical["teu"]] * ship.waiting, ship.berths),
    })

@router.get("/predictions", response_model=List[PredictionResponse])
def predictions(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: models.User = Depends(auth.get_current_user),
):
    """Latest predictions first. Agents only see their own ships."""
    query = db.query(models.MLPredictionLog)
    if user.role == models.RoleEnum.SHIPPING_AGENT:
        query = query.join(models.MLPredictionLog.report).filter(models.VesselArrivalReport.sender_id == user.id)
    return [as_response(log) for log in query.order_by(models.MLPredictionLog.id.desc()).limit(limit)]

@router.get("/results")
def results(_: models.User = Depends(auth.get_current_user)):
    """How the models did on ships they had never seen, and what planning with them saved."""
    try:
        return Predictor().report
    except FileNotFoundError:
        raise HTTPException(status_code=503, detail="The models are not ready. Run ml/train.py first.")
