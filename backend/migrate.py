"""
Brings the database up to date, one numbered step at a time. Runs when the server starts.

A step runs once, and is then recorded in the schema_version table. To change the database later,
add a step at the end of STEPS. Never edit a step that has already run somewhere.
"""
import csv
import os
import sqlite3
from datetime import date, datetime, timezone

from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

import models
from database import engine as app_engine

CALLS_CSV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ml", "data", "brazil_container_calls_2025.csv")

def add_missing_tables(connection):
    models.Base.metadata.create_all(bind=connection)

def add_indexes(connection):
    for name, table, columns in (
        ("ix_reports_port_status", "vessel_arrival_reports", "receiver_port, status"),
        ("ix_reports_sender_created", "vessel_arrival_reports", "sender_id, created_at"),
        ("ix_history_report_created", "report_status_history", "report_id, created_at"),
        ("ix_predictions_report_created", "ml_prediction_logs", "report_id, created_at"),
    ):
        connection.execute(text(f"CREATE INDEX IF NOT EXISTS {name} ON {table} ({columns})"))

def add_stay_columns(connection):
    """Room for the second model: hours alongside, and the likely range of each prediction."""
    wanted = {
        "vessel_arrival_reports": ("predicted_stay_hours",),
        "ml_prediction_logs": ("wait_low_hours", "wait_high_hours", "predicted_stay_hours", "stay_low_hours", "stay_high_hours"),
    }
    for table, columns in wanted.items():
        present = {c["name"] for c in inspect(connection).get_columns(table)}
        for column in columns:
            if column not in present:
                connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} FLOAT"))

def add_long_wait_column(connection):
    if "long_wait_percent" not in {c["name"] for c in inspect(connection).get_columns("ml_prediction_logs")}:
        connection.execute(text("ALTER TABLE ml_prediction_logs ADD COLUMN long_wait_percent FLOAT"))

def load_recorded_calls(connection):
    """Real container ship calls published by ANTAQ, Brazil's waterway transport agency."""
    if connection.execute(text("SELECT COUNT(*) FROM recorded_calls")).scalar():
        return
    ports, calls = {}, []
    with open(CALLS_CSV, encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            ports[row["port_code"]] = {
                "code": row["port_code"], "name": row["port_name"], "city": row["city"], "state": row["state"],
                "latitude": float(row["latitude"]), "longitude": float(row["longitude"]),
            }
            calls.append({
                "id": int(row["call_id"]), "port_code": row["port_code"], "berth_code": row["berth_code"],
                "berth_name": row["berth_name"], "imo_number": row["imo_number"] or None, "trade": row["trade"],
                "departed_on": date.fromisoformat(row["departed_on"]), "wait_hours": float(row["wait_hours"]),
                "stay_hours": float(row["stay_hours"]), "teu": float(row["teu"]), "cargo_tonnes": float(row["cargo_tonnes"]),
            })
    connection.execute(models.RecordedPort.__table__.insert(), list(ports.values()))
    connection.execute(models.RecordedCall.__table__.insert(), calls)

STEPS = [
    (1, "Create any missing tables", add_missing_tables),
    (2, "Index the columns that lists are filtered by", add_indexes),
    (3, "Store berth stay predictions and likely ranges", add_stay_columns),
    (4, "Load the real port calls of 2025", load_recorded_calls),
    (5, "Add berth plans", add_missing_tables),
    (6, "Store the chance of a long wait", add_long_wait_column),
]

def back_up(engine) -> None:
    """Copies an existing SQLite file before it is changed. Other databases have their own backup tools."""
    path = engine.url.database
    if engine.dialect.name != "sqlite" or not path or path == ":memory:" or not os.path.exists(path) or not os.path.getsize(path):
        return
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    source, copy = sqlite3.connect(path), sqlite3.connect(f"{path}.{stamp}.bak")
    with copy:
        source.backup(copy)
    source.close()
    copy.close()

def upgrade(engine=app_engine) -> list:
    """Applies the steps this database has not had yet, and returns their numbers."""
    models.SchemaVersion.__table__.create(bind=engine, checkfirst=True)
    with Session(engine) as db:
        done = {version for (version,) in db.query(models.SchemaVersion.version)}
    todo = [step for step in STEPS if step[0] not in done]
    if todo:
        back_up(engine)
    for version, description, run in todo:
        with engine.begin() as connection:
            run(connection)
            connection.execute(models.SchemaVersion.__table__.insert().values(
                version=version, description=description, applied_at=datetime.now(timezone.utc)))
        print(f"Database step {version}: {description}")
    return [step[0] for step in todo]

if __name__ == "__main__":
    print(f"{len(upgrade())} step(s) applied.")
