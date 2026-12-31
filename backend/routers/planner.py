"""The planner's place in the app: collects ships and berths, runs ml/planner.py, and keeps the plans that are used."""
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

import auth
import models
import notify
import planner
from database import get_db
from forecast import CLOSED, Status, as_utc, forecast, hours_between
from predictor import Predictor

router = APIRouter(prefix="/api/planner", tags=["Planner"])

WORTH_CHANGING = 1.0  # hours
HALF_SPEED = 2.0  # a berth with no crane of its own borrows one, and works at half speed

# Made-up ships for trying the planner: name, hours until arrival, containers, length, draft
EXAMPLE = [
    ("Northern Dawn", 0, 5200, 366, 15.0), ("Baltic Heron", 1, 900, 170, 9.0), ("Coral Pioneer", 2, 3100, 294, 12.5),
    ("Silver Tern", 3, 700, 160, 8.5), ("Atlas Trader", 4, 4300, 335, 14.0), ("Meridian Star", 6, 1400, 210, 10.5),
    ("Ocean Lantern", 8, 2600, 275, 12.0), ("Kestrel Bay", 10, 600, 150, 8.0), ("Grand Horizon", 13, 6000, 395, 16.0),
    ("Amber Coast", 16, 1800, 230, 11.0), ("Delta Swift", 20, 1100, 185, 9.5), ("Polar Venture", 26, 3500, 300, 13.0),
]

class Storm(BaseModel):
    starts_in: float = Field(ge=0, le=72)
    hours: float = Field(gt=0, le=48)

class LateShip(BaseModel):
    ship: str
    hours: float = Field(gt=0, le=72)

class PlanRequest(BaseModel):
    example: bool = False
    storm: Optional[Storm] = None
    broken_crane: Optional[str] = None
    late: Optional[LateShip] = None

def port_of(user: models.User) -> str:
    return user.port_name or "Rotterdam"

def own_ships(db: Session, port: str, now: datetime) -> list:
    """Accepted ships that have no berth yet."""
    given = db.query(models.BerthVisit.report_id).filter(models.BerthVisit.withdrawn_at.is_(None))
    reports = db.query(models.VesselArrivalReport).filter(
        models.VesselArrivalReport.receiver_port == port, models.VesselArrivalReport.status == Status.ACCEPTED,
        models.VesselArrivalReport.id.not_in(given),
    ).order_by(models.VesselArrivalReport.eta).limit(40).all()
    held = {holder(b) for b in db.query(models.Berth).filter(models.Berth.current_vessel_name.is_not(None))}
    ships = []
    for r in reports:
        if r.vessel_name in held:
            continue
        # A ship whose arrival time has passed is taken to be waiting outside now
        ships.append({"id": str(r.id), "report_id": r.id, "name": r.vessel_name, "arrives_in": max(0.0, hours_between(now, r.eta)),
                      "overdue": as_utc(r.eta) < now, "containers": r.total_containers or 0, "length": r.vessel_length or 0.0, "draft": r.vessel_draft or 0.0})
    return ships

def example_ships() -> list:
    return [{"id": f"example-{i}", "report_id": None, "name": name, "arrives_in": float(eta), "overdue": False,
             "containers": teu, "length": float(length), "draft": draft} for i, (name, eta, teu, length, draft) in enumerate(EXAMPLE)]

def holder(berth: models.Berth) -> str:
    return (berth.current_vessel_name or "").split(" (")[0].strip()

def open_berths(db: Session, port: str, now: datetime, example: bool, broken: Optional[str]) -> list:
    """Each berth with the hours until it is free, and how fast it works with the cranes it has."""
    cranes = db.query(models.Crane).filter(models.Crane.port_name == port).all()
    if broken and broken not in {c.crane_code for c in cranes}:
        raise HTTPException(status_code=422, detail=f"There is no crane {broken}.")
    out = []
    for b in db.query(models.Berth).filter(models.Berth.port_name == port).order_by(models.Berth.berth_code):
        here = [c for c in cranes if c.assigned_berth_code == b.berth_code]
        ready = [c for c in here if c.status not in CLOSED and c.crane_code != broken]
        entry = {"id": b.id, "code": b.berth_code, "name": b.name, "length": b.length_meters, "depth": b.depth_meters,
                 "cranes": len(ready), "cranes_total": len(here), "closed": b.status in CLOSED, "taken_by": None, "free_in": 0.0,
                 "pace": min(HALF_SPEED, len(here) / len(ready)) if ready else HALF_SPEED}
        if not example and holder(b):
            report = db.query(models.VesselArrivalReport).filter(
                models.VesselArrivalReport.vessel_name == holder(b), models.VesselArrivalReport.receiver_port == port,
                models.VesselArrivalReport.status.in_((Status.ACCEPTED, Status.BERTHED)),
            ).order_by(models.VesselArrivalReport.id.desc()).first()
            stay = ((report.predicted_stay_hours if report else None) or Predictor().report["typical"]["stay30"]) * entry["pace"]
            began = report.actual_arrival if report and report.status == Status.BERTHED else None
            start = hours_between(now, began) if began else max(0.0, hours_between(now, report.eta)) if report else 0.0
            entry.update(taken_by=holder(b), free_in=max(1.0, start + stay))
        out.append(entry)
    return out

def tally(slots: list) -> dict:
    waits = [s.wait for s in slots]
    return {"waiting_hours": round(sum(waits), 1), "average_wait": round(sum(waits) / len(waits), 1) if waits else 0.0,
            "longest_wait": round(max(waits, default=0.0), 1), "over_day": sum(w > planner.LONG_WAIT for w in waits)}

def build(db: Session, user: models.User, request: PlanRequest, now: datetime) -> dict:
    port = port_of(user)
    ships = example_ships() if request.example else own_ships(db, port, now)
    berths = open_berths(db, port, now, request.example, request.broken_crane)
    usual = open_berths(db, port, now, request.example, None)
    for s in ships:
        if request.example:
            answer = Predictor().predict({"teu": s["containers"], "berths": len(berths)})
        else:
            answer = forecast(db, port, now + timedelta(hours=s["arrives_in"]), s["containers"], s["report_id"])
        s["stay"] = {k: answer["stay"][k] for k in ("low", "hours", "high")}
        s["beyond_training"] = answer["beyond_training"]
    if request.late and request.late.ship not in {s["id"] for s in ships}:
        raise HTTPException(status_code=422, detail="That ship is not in this plan.")

    def port_with(rows, closed):
        return planner.Port([planner.Berth(b["id"], b["length"], b["depth"], b["free_in"], b["pace"]) for b in rows if not b["closed"]], closed)

    def fleet(late: Optional[LateShip]):
        return [planner.Ship(s["id"], s["arrives_in"] + (late.hours if late and late.ship == s["id"] else 0), max(1.0, s["stay"]["hours"]), s["length"], s["draft"]) for s in ships]

    calm = port_with(usual, None)
    before = planner.optimise(calm, fleet(None))
    changed = bool(request.storm or request.broken_crane or request.late)
    if changed:
        storm = (request.storm.starts_in, request.storm.starts_in + request.storm.hours) if request.storm else None
        today, now_ships = port_with(berths, storm), fleet(request.late)
        moved = {s.id: s for s in now_ships}
        kept = {b: [moved[s.id] for s in row] for b, row in before.items()}
        plan = planner.optimise(today, now_ships, start_from=kept)
        # Moving ships about is work too, so the old plan stays unless the total or the longest wait clearly falls
        old_waits, new_waits = (tally(planner.timetable(today, p)) for p in (kept, plan))
        if all(old_waits[k] - new_waits[k] < WORTH_CHANGING for k in ("waiting_hours", "longest_wait")):
            plan = kept
    else:
        today, now_ships, kept, plan = calm, fleet(None), None, before

    first = planner.first_come(today, now_ships)
    slots, first_slots = planner.timetable(today, plan), planner.timetable(today, first)
    placed = {s.ship for s in slots}
    old = {s.ship: s for s in planner.timetable(calm, before)} if changed else {}
    at = lambda h: (now + timedelta(hours=h)).isoformat()
    show = lambda rows: [{"ship": s.ship, "berth": s.berth, "start_in": round(s.start, 2), "end_in": round(s.end, 2), "start_at": at(s.start),
                          "end_at": at(s.end), "wait": round(s.wait, 1), "moved": s.ship in old and old[s.ship].berth != s.berth} for s in rows]
    return {
        "now": now.isoformat(), "example": request.example, "changed": changed,
        "ships": [{**s, "arrives_in": next(f.ready for f in now_ships if f.id == s["id"])} for s in ships],
        "berths": berths, "slots": show(slots), "first_come_slots": show(first_slots),
        "no_berth": [s["name"] for s in ships if s["id"] not in placed],
        "totals": {"plan": tally(slots), "first_come": tally(first_slots),
                   "before": tally(planner.timetable(calm, before)) if changed else None,
                   "kept": tally(planner.timetable(today, kept)) if changed else None},
        "storm": {"start_in": request.storm.starts_in, "end_in": request.storm.starts_in + request.storm.hours} if request.storm else None,
    }

@router.post("/plan")
def make_plan(request: PlanRequest, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_port_authority)):
    """Works out a plan. Nothing is saved or changed."""
    return build(db, user, request, datetime.now(timezone.utc))

@router.post("/use")
def use_plan(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_port_authority)):
    """Plans the port's own ships afresh, keeps the plan, and tells each agent their berth and time."""
    now = datetime.now(timezone.utc)
    result = build(db, user, PlanRequest(), now)
    if not result["slots"]:
        raise HTTPException(status_code=409, detail="There are no accepted ships to plan.")
    plan = models.BerthPlan(port_name=port_of(user), created_by_id=user.id, created_at=now,
                            waiting_hours=result["totals"]["plan"]["waiting_hours"], first_come_hours=result["totals"]["first_come"]["waiting_hours"])
    codes = {b["id"]: b["code"] for b in result["berths"]}
    for s in result["slots"]:
        start = now + timedelta(hours=s["start_in"])
        plan.slots.append(models.BerthPlanSlot(report_id=int(s["ship"]), berth_id=s["berth"], start_at=start, end_at=now + timedelta(hours=s["end_in"])))
        report = db.get(models.VesselArrivalReport, int(s["ship"]))
        notify.tell_agent(db, report, f"{report.vessel_name} is planned for berth {codes[s['berth']]} on {start:%d %b, %H:%M} UTC")
    db.add(plan)
    db.commit()
    return {"id": plan.id, "ships": len(plan.slots)}

@router.get("/current")
def current(db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_port_authority)):
    """The plan the port last chose to use, in order of berthing. Empty if there is none."""
    plan = db.query(models.BerthPlan).filter(models.BerthPlan.port_name == port_of(user)).order_by(models.BerthPlan.id.desc()).first()
    return [{"report_id": s.report_id, "berth_id": s.berth_id, "start_at": as_utc(s.start_at)} for s in plan.slots] if plan else []

@router.get("/slot/{report_id}")
def slot(report_id: int, db: Session = Depends(get_db), user: models.User = Depends(auth.get_current_user)):
    """The berth and time last planned for a ship, or nothing."""
    report = db.get(models.VesselArrivalReport, report_id)
    allowed = report and (report.sender_id == user.id if user.role == models.RoleEnum.SHIPPING_AGENT else report.receiver_port == port_of(user))
    if not allowed:
        raise HTTPException(status_code=404, detail="Report not found")
    row = db.query(models.BerthPlanSlot).options(joinedload(models.BerthPlanSlot.berth)).filter(
        models.BerthPlanSlot.report_id == report_id).order_by(models.BerthPlanSlot.plan_id.desc()).first()
    return {"berth_code": row.berth.berth_code, "start_at": as_utc(row.start_at), "end_at": as_utc(row.end_at)} if row else None
