from functools import lru_cache
import json
from pathlib import Path
import numpy as np
import joblib
from fastapi import FastAPI, HTTPException
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from baseline import features, model_features
from config import OUTPUT_DIR

app = FastAPI(title="PrognosAI", version="2.0.0")
PAGE = Path(__file__).resolve().parent / "index.html"

app.add_middleware(GZipMiddleware, minimum_size=1000)
app.mount("/static", StaticFiles(directory=PAGE.parent / "static"), name="static")

@lru_cache(maxsize=1)
def assets():
    try:
        return (joblib.load(OUTPUT_DIR / "baseline.joblib"),
                json.loads((OUTPUT_DIR / "fleet.json").read_text()))
    except (OSError, ValueError) as exc:
        raise HTTPException(503, "Model unavailable. Run download_data.py and baseline.py.") from exc

class SensorWindow(BaseModel):
    sensors: list[list[float]] = Field(min_length=30, max_length=30)

@app.get("/", include_in_schema=False)
def home():
    return FileResponse(PAGE)

@app.get("/health")
def health():
    assets()
    return {"status":"ready","model":"FD001 gradient boosting"}

@app.get("/api/fleet")
def fleet():
    _, data = assets()
    return {"metrics":data["metrics"], "engines":[{k:v for k,v in e.items() if k!="sensors"} for e in data["engines"]]}

@app.get("/api/engines/{engine_id}")
def engine(engine_id:int):
    _, data = assets()
    for e in data["engines"]:
        if e["engine_id"] == engine_id:
            return e
    raise HTTPException(404, "Engine not found")

@app.get("/api/engines/{engine_id}/history")
def history(engine_id: int):
    engine(engine_id)
    path = OUTPUT_DIR / "histories" / f"{engine_id}.json"
    if not path.is_file():
        raise HTTPException(503, "Replay unavailable. Rebuild the model artifacts.")
    return FileResponse(path, media_type="application/json")

@app.post("/api/predict")
def predict(payload:SensorWindow):
    model, _ = assets()
    encode = features if model.n_features_in_ == 84 else model_features
    try:
        f = encode(payload.sensors)
    except (ValueError, TypeError) as exc:
        raise HTTPException(422, "Expected 30 rows of 21 finite raw sensor readings") from exc
    return {"predicted_rul":round(max(0.,float(model.predict(f[None,:])[0])),2),
            "unit":"cycles","model":"FD001 gradient boosting"}

@app.get("/predict")
def legacy_predict():
    e = engine(1)
    return {"engine_id":1,"predicted_rul":e["predicted_rul"]}
