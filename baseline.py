"""CPU-friendly, reproducible RUL model for the public demo."""
import json
import numpy as np
import joblib
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from config import DATA_DIR, OUTPUT_DIR

WINDOW = 30
SENSORS = 21

def load_rows(path):
    rows = np.loadtxt(path, ndmin=2)
    if rows.shape[1] != 26 or not np.isfinite(rows).all():
        raise ValueError("Expected 26 finite C-MAPSS columns")
    return rows[np.lexsort((rows[:, 1], rows[:, 0]))]

def engines(rows):
    for engine in np.unique(rows[:, 0]).astype(int):
        yield int(engine), rows[rows[:, 0] == engine]

def window(rows):
    if not len(rows):
        raise ValueError("Empty sensor history")
    rows = np.asarray(rows, dtype=float)[-WINDOW:]
    return np.pad(rows, ((WINDOW-len(rows), 0), (0, 0)), mode="edge")

def features(rows):
    a = np.asarray(rows, dtype=float)
    if a.shape != (WINDOW, SENSORS) or not np.isfinite(a).all():
        raise ValueError("Expected 30 rows of 21 finite raw sensor readings")
    return np.concatenate([a[-1], a.mean(axis=0), a.std(axis=0), (a[-1]-a[0])/(WINDOW-1)])

def model_features(rows):
    base = features(rows)
    a = np.asarray(rows, dtype=float)
    return np.r_[base, a[-5:].mean(axis=0), a[-10:].mean(axis=0) - a[:10].mean(axis=0)]


def replay(model, group):
    """Predictions see only the observed prefix ending at each displayed cycle."""
    readings = group[:, 5:]
    ends = range(min(WINDOW, len(group)), len(group) + 1)
    inputs = [model_features(window(readings[:end])) for end in ends]
    predictions = np.maximum(0, model.predict(np.asarray(inputs))).round(2)
    return {"cycles": group[:, 1].astype(int).tolist(),
            "readings": readings.tolist(), "first_prediction": ends.start - 1,
            "predictions": predictions.tolist()}


def make_model():
    return HistGradientBoostingRegressor(max_iter=150, max_leaf_nodes=23, l2_regularization=1.0, random_state=42)


def train():
    X, y = [], []
    for _, g in engines(load_rows(DATA_DIR / "train_FD001.txt")):
        last = g[-1, 1]
        for end in range(WINDOW, len(g)+1, 5):
            X.append(model_features(g[end-WINDOW:end, 5:]))
            y.append(min(125, last-g[end-1, 1]))
    model = make_model()
    model.fit(np.asarray(X), np.asarray(y))
    history_dir = OUTPUT_DIR / "histories"
    history_dir.mkdir(parents=True, exist_ok=True)
    fleet = []
    actual = np.loadtxt(DATA_DIR / "RUL_FD001.txt", ndmin=1)
    for engine, g in engines(load_rows(DATA_DIR / "test_FD001.txt")):
        raw = window(g[:, 5:])
        history = replay(model, g)
        (history_dir / f"{engine}.json").write_text(json.dumps(history, separators=(",", ":"), allow_nan=False))
        pred = history["predictions"][-1]
        fleet.append({"engine_id": engine, "cycle": int(g[-1,1]), "predicted_rul": round(pred, 2),
                      "actual_rul": float(actual[engine-1]), "sensors": raw.tolist()})
    truth = [e["actual_rul"] for e in fleet]
    preds = [e["predicted_rul"] for e in fleet]
    metrics = {"rmse": round(float(np.sqrt(mean_squared_error(truth, preds))),2),
               "mae": round(float(mean_absolute_error(truth,preds)),2),
               "r2": round(float(r2_score(truth,preds)),3),
               "test_engines": len(fleet), "training_windows": len(X),
               "feature_count": int(model.n_features_in_), "iterations": int(model.n_iter_)}
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, OUTPUT_DIR / "baseline.joblib")
    (OUTPUT_DIR / "fleet.json").write_text(json.dumps({"metrics":metrics,"engines":fleet}, allow_nan=False))
    print(json.dumps(metrics))

if __name__ == "__main__":
    train()
