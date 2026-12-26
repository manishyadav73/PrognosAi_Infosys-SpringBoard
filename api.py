from functools import lru_cache
import hashlib
import json
from pathlib import Path
import joblib
from fastapi import FastAPI, HTTPException
from fastapi.openapi.docs import get_redoc_html, get_swagger_ui_html, get_swagger_ui_oauth2_redirect_html
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from baseline import features, model_features
from config import OUTPUT_DIR

app = FastAPI(title="PrognosAI", version="2.1.0", docs_url=None, redoc_url=None)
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

@app.get("/docs", include_in_schema=False)
def docs():
    cdn = "https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14"
    return get_swagger_ui_html(openapi_url=app.openapi_url, title="PrognosAI · API",
                               swagger_js_url=f"{cdn}/swagger-ui-bundle.js",
                               swagger_css_url=f"{cdn}/swagger-ui.css",
                               swagger_favicon_url="/static/mark.svg",
                               oauth2_redirect_url="/docs/oauth2-redirect")


@app.get("/docs/oauth2-redirect", include_in_schema=False)
def docs_redirect():
    return get_swagger_ui_oauth2_redirect_html()


@app.get("/redoc", include_in_schema=False)
def redoc():
    return get_redoc_html(openapi_url=app.openapi_url, title="PrognosAI · Reference",
                          redoc_js_url="https://cdn.jsdelivr.net/npm/redoc@2.2.0/bundles/redoc.standalone.js",
                          redoc_favicon_url="/static/mark.svg", with_google_fonts=False)


@lru_cache(maxsize=1)
def shell_source():
    root = PAGE.parent
    paths = [PAGE, *sorted((root / "static").glob("*"))]
    worker = (root / "shell-worker.js").read_text()
    digest = hashlib.sha256(worker.encode())
    routes = []
    for path in paths:
        digest.update(path.name.encode() + b"\0" + path.read_bytes())
        routes.append("/" if path == PAGE else "/" + path.relative_to(root).as_posix())
    prefix = f"const SHELL_REVISION = {json.dumps(digest.hexdigest())};\n"
    prefix += f"const SHELL_FILES = {json.dumps(routes)};\n"
    return prefix + worker


@app.get("/sw.js", include_in_schema=False)
def shell_worker():
    return Response(shell_source(), media_type="application/javascript",
                    headers={"Cache-Control": "no-cache"})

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
