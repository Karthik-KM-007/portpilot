"""
Trains and tests both models on real container ship calls (ANTAQ, Brazil, 2025), then measures what planning
with them saves. Run it from the ml folder:

    ..\\backend\\venv\\Scripts\\python.exe train.py

The models learn from ships that arrived from February to September, and are tested on October to December,
which they have never seen. The files the app uses are then trained on the whole year.
"""
import json
import os
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score, roc_auc_score
from xgboost import DMatrix, XGBClassifier, XGBRegressor

from features import COLUMNS, FEATURES, MAY_BE_EMPTY, work_ahead
from planner import KNOWN_AHEAD, replay

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data", "brazil_container_calls_2025.csv")
OUT = os.path.join(HERE, "models")
THREADS = 4  # keeps a laptop cool
QUANTILES = [0.07, 0.5, 0.93]  # chosen on June to September, so that the range holds for about 8 ships in 10
LONG_WAIT = 24
START, CUT = pd.Timestamp("2025-02-01"), pd.Timestamp("2025-10-01")
SOURCE = "ANTAQ, Estatístico Aquaviário, 2025"

# Several companies share these two ports, and a ship can only use the berths of the one it is booked with.
# The start of the berth code says which.
COMPANIES = {
    "SSZ01": "Santos, BTP", "SSZ02": "Santos, Saboó", "SSZ03": "Santos, Valongo", "SSZ08": "Santos, Tecon",
    "RIO2C1": "Rio de Janeiro, ICTSI", "RIO2C2": "Rio de Janeiro, MultiRio",
}

def terminal(berth_code: str, port_code: str) -> str:
    return next((k for k in COMPANIES if berth_code.startswith(k)), port_code)

def load() -> pd.DataFrame:
    """Adds what was known when each ship arrived. Only the day a ship left is published, so noon is assumed."""
    c = pd.read_csv(DATA, parse_dates=["departed_on"])
    c["wait"], c["stay"] = c.wait_hours, c.stay_hours
    c["left"] = c.departed_on + pd.Timedelta(hours=12)
    c["berthed"] = c.left - pd.to_timedelta(c.stay, unit="h")
    c["arrived"] = c.berthed - pd.to_timedelta(c.wait, unit="h")
    c["international"] = (c.trade == "INTERNATIONAL").astype(int)
    c["terminal"] = [terminal(b, p) for b, p in zip(c.berth_code, c.port_code)]
    c["terminal_name"] = c.terminal.map(COMPANIES).fillna(c.port_name)
    c = pd.concat([g.join(known_on_arrival(g)) for _, g in c.sort_values("arrived").groupby("terminal")])
    c = c.sort_values(["arrived", "call_id"]).reset_index(drop=True)
    return c[c.arrived >= START].reset_index(drop=True)

def known_on_arrival(g: pd.DataFrame) -> pd.DataFrame:
    """For each ship at one terminal: the queue, the berths and the recent past at the moment it arrived."""
    hours = lambda column: column.values.astype("datetime64[s]").astype("int64") / 3600
    arrived, berthed, left = hours(g.arrived), hours(g.berthed), hours(g.left)
    left_day, today = np.floor(left / 24), np.floor(arrived / 24)
    wait, stay, teu, ship = g.wait.values, g.stay.values, g.teu.values, g.imo_number.values
    berths = g.berth_code.nunique()
    mean = lambda values, which: values[which].mean() if which.any() else np.nan
    rows = []
    for k, t in enumerate(arrived):
        age = today[k] - left_day
        gone = age >= 1  # only ships that left on an earlier day are known
        week, month = gone & (age <= 7), gone & (age <= 30)
        alongside, queue = (berthed <= t) & (left > t), (arrived < t) & (berthed > t)
        after = (arrived > t) & (arrived <= t + KNOWN_AHEAD)  # their reports are in, a day ahead
        latest = np.flatnonzero(berthed <= t)
        latest = latest[np.argsort(-berthed[latest], kind="stable")[:3]]
        same = gone & (ship == ship[k])
        stay30, pace30 = mean(stay, month), teu[month].sum() / stay[month].sum() if month.any() else np.nan
        rows.append({
            "berths": berths, "busy": alongside.sum() / berths, "queue": queue.sum() / berths,
            "wait7": mean(wait, week), "wait30": mean(wait, month), "stay30": stay30, "pace30": pace30, "calls7": week.sum() / berths,
            "queue_age": (t - arrived[queue]).sum() / berths, "queue_oldest": (t - arrived[queue]).max() if queue.any() else 0.0,
            "backlog": work_ahead(stay30, pace30, list(zip(teu[alongside], t - berthed[alongside])), list(teu[queue]), berths) if pace30 > 0 else np.nan,
            "last3": wait[latest].mean() if len(latest) else np.nan,
            "ship_wait": mean(wait, same), "ship_stay": mean(stay, same),
            "next24": after.sum() / berths, "next_teu": teu[after].sum() / berths,
        })
    return pd.DataFrame(rows, index=g.index)

SHAPE = dict(n_estimators=350, learning_rate=0.04, max_depth=5, subsample=0.8, colsample_bytree=0.8,
             min_child_weight=8, tree_method="hist", n_jobs=THREADS, random_state=42)

def hours_model() -> XGBRegressor:
    """Gives three answers at once: a low, a middle and a high number of hours."""
    return XGBRegressor(objective="reg:quantileerror", quantile_alpha=np.array(QUANTILES), **SHAPE)

def long_wait_model() -> XGBClassifier:
    return XGBClassifier(objective="binary:logistic", **{**SHAPE, "n_estimators": 200, "max_depth": 4})

def middle(model, X) -> np.ndarray:
    return np.sort(model.predict(X), axis=1).clip(min=0)

def scores(actual, predicted) -> dict:
    return {"mae": round(float(mean_absolute_error(actual, predicted)), 2),
            "median_error": round(float(np.median(np.abs(actual - predicted))), 2),
            "r2": round(float(r2_score(actual, predicted)), 3)}

def importance(model: XGBRegressor, X: pd.DataFrame) -> list:
    """How many hours each fact moved the middle answer, on average over these ships (SHAP values)."""
    moved = np.abs(model.get_booster().predict(DMatrix(X), pred_contribs=True)[:, 1, :-1]).mean(axis=0)
    return [{"feature": f, "label": FEATURES[f], "hours": round(float(h), 2)} for f, h in sorted(zip(COLUMNS, moved), key=lambda x: -x[1])]

def compare(train: pd.DataFrame, test: pd.DataFrame, target: str) -> tuple:
    X, T, y, actual = train[COLUMNS], test[COLUMNS], train[target], test[target].values
    fill = X.median()
    model = hours_model().fit(X, y)
    low, mid, high = middle(model, T).T
    usual = test.terminal.map(train.groupby("terminal")[target].median()).fillna(y.median()).values
    forest = RandomForestRegressor(200, min_samples_leaf=5, max_features=0.5, n_jobs=THREADS, random_state=42).fit(X.fillna(fill), y)
    line = LinearRegression().fit(X.fillna(fill), y)
    table = [
        {"name": "Same guess for every ship", **scores(actual, np.full(len(test), y.median()))},
        {"name": "The port's usual value", **scores(actual, usual)},
        {"name": "Linear regression", **scores(actual, line.predict(T.fillna(fill)))},
        {"name": "Random forest", **scores(actual, forest.predict(T.fillna(fill)))},
        {"name": "XGBoost", **scores(actual, mid), "used": True},
    ]
    return model, {
        "compared": table,
        "in_range_percent": round(100 * float(((actual >= low) & (actual <= high)).mean()), 1),
        "within_6h_percent": round(100 * float((np.abs(actual - mid) <= 6).mean()), 1),
        "importance": importance(model, T),
    }

# ---------------------------------------------------------------------------
# Does planning with these predictions save waiting?
# ---------------------------------------------------------------------------

def experiment(test: pd.DataFrame, traffic: float = 1.0) -> dict:
    """
    The held-out months again, with the hour each ship left drawn at random, three times over.
    Traffic of 1.2 brings the same ships in 20% faster, to see what happens as a port fills up.
    """
    rows, everything = [], {"first": [], "plan": [], "perfect": []}
    for code, g in test.groupby("terminal"):
        share = g.berth_code.value_counts(normalize=True)
        berths = int((share >= 0.05).sum())
        if berths < 2 or len(g) < 60:
            continue
        waits = {k: [] for k in everything}
        for seed in range(3):
            rng = np.random.default_rng(seed)
            shift = rng.uniform(-12, 12, len(g))
            hour = (g.arrived - g.arrived.min()).dt.total_seconds().values / 3600 + shift
            calls = list(zip((hour - hour.min()) / traffic, g.stay.values, g.predicted_stay.values))
            waits["first"] += replay(calls, berths, planned=False)
            waits["plan"] += replay(calls, berths, planned=True)
            waits["perfect"] += replay(calls, berths, planned=True, know_stay=True)
        for k in waits:
            everything[k] += waits[k]
        rows.append({"port_code": code, "name": g.terminal_name.iloc[0], "ships": len(g), "berths": berths, **summary(waits)})
        if traffic == 1:
            print(rows[-1])
    return {"ships": sum(r["ships"] for r in rows), "runs": 3, "known_ahead_hours": KNOWN_AHEAD,
            "total": summary(everything), "ports": sorted(rows, key=lambda r: -r["first"]["mean"])}

def summary(waits: dict) -> dict:
    out = {}
    for k, w in waits.items():
        w = np.array(w)
        out[k] = {"mean": round(float(w.mean()), 2), "p90": round(float(np.percentile(w, 90)), 1),
                  "max": round(float(w.max()), 1), "over_day_percent": round(100 * float((w > LONG_WAIT).mean()), 1)}
    first = np.mean(waits["first"])
    out["saved_percent"] = round(100 * float(1 - np.mean(waits["plan"]) / first), 1) if first else 0.0
    return out

def main():
    calls = load()
    train, test = calls[calls.arrived < CUT], calls[calls.arrived >= CUT].copy()
    print(len(train), "ships to learn from,", len(test), "to test on")
    report = {"trained_at": datetime.now(timezone.utc).isoformat(), "source": SOURCE, "calls": len(calls),
              "train": len(train), "test": len(test), "ports": int(calls.port_code.nunique()), "terminals": int(calls.terminal.nunique()),
              "learned_from": "February to September 2025", "tested_on": "October to December 2025"}
    _, report["wait"] = compare(train, test, "wait")
    stay_model, report["stay"] = compare(train, test, "stay")
    late = long_wait_model().fit(train[COLUMNS], train.wait > LONG_WAIT)
    chance = late.predict_proba(test[COLUMNS])[:, 1]
    actual = (test.wait > LONG_WAIT).values
    usual = test.terminal.map((train.wait > LONG_WAIT).groupby(train.terminal).mean()).fillna(0.25)
    report["long_wait"] = {
        "hours": LONG_WAIT, "auc": round(float(roc_auc_score(actual, chance)), 3),
        "auc_port_usual": round(float(roc_auc_score(actual, usual)), 3), "share_percent": round(100 * float(actual.mean()), 1),
        "checked": [{"said": f"{int(a * 100)} to {int(b * 100)}%", "ships": int(m.sum()), "happened_percent": round(100 * float(actual[m].mean()), 1)}
                    for a, b in ((0, .1), (.1, .25), (.25, .5), (.5, 1)) if (m := (chance >= a) & (chance < b + (b == 1))).any()]}
    for k in ("wait", "stay"):
        print(k, json.dumps(report[k], indent=1))
    print(json.dumps(report["long_wait"], indent=1))
    test["predicted_stay"] = middle(stay_model, test[COLUMNS])[:, 1].clip(min=1)
    report["planning"] = experiment(test)
    busier = (1.1, 1.2, 1.3)
    with ProcessPoolExecutor(len(busier)) as pool:
        runs = pool.map(experiment, [test] * len(busier), busier)
        report["planning"]["busier"] = [{"traffic_percent": 100, **report["planning"]["total"]}] + [
            {"traffic_percent": round(100 * t), **r["total"]} for t, r in zip(busier, runs)]
    for r in report["planning"]["busier"]:
        print(r)

    os.makedirs(OUT, exist_ok=True)
    for name, model, y in (("wait", hours_model(), calls.wait), ("stay", hours_model(), calls.stay), ("long_wait", long_wait_model(), calls.wait > LONG_WAIT)):
        model.fit(calls[COLUMNS], y).save_model(os.path.join(OUT, f"{name}.ubj"))
    # A port with no history of its own yet is given these middle values
    report["typical"] = {c: round(float(v), 3) for c, v in calls[COLUMNS].median().items() if c not in MAY_BE_EMPTY}
    report["largest_teu"] = float(calls.teu.quantile(0.999))
    with open(os.path.join(OUT, "report.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(report, f, indent=1, ensure_ascii=False)
    return report

if __name__ == "__main__":
    main()
