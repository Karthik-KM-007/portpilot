"""
Answers for one ship at a time, from the models that train.py saved.

    Predictor().predict({"teu": 2400, "berths": 4, "busy": 0.75, "queue": 0.5})

Anything left out is given the middle value of the training data, and named in "assumed".
"""
import json
import os
import threading

import numpy as np
from xgboost import Booster, DMatrix

from features import COLUMNS, FEATURES, MAY_BE_EMPTY

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
VERSION = "real-2025.2"

class Predictor:
    _instance = None
    _lock = threading.Lock()

    def __new__(cls):
        # Others wait here while the first caller loads the models, and only see them once they are ready
        with cls._lock:
            if cls._instance is None:
                instance = super().__new__(cls)
                instance._load()
                cls._instance = instance
        return cls._instance

    def _load(self):
        with open(os.path.join(MODELS, "report.json"), encoding="utf-8") as f:
            self.report = json.load(f)
        self.models = {}
        for name in ("wait", "stay", "long_wait"):
            self.models[name] = Booster({"nthread": 2})
            self.models[name].load_model(os.path.join(MODELS, f"{name}.ubj"))

    def predict(self, facts: dict) -> dict:
        typical = self.report["typical"]
        known = {c: facts[c] for c in COLUMNS if facts.get(c) is not None}
        row = {**dict.fromkeys(COLUMNS, float("nan")), **typical, **known}
        data = DMatrix(np.array([[row[c] for c in COLUMNS]], dtype=float), feature_names=COLUMNS)
        chance = float(self.models["long_wait"].predict(data)[0])
        return {
            "wait": self._hours("wait", data, row),
            "stay": self._hours("stay", data, row),
            "long_wait_percent": round(100 * chance),
            "assumed": [FEATURES[c] for c in COLUMNS if c not in known and c not in MAY_BE_EMPTY],
            "beyond_training": row["teu"] > self.report["largest_teu"],
        }

    def _hours(self, name: str, data: DMatrix, row: dict) -> dict:
        model = self.models[name]
        low, middle, high = np.sort(np.clip(model.predict(data)[0], 0, None))
        # How far each fact moved the middle answer from the average ship's, in hours. The last column is that average.
        parts = model.predict(data, pred_contribs=True)[0][1]
        reasons = sorted(zip(COLUMNS, parts[:-1]), key=lambda p: -abs(p[1]))[:4]
        return {
            "low": round(float(low), 1), "hours": round(float(middle), 1), "high": round(float(high), 1),
            "average_ship": round(float(parts[-1]), 1),
            "reasons": [{"feature": c, "label": FEATURES[c], "value": None if row[c] != row[c] else round(float(row[c]), 2), "hours": round(float(h), 1)} for c, h in reasons],
        }
