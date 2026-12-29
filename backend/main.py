import sys
import os
import random
import re
import time
from typing import List, Optional
from datetime import datetime, timezone
import json

from fastapi import FastAPI, Depends, HTTPException, status, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func as sqlfunc
from sqlalchemy.exc import IntegrityError

# Ensure ml module is importable
backend_dir = os.path.dirname(os.path.abspath(__file__))
ml_dir = os.path.abspath(os.path.join(backend_dir, "..", "ml"))
if ml_dir not in sys.path:
    sys.path.insert(0, ml_dir)

import models
import schemas
import auth
import migrate
import notify
from database import get_db, get_db_engine_type
from routers import accounts, notifications, records

migrate.upgrade()

app = FastAPI(
    title="PortPilot AI API",
    description="Enterprise Maritime Port Logistics & Predictive Operations Engine",
    version="2.0.0"
)

# ---------------------------------------------------------------------------
# CORS Configuration
# ---------------------------------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(accounts.router)
app.include_router(notifications.router)
app.include_router(records.router)

# ---------------------------------------------------------------------------
# Root & Health Endpoints
# ---------------------------------------------------------------------------

@app.get("/")
def root():
    return {
        "status": "online",
        "service": "PortPilot AI Backend API",
        "version": "2.0.0",
        "database_engine": get_db_engine_type(),
        "docs": "/docs",
        "health": "operational",
        "message": "PortPilot AI backend is active and ready."
    }

# ---------------------------------------------------------------------------
# Shared Helpers
# ---------------------------------------------------------------------------

def extract_berth_code(text: Optional[str]) -> Optional[str]:
    """The model names a berth as "Berth B-02 (Deepwater Quay)". Only the code is stored."""
    match = re.search(r"B-\d+", text or "")
    return match.group(0) if match else None

def as_utc(value: Optional[datetime]) -> Optional[datetime]:
    """SQLite returns times without a zone. They are all stored in UTC."""
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)

# ---------------------------------------------------------------------------
# Machine Learning Endpoints (Waiting-Time Prediction & Model Benchmark)
# ---------------------------------------------------------------------------

@app.post("/api/ml/predict", response_model=schemas.MLPredictResponse)
def predict_vessel_waiting_time(
    req: schemas.MLPredictRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """
    Predict vessel turnaround waiting time using production XGBoost model.
    Evaluates draft constraints, quay occupancy, available cranes, and weather.
    """
    try:
        from predictor import WaitingTimePredictor
        predictor = WaitingTimePredictor()
        prediction = predictor.predict(
            vessel_type=req.vessel_type,
            vessel_length_m=req.vessel_length_m,
            vessel_draft_m=req.vessel_draft_m,
            total_teu=req.total_teu,
            berth_occupancy_ratio=req.berth_occupancy_ratio,
            available_cranes=req.available_cranes,
            yard_density_percent=req.yard_density_percent,
            wind_speed_knots=req.wind_speed_knots,
            eta=req.eta
        )

        # Log prediction to database
        log_entry = models.MLPredictionLog(
            report_id=req.report_id,
            vessel_name=req.vessel_name or "Unknown Vessel",
            imo_number=req.imo_number,
            vessel_type=req.vessel_type,
            model_name=prediction["model_name"],
            model_version=prediction["model_version"],
            predicted_waiting_time_hours=prediction["predicted_waiting_time_hours"],
            confidence_score_percent=prediction["confidence_score_percent"],
            congestion_level=prediction["congestion_level"],
            recommended_berth=prediction["recommended_berth"],
            recommended_cranes=prediction["recommended_cranes"],
            features_json=json.dumps(prediction["operational_factors"])
        )
        db.add(log_entry)

        # If linked to an arrival report, update the report record with ML insights
        if req.report_id:
            report = db.query(models.VesselArrivalReport).filter(models.VesselArrivalReport.id == req.report_id).first()
            if report:
                report.predicted_wait_hours = prediction["predicted_waiting_time_hours"]
                report.congestion_level = prediction["congestion_level"]
                report.confidence_score = prediction["confidence_score_percent"]
                if not report.assigned_berth_code:
                    report.assigned_berth_code = extract_berth_code(prediction["recommended_berth"])

        db.commit()
        return prediction

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"ML Prediction Engine Error: {str(e)}")

@app.get("/api/ml/metrics", response_model=schemas.MLModelMetricsResponse)
def get_ml_metrics():
    """
    Returns comparative evaluation metrics for Random Forest vs XGBoost models:
    MAE, RMSE, R2-score, training sample size, and top feature importances.
    """
    try:
        from predictor import WaitingTimePredictor
        predictor = WaitingTimePredictor()
        return predictor.get_metrics()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load ML model metrics: {str(e)}")

@app.post("/api/ml/retrain")
def retrain_ml_models(
    current_user: models.User = Depends(auth.get_current_port_authority)
):
    """
    Triggers automated retraining of Random Forest and XGBoost models,
    reevaluates metrics, selects the superior model, and saves production artifacts.
    """
    try:
        from train import train_and_evaluate
        metrics = train_and_evaluate()
        # Reload singleton model in predictor
        from predictor import WaitingTimePredictor
        predictor = WaitingTimePredictor()
        predictor._load_model()
        return {
            "status": "success",
            "message": "Models successfully retrained and evaluated.",
            "metrics": metrics
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Retraining error: {str(e)}")

@app.get("/api/ml/predictions", response_model=List[schemas.MLPredictionLogResponse])
def get_ml_predictions_history(
    limit: int = Query(default=20, le=100),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """List recent ML prediction logs."""
    query = db.query(models.MLPredictionLog)
    if current_user.role == models.RoleEnum.SHIPPING_AGENT:
        query = query.join(models.MLPredictionLog.report).filter(models.VesselArrivalReport.sender_id == current_user.id)
    return query.order_by(models.MLPredictionLog.created_at.desc()).limit(limit).all()

# ---------------------------------------------------------------------------
# Port Physical Resources Endpoints (Berths, Cranes, Yard)
# ---------------------------------------------------------------------------

def open_visit(db: Session, report: models.VesselArrivalReport) -> Optional[models.BerthVisit]:
    """The berth visit this vessel is on now, if any."""
    return db.query(models.BerthVisit).filter(
        models.BerthVisit.report_id == report.id,
        models.BerthVisit.departed_at.is_(None),
        models.BerthVisit.withdrawn_at.is_(None),
    ).order_by(models.BerthVisit.id.desc()).first()

def log_withdrawn_berth(db: Session, berth: models.Berth, user: models.User) -> None:
    """Adds a step to the report whose vessel loses this berth before it came alongside."""
    # Berth records may follow the vessel's name with a note such as "(ETA 14:00 UTC)"
    vessel_name = re.sub(r"\s*\(.*\)\s*$", "", berth.current_vessel_name)
    report = db.query(models.VesselArrivalReport).filter(
        models.VesselArrivalReport.vessel_name == vessel_name,
        models.VesselArrivalReport.assigned_berth_code == berth.berth_code,
        models.VesselArrivalReport.status == models.ReportStatusEnum.ACCEPTED,
    ).order_by(models.VesselArrivalReport.id.desc()).first()
    if report:
        db.add(models.ReportStatusHistory(
            report_id=report.id,
            previous_status=report.status.value,
            new_status=report.status.value,
            changed_by_id=user.id,
            notes=f"Berth {berth.berth_code} withdrawn"
        ))
        visit = open_visit(db, report)
        if visit and visit.berth_id == berth.id:
            visit.withdrawn_at = datetime.now(timezone.utc)
        notify.tell_agent(db, report, f"{report.vessel_name} no longer has berth {berth.berth_code}")

@app.get("/api/resources/berths", response_model=List[schemas.BerthResponse])
def list_berths(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """List all quayside berths and their mooring status."""
    return db.query(models.Berth).order_by(models.Berth.berth_code.asc()).all()

@app.patch("/api/resources/berths/{berth_id}", response_model=schemas.BerthResponse)
def update_berth(
    berth_id: int,
    update: schemas.BerthUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_port_authority)
):
    berth = db.query(models.Berth).filter(models.Berth.id == berth_id).first()
    if not berth:
        raise HTTPException(status_code=404, detail="Berth not found")
    
    if update.status is not None:
        berth.status = update.status
    if update.cranes_allocated is not None:
        berth.cranes_allocated = update.cranes_allocated
    if update.current_vessel_name is not None:
        if berth.current_vessel_name and not update.current_vessel_name:
            log_withdrawn_berth(db, berth, current_user)
        berth.current_vessel_name = update.current_vessel_name

    berth.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(berth)
    return berth

@app.get("/api/resources/cranes", response_model=List[schemas.CraneResponse])
def list_cranes(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """List all Ship-to-Shore (STS) gantry cranes."""
    return db.query(models.Crane).order_by(models.Crane.crane_code.asc()).all()

@app.patch("/api/resources/cranes/{crane_id}", response_model=schemas.CraneResponse)
def update_crane(
    crane_id: int,
    update: schemas.CraneUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_port_authority)
):
    crane = db.query(models.Crane).filter(models.Crane.id == crane_id).first()
    if not crane:
        raise HTTPException(status_code=404, detail="Crane not found")

    if update.status is not None:
        crane.status = update.status
    if update.moves_per_hour is not None:
        crane.moves_per_hour = update.moves_per_hour
    if update.assigned_berth_code is not None:
        crane.assigned_berth_code = update.assigned_berth_code

    crane.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(crane)
    return crane

@app.get("/api/resources/yard", response_model=List[schemas.YardBlockResponse])
def list_yard_blocks(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """List all container yard stacking blocks and density levels."""
    return db.query(models.YardBlock).order_by(models.YardBlock.block_code.asc()).all()

@app.patch("/api/resources/yard/{block_id}", response_model=schemas.YardBlockResponse)
def update_yard_block(
    block_id: int,
    update: schemas.YardBlockUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_port_authority)
):
    block = db.query(models.YardBlock).filter(models.YardBlock.id == block_id).first()
    if not block:
        raise HTTPException(status_code=404, detail="Yard block not found")

    if update.current_occupancy_teu is not None:
        block.current_occupancy_teu = update.current_occupancy_teu
        block.density_percent = round((block.current_occupancy_teu / block.capacity_teu) * 100, 1)
    if update.density_percent is not None:
        block.density_percent = update.density_percent
    if update.status is not None:
        block.status = update.status

    block.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(block)
    return block

@app.get("/api/resources/snapshot", response_model=schemas.PortResourceSnapshot)
def get_resource_snapshot(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Real-time physical telemetry aggregation."""
    total_berths = db.query(models.Berth).count()
    available_berths = db.query(models.Berth).filter(models.Berth.status == models.ResourceStatusEnum.AVAILABLE).count()

    total_cranes = db.query(models.Crane).count()
    available_cranes = db.query(models.Crane).filter(
        models.Crane.status.in_([models.ResourceStatusEnum.AVAILABLE, models.ResourceStatusEnum.OPTIMAL])
    ).count()

    yard_blocks = db.query(models.YardBlock).all()
    if yard_blocks:
        avg_density = int(sum(b.density_percent for b in yard_blocks) / len(yard_blocks))
    else:
        avg_density = 74

    incoming_count = db.query(models.VesselArrivalReport).filter(
        models.VesselArrivalReport.status.in_([models.ReportStatusEnum.SENT, models.ReportStatusEnum.ACCEPTED])
    ).count()

    return {
        "available_berths": available_berths,
        "total_berths": total_berths or 4,
        "available_cranes": available_cranes,
        "total_cranes": total_cranes or 6,
        "yard_capacity_percent": avg_density,
        "active_incoming_vessels": incoming_count,
        "database_type": get_db_engine_type().upper()
    }

# ---------------------------------------------------------------------------
# Vessel Registry Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/vessels", response_model=List[schemas.VesselResponse])
def get_vessels(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    return db.query(models.Vessel).order_by(models.Vessel.created_at.desc()).all()

@app.post("/api/vessels", response_model=schemas.VesselResponse, status_code=status.HTTP_201_CREATED)
def create_vessel(
    vessel: schemas.VesselCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    existing = db.query(models.Vessel).filter(models.Vessel.imo_number == vessel.imo_number).first()
    if existing:
        raise HTTPException(status_code=400, detail="Vessel with this IMO number already registered")

    new_vessel = models.Vessel(
        **vessel.model_dump(),
        status=models.VesselStatusEnum.INCOMING,
        submitted_by=current_user.id,
    )
    db.add(new_vessel)
    db.commit()
    db.refresh(new_vessel)
    return new_vessel

# ---------------------------------------------------------------------------
# Vessel Arrival Reports (Sender -> Receiver Workflow)
# ---------------------------------------------------------------------------

def generate_report_number(db: Session) -> str:
    last_id = db.query(sqlfunc.max(models.VesselArrivalReport.id)).scalar() or 0
    return f"PR-{(last_id + 1):04d}"

def port_names(db: Session) -> List[str]:
    """Ports with an authority signed up here, so somebody can receive a report."""
    rows = (
        db.query(models.User.port_name)
        .filter(models.User.role == models.RoleEnum.PORT_AUTHORITY, models.User.is_active.is_(True))
        .distinct()
        .all()
    )
    return sorted({name or "Rotterdam" for (name,) in rows})

def resolve_port(db: Session, typed: Optional[str], is_send: bool) -> str:
    """
    The registered name of the port the agent typed, since reports are matched to a port by exact name.
    "rotterdam", "Port of Rotterdam" and "Rotterdam, NL" all mean Rotterdam. Sending to a port that
    nobody here receives for is refused, because the report would never be seen.
    """
    typed = " ".join((typed or "Rotterdam").split())
    key = re.sub(r"^port of ", "", typed.split(",")[0].strip().lower())
    names = port_names(db)
    for name in names:
        if name.lower() == key:
            return name
    if is_send:
        raise HTTPException(
            status_code=422,
            detail=f"No port authority receives reports for {typed}. You can send to: {', '.join(names) or 'none yet'}.",
        )
    return typed

@app.get("/api/ports", response_model=List[str])
def get_ports(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    """Ports a report can be sent to."""
    return port_names(db)

def score_report(data: schemas.ReportCreate) -> dict:
    """Wait prediction and suggested berth for a report. All None when the model is unavailable."""
    try:
        from predictor import WaitingTimePredictor
        result = WaitingTimePredictor().predict(
            vessel_type=data.vessel_type,
            vessel_length_m=data.vessel_length or 300.0,
            vessel_draft_m=data.vessel_draft or 13.5,
            total_teu=data.total_containers or 5000,
            eta=data.eta
        )
        return {
            "predicted_wait_hours": result["predicted_waiting_time_hours"],
            "congestion_level": result["congestion_level"],
            "confidence_score": result["confidence_score_percent"],
            "assigned_berth_code": extract_berth_code(result["recommended_berth"]),
        }
    except Exception as e:
        print(f"Warning: ML inline prediction skipped: {e}")
        return dict.fromkeys(("predicted_wait_hours", "congestion_level", "confidence_score", "assigned_berth_code"))

def log_report_score(db: Session, report: models.VesselArrivalReport, score: dict) -> None:
    if score["predicted_wait_hours"] is None:
        return
    db.add(models.MLPredictionLog(
        report_id=report.id,
        vessel_name=report.vessel_name,
        imo_number=report.imo_number,
        vessel_type=report.vessel_type,
        predicted_waiting_time_hours=score["predicted_wait_hours"],
        confidence_score_percent=score["confidence_score"],
        congestion_level=score["congestion_level"],
        recommended_berth=score["assigned_berth_code"],
        features_json=json.dumps({"containers": report.total_containers, "draft": report.vessel_draft})
    ))

@app.post("/api/reports", response_model=schemas.ReportResponse, status_code=status.HTTP_201_CREATED)
def create_report(
    report_data: schemas.ReportCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_shipping_agent),
):
    """
    Shipping Agent submits or drafts a Vessel Arrival Report.
    Automatically scores waiting time with ML predictor.
    """
    is_send = report_data.action == "send"
    destination = resolve_port(db, report_data.destination_port, is_send)
    init_status = models.ReportStatusEnum.SENT if is_send else models.ReportStatusEnum.DRAFT
    now = datetime.now(timezone.utc)

    # ML Turnaround Prediction integration
    score = score_report(report_data)

    report = models.VesselArrivalReport(
        report_number=generate_report_number(db),
        sender_id=current_user.id,
        receiver_port=destination,
        status=init_status,
        vessel_name=report_data.vessel_name,
        imo_number=report_data.imo_number,
        vessel_type=report_data.vessel_type,
        vessel_length=report_data.vessel_length,
        vessel_draft=report_data.vessel_draft,
        flag=report_data.flag,
        origin_port=report_data.origin_port,
        destination_port=destination,
        eta=report_data.eta,
        etd=report_data.etd,
        total_containers=report_data.total_containers or 0,
        import_containers=report_data.import_containers or 0,
        export_containers=report_data.export_containers or 0,
        reefer_containers=report_data.reefer_containers or 0,
        hazardous_containers=report_data.hazardous_containers or 0,
        cargo_description=report_data.cargo_description,
        **score,
        sent_at=now if is_send else None,
    )
    # Two reports sent at the same moment can pick the same number. The later one takes the next.
    for attempt in range(20):
        try:
            db.add(report)
            db.flush()
            break
        except IntegrityError:
            db.rollback()
            if attempt == 19:
                raise HTTPException(status_code=503, detail="The server is busy. Send the report again in a moment.")
            time.sleep(random.uniform(0.01, 0.1))
            report.report_number = generate_report_number(db)

    # Create audit history log
    history = models.ReportStatusHistory(
        report_id=report.id,
        previous_status=None,
        new_status=init_status.value,
        changed_by_id=current_user.id,
        notes="Initial report created by shipping agent" if is_send else "Draft created"
    )
    db.add(history)

    # Also log to ML predictions table
    log_report_score(db, report, score)
    if is_send:
        notify.tell_port(db, report, f"New arrival report: {report.vessel_name}")

    db.commit()
    db.refresh(report)

    # Attach sender info
    report.sender = current_user
    return report

@app.get("/api/reports/sent", response_model=List[schemas.ReportResponse])
def get_sent_reports(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_shipping_agent),
):
    """Shipping Agent: list all reports submitted by their agency."""
    reports = (
        db.query(models.VesselArrivalReport)
        .options(joinedload(models.VesselArrivalReport.sender_user))
        .filter(models.VesselArrivalReport.sender_id == current_user.id)
        .order_by(models.VesselArrivalReport.created_at.desc())
        .all()
    )
    for r in reports:
        r.sender = r.sender_user
    return reports

@app.get("/api/reports/incoming", response_model=List[schemas.ReportResponse])
def get_incoming_reports(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_port_authority),
):
    """
    Port Authority: list reports addressed to their port (by port_name),
    excluding unsubmitted drafts.
    """
    port = current_user.port_name or "Rotterdam"
    reports = (
        db.query(models.VesselArrivalReport)
        .options(joinedload(models.VesselArrivalReport.sender_user))
        .filter(
            models.VesselArrivalReport.receiver_port == port,
            models.VesselArrivalReport.status != models.ReportStatusEnum.DRAFT,
            # A draft that was cancelled was never the port's business
            models.VesselArrivalReport.sent_at.is_not(None),
        )
        .order_by(models.VesselArrivalReport.sent_at.desc())
        .all()
    )
    for r in reports:
        r.sender = r.sender_user
    return reports

@app.get("/api/reports/accepted", response_model=List[schemas.ReportResponse])
def get_accepted_reports(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_port_authority),
):
    """Port Authority: list only ACCEPTED reports for their port."""
    port = current_user.port_name or "Rotterdam"
    reports = (
        db.query(models.VesselArrivalReport)
        .options(joinedload(models.VesselArrivalReport.sender_user))
        .filter(
            models.VesselArrivalReport.receiver_port == port,
            models.VesselArrivalReport.status == models.ReportStatusEnum.ACCEPTED,
        )
        .order_by(models.VesselArrivalReport.sent_at.desc())
        .all()
    )
    for r in reports:
        r.sender = r.sender_user
    return reports

def history_entries(rows: List[models.ReportStatusHistory]) -> List[dict]:
    return [
        {
            "id": h.id,
            "report_id": h.report_id,
            "report_number": h.report.report_number,
            "vessel_name": h.report.vessel_name,
            "previous_status": h.previous_status,
            "new_status": h.new_status,
            "changed_by_id": h.changed_by_id,
            "changed_by_name": h.changed_by_user.name if h.changed_by_user else None,
            "notes": h.notes,
            "created_at": h.created_at,
        }
        for h in rows
    ]

# Declared before /api/reports/{report_id}, which would otherwise capture "history" as an id
@app.get("/api/reports/history", response_model=List[schemas.ReportHistoryEntry])
def get_port_history(
    limit: int = Query(default=200, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_port_authority),
):
    """Port Authority: every recorded step of every report sent to their port, newest first."""
    rows = (
        db.query(models.ReportStatusHistory)
        .join(models.ReportStatusHistory.report)
        .options(
            joinedload(models.ReportStatusHistory.report),
            joinedload(models.ReportStatusHistory.changed_by_user),
        )
        .filter(
            models.VesselArrivalReport.receiver_port == (current_user.port_name or "Rotterdam"),
            models.ReportStatusHistory.new_status != models.ReportStatusEnum.DRAFT.value,
            models.VesselArrivalReport.sent_at.is_not(None),
        )
        .order_by(models.ReportStatusHistory.created_at.desc(), models.ReportStatusHistory.id.desc())
        .limit(limit)
        .all()
    )
    return history_entries(rows)

@app.get("/api/reports/{report_id}/history", response_model=List[schemas.ReportHistoryEntry])
def get_report_history(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """Every recorded step of one report, oldest first. Same access rules as the report itself."""
    get_report(report_id, db, current_user)
    query = (
        db.query(models.ReportStatusHistory)
        .options(
            joinedload(models.ReportStatusHistory.report),
            joinedload(models.ReportStatusHistory.changed_by_user),
        )
        .filter(models.ReportStatusHistory.report_id == report_id)
    )
    # Drafting is the agent's own business
    if current_user.role == models.RoleEnum.PORT_AUTHORITY:
        query = query.filter(models.ReportStatusHistory.new_status != models.ReportStatusEnum.DRAFT.value)
    return history_entries(query.order_by(models.ReportStatusHistory.created_at, models.ReportStatusHistory.id).all())

EDITABLE_STATUSES = (
    models.ReportStatusEnum.DRAFT,
    models.ReportStatusEnum.SENT,
    models.ReportStatusEnum.UNDER_REVIEW,
    models.ReportStatusEnum.CHANGES_REQUESTED,
)

REPORT_FIELD_LABELS = {
    "vessel_name": "vessel name",
    "imo_number": "IMO number",
    "vessel_type": "vessel type",
    "vessel_length": "length (m)",
    "vessel_draft": "draft (m)",
    "flag": "flag state",
    "origin_port": "origin port",
    "destination_port": "destination port",
    "eta": "ETA",
    "etd": "ETD",
    "total_containers": "total containers",
    "import_containers": "import containers",
    "export_containers": "export containers",
    "reefer_containers": "reefer containers",
    "hazardous_containers": "hazardous containers",
    "cargo_description": "description",
}

def describe_value(value) -> str:
    if value is None or value == "":
        return "blank"
    if isinstance(value, datetime):
        return as_utc(value).strftime("%d %b %Y %H:%M")
    return f"{value:g}" if isinstance(value, float) else str(value)

@app.put("/api/reports/{report_id}", response_model=schemas.ReportResponse)
def edit_report(
    report_id: int,
    report_data: schemas.ReportCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_shipping_agent),
):
    """
    Shipping Agent edits their own draft, or corrects a report the port has not decided on.
    Sending puts it back in front of the port authority. The wait is predicted again.
    """
    report = db.query(models.VesselArrivalReport).filter(models.VesselArrivalReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if report.sender_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to edit this report")
    if report.status not in EDITABLE_STATUSES:
        raise HTTPException(status_code=409, detail="The port authority has already decided on this report, so it can no longer be edited.")

    was_draft = report.status == models.ReportStatusEnum.DRAFT
    is_send = report_data.action == "send"
    if not is_send and not was_draft:
        raise HTTPException(status_code=409, detail="This report has already been sent, so it cannot be saved as a draft.")

    values = report_data.model_dump(exclude={"action"})
    values["destination_port"] = resolve_port(db, report_data.destination_port, is_send)
    changes = []
    for field, label in REPORT_FIELD_LABELS.items():
        old, new = getattr(report, field), values[field]
        if isinstance(new, datetime):
            new = as_utc(new)
        same = as_utc(old) == new if isinstance(old, datetime) and isinstance(new, datetime) else (old or None) == (new or None)
        if not same:
            changes.append(f"{label} {describe_value(old)} to {describe_value(new)}")
            setattr(report, field, new)

    # Nothing to record when an unchanged report is saved again in the same state
    new_status = models.ReportStatusEnum.SENT if is_send else models.ReportStatusEnum.DRAFT
    if changes or report.status != new_status:
        now = datetime.now(timezone.utc)
        report.receiver_port = report.destination_port
        if changes:
            score = score_report(report_data)
            for field, value in score.items():
                setattr(report, field, value)
            log_report_score(db, report, score)

        note = f"Changed {'; '.join(changes)}" if changes else "No details changed"
        db.add(models.ReportStatusHistory(
            report_id=report.id,
            previous_status=report.status.value,
            new_status=new_status.value,
            changed_by_id=current_user.id,
            # What moved while it was still a draft is of no use to the port
            notes="Draft sent" if was_draft and is_send else note
        ))
        report.status = new_status
        if is_send and report.sent_at is None:
            report.sent_at = now
        report.updated_at = now
        if is_send:
            notify.tell_port(db, report, f"{'New arrival report' if was_draft else 'Report changed by the agent'}: {report.vessel_name}")
        db.commit()
        db.refresh(report)

    report.sender = current_user
    return report

@app.get("/api/reports/{report_id}/visits", response_model=List[schemas.BerthVisitResponse])
def get_report_visits(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """Every berth this vessel was given, with the times it came alongside and left. Oldest first."""
    get_report(report_id, db, current_user)
    visits = db.query(models.BerthVisit).options(joinedload(models.BerthVisit.berth)).filter(
        models.BerthVisit.report_id == report_id
    ).order_by(models.BerthVisit.id).all()
    return [
        {"id": v.id, "berth_code": v.berth.berth_code, "allocated_at": v.allocated_at, "alongside_at": v.alongside_at,
         "departed_at": v.departed_at, "withdrawn_at": v.withdrawn_at}
        for v in visits
    ]

@app.post("/api/reports/{report_id}/cancel", response_model=schemas.ReportResponse)
def cancel_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_shipping_agent),
):
    """Shipping Agent withdraws a report the port has not decided on. It stays on file."""
    report = db.query(models.VesselArrivalReport).filter(models.VesselArrivalReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if report.sender_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to cancel this report")
    if report.status not in EDITABLE_STATUSES:
        raise HTTPException(status_code=409, detail="The port authority has already decided on this report, so it can no longer be cancelled.")
    was_draft = report.status == models.ReportStatusEnum.DRAFT
    db.add(models.ReportStatusHistory(
        report_id=report.id, previous_status=report.status.value, new_status=models.ReportStatusEnum.CANCELLED.value,
        changed_by_id=current_user.id,
    ))
    report.status = models.ReportStatusEnum.CANCELLED
    report.updated_at = datetime.now(timezone.utc)
    if not was_draft:
        notify.tell_port(db, report, f"The agent cancelled {report.vessel_name}")
    db.commit()
    db.refresh(report)
    report.sender = current_user
    return report

@app.get("/api/reports/{report_id}", response_model=schemas.ReportResponse)
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """Get single report. Agent can view their own; Authority can view reports for their port."""
    report = (
        db.query(models.VesselArrivalReport)
        .options(joinedload(models.VesselArrivalReport.sender_user))
        .filter(models.VesselArrivalReport.id == report_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    if current_user.role == models.RoleEnum.SHIPPING_AGENT and report.sender_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this report")

    if current_user.role == models.RoleEnum.PORT_AUTHORITY:
        port = current_user.port_name or "Rotterdam"
        if report.receiver_port != port:
            raise HTTPException(status_code=403, detail="This report is not addressed to your port")

    report.sender = report.sender_user
    return report

_UNDECIDED = (
    models.ReportStatusEnum.UNDER_REVIEW,
    models.ReportStatusEnum.ACCEPTED,
    models.ReportStatusEnum.CHANGES_REQUESTED,
    models.ReportStatusEnum.REJECTED,
)
# What the port can do with a report, from each status. Anything else is refused.
NEXT_STATUSES = {
    models.ReportStatusEnum.SENT: _UNDECIDED,
    models.ReportStatusEnum.UNDER_REVIEW: _UNDECIDED,
    models.ReportStatusEnum.CHANGES_REQUESTED: _UNDECIDED,
    models.ReportStatusEnum.ACCEPTED: (models.ReportStatusEnum.BERTHED,),
    models.ReportStatusEnum.BERTHED: (models.ReportStatusEnum.COMPLETED,),
}

@app.patch("/api/reports/{report_id}/status", response_model=schemas.ReportResponse)
def update_report_status(
    report_id: int,
    update: schemas.ReportStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_port_authority),
):
    """Port Authority updates report status (ACCEPTED, REJECTED, CHANGES_REQUESTED, BERTHED, COMPLETED)."""
    port = current_user.port_name or "Rotterdam"
    report = db.query(models.VesselArrivalReport).filter(models.VesselArrivalReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if report.receiver_port != port:
        raise HTTPException(status_code=403, detail="Not authorized to update this report")

    if update.seen_updated_at and as_utc(update.seen_updated_at) != as_utc(report.updated_at):
        raise HTTPException(status_code=409, detail="This report changed while you had it open. Check the new version, then decide.")

    if update.status not in NEXT_STATUSES.get(report.status, ()):
        raise HTTPException(
            status_code=409,
            detail=f"A report that is {report.status.value.replace('_', ' ').lower()} cannot become {update.status.value.replace('_', ' ').lower()}.",
        )

    prev_status = report.status.value
    now = datetime.now(timezone.utc)
    report.status = update.status
    report.updated_at = now
    if update.status in (models.ReportStatusEnum.BERTHED, models.ReportStatusEnum.COMPLETED):
        visit = open_visit(db, report)
        if update.status == models.ReportStatusEnum.BERTHED:
            report.actual_arrival = now
            if visit:
                visit.alongside_at = now
        else:
            report.actual_departure = now
            if visit:
                visit.departed_at = now
    notify.tell_agent_status(db, report)

    # Audit history record
    history = models.ReportStatusHistory(
        report_id=report.id,
        previous_status=prev_status,
        new_status=update.status.value,
        changed_by_id=current_user.id,
        notes=update.notes or f"Status updated by {current_user.name}"
    )
    db.add(history)
    db.commit()
    db.refresh(report)

    sender = db.query(models.User).filter(models.User.id == report.sender_id).first()
    report.sender = sender
    return report

@app.post("/api/reports/{report_id}/assign-berth", response_model=schemas.ReportResponse)
def assign_berth_to_report(
    report_id: int,
    assignment: schemas.ReportAssignBerth,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_port_authority)
):
    """Assigns an active berth and updates quayside mooring."""
    report = db.query(models.VesselArrivalReport).filter(models.VesselArrivalReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    if report.receiver_port != (current_user.port_name or "Rotterdam"):
        raise HTTPException(status_code=403, detail="This report is not addressed to your port")
    if report.status != models.ReportStatusEnum.ACCEPTED:
        raise HTTPException(status_code=409, detail="Only an accepted vessel that is not alongside yet can be given a berth.")
    berth = db.query(models.Berth).filter(models.Berth.berth_code == assignment.berth_code).first()
    if not berth:
        raise HTTPException(status_code=404, detail="Berth not found")
    here = re.sub(r"\s*\(.*\)\s*$", "", berth.current_vessel_name or "")
    if here and here != report.vessel_name:
        raise HTTPException(status_code=409, detail=f"{berth.berth_code} already has {here}. Choose another berth.")
    if berth.status in (models.ResourceStatusEnum.MAINTENANCE, models.ResourceStatusEnum.CRITICAL):
        raise HTTPException(status_code=409, detail=f"{berth.berth_code} is closed.")

    report.assigned_berth_code = assignment.berth_code
    report.updated_at = datetime.now(timezone.utc)

    db.add(models.ReportStatusHistory(
        report_id=report.id,
        previous_status=report.status.value,
        new_status=report.status.value,
        changed_by_id=current_user.id,
        notes=f"Berth {assignment.berth_code} allocated"
    ))

    # Update the berth physical status
    berth.status = models.ResourceStatusEnum.INCOMING
    berth.current_vessel_name = report.vessel_name
    if assignment.cranes_allocated:
        berth.cranes_allocated = assignment.cranes_allocated

    now = datetime.now(timezone.utc)
    visit = open_visit(db, report)
    if visit and visit.berth_id != berth.id:
        visit.withdrawn_at = now
        visit = None
    if not visit:
        db.add(models.BerthVisit(report_id=report.id, berth_id=berth.id, allocated_at=now))
    notify.tell_agent(db, report, f"{report.vessel_name} has berth {berth.berth_code}")

    db.commit()
    db.refresh(report)
    sender = db.query(models.User).filter(models.User.id == report.sender_id).first()
    report.sender = sender
    return report

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8001, reload=True)
