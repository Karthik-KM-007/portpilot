"""Real container ship calls in Brazil, 2025, from ANTAQ's public Estatístico Aquaviário."""
import csv
import io
from statistics import median
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session, joinedload

import auth
import models
from database import get_db

router = APIRouter(prefix="/api/records", tags=["Port records"], dependencies=[Depends(auth.get_current_port_authority)])

LONG_WAIT_HOURS = 24
SOURCE = "ANTAQ, Estatístico Aquaviário, 2025"

def matching(db: Session, port: Optional[str], trade: Optional[str]):
    query = db.query(models.RecordedCall)
    if port:
        query = query.filter(models.RecordedCall.port_code == port)
    if trade:
        query = query.filter(models.RecordedCall.trade == trade)
    return query

def summarise(rows: list) -> dict:
    waits, stays = [r.wait_hours for r in rows], [r.stay_hours for r in rows]
    return {
        "calls": len(rows),
        "median_wait_hours": round(median(waits), 1) if rows else None,
        "long_wait_percent": round(100 * sum(w > LONG_WAIT_HOURS for w in waits) / len(rows), 1) if rows else None,
        "median_stay_hours": round(median(stays), 1) if rows else None,
        "teu": round(sum(r.teu for r in rows)),
    }

@router.get("/summary")
def summary(
    port: Optional[str] = None,
    trade: Optional[str] = Query(default=None, pattern="^(INTERNATIONAL|COASTAL)$"),
    db: Session = Depends(get_db),
):
    """Totals, one line for each port, and one for each month. The port list ignores the port filter."""
    call = models.RecordedCall
    columns = (call.port_code, call.departed_on, call.wait_hours, call.stay_hours, call.teu)
    everything = matching(db, None, trade).with_entities(*columns).all()
    names = {p.code: p for p in db.query(models.RecordedPort)}
    by_port: dict = {}
    for row in everything:
        by_port.setdefault(row.port_code, []).append(row)
    chosen = by_port.get(port, []) if port else everything
    by_month: dict = {m: [] for m in range(1, 13)}
    for row in chosen:
        by_month[row.departed_on.month].append(row)
    return {
        "source": SOURCE,
        "long_wait_hours": LONG_WAIT_HOURS,
        "total": summarise(chosen),
        "ports": sorted(
            ({"code": code, "name": names[code].name, "state": names[code].state, **summarise(rows)} for code, rows in by_port.items()),
            key=lambda p: -p["calls"],
        ),
        "months": [{"month": month, **summarise(rows)} for month, rows in by_month.items()],
    }

def as_dict(c: models.RecordedCall) -> dict:
    return {
        "id": c.id, "port": c.port.name, "berth": c.berth_name, "imo_number": c.imo_number, "trade": c.trade,
        "departed_on": c.departed_on.isoformat(), "wait_hours": c.wait_hours, "stay_hours": c.stay_hours, "teu": c.teu,
    }

SORTS = {"latest": models.RecordedCall.departed_on, "wait": models.RecordedCall.wait_hours, "stay": models.RecordedCall.stay_hours, "teu": models.RecordedCall.teu}

@router.get("/calls")
def calls(
    port: Optional[str] = None,
    trade: Optional[str] = Query(default=None, pattern="^(INTERNATIONAL|COASTAL)$"),
    sort: str = Query(default="latest", pattern="^(latest|wait|stay|teu)$"),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = matching(db, port, trade)
    rows = (
        query.options(joinedload(models.RecordedCall.port))
        .order_by(SORTS[sort].desc(), models.RecordedCall.id.desc())
        .offset((page - 1) * size).limit(size).all()
    )
    return {"total": query.count(), "page": page, "size": size, "calls": [as_dict(c) for c in rows]}

@router.get("/calls.csv")
def calls_csv(
    port: Optional[str] = None,
    trade: Optional[str] = Query(default=None, pattern="^(INTERNATIONAL|COASTAL)$"),
    db: Session = Depends(get_db),
):
    rows = matching(db, port, trade).options(joinedload(models.RecordedCall.port)).order_by(models.RecordedCall.departed_on, models.RecordedCall.id)
    out = io.StringIO()
    writer = csv.DictWriter(out, ["id", "port", "berth", "imo_number", "trade", "departed_on", "wait_hours", "stay_hours", "teu"])
    writer.writeheader()
    writer.writerows(as_dict(c) for c in rows)
    return Response(out.getvalue().encode("utf-8-sig"), media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="port-calls-2025.csv"'})
