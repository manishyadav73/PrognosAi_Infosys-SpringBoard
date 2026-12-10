# PrognosAI | Engine health intelligence

A predictive maintenance research demonstration originally developed during Infosys Springboard. Estimates remaining useful life (RUL, in cycles) using NASA C-MAPSS FD001 simulated turbofan sensor trajectories.

## Web application
- Interactive fleet risk monitor, engine detail and 30-cycle sensor trends.
- CSV-based prediction and documented REST API at /docs.
- Held-out FD001 test metrics; no hard-coded model scores.
- Lightweight gradient-boosting model trained on 30-cycle sensor windows for CPU hosting. The original LSTM pipeline is separate; the web service does not claim to use the missing original weights.
- No database or credentials required for the public demo; prediction requests are not persisted.

## Run locally (Python 3.11)
```sh
pip install -r requirements.txt
python download_data.py
python baseline.py
python -m unittest discover -s tests
uvicorn api:app --host 0.0.0.0 --port 8000
```
Open http://localhost:8000. If the dataset download fails, obtain the original three FD001 files (train, test, RUL) and put them in data/ before training.

## Deploy on Render (free Python web service)
- Build: `pip install -r requirements.txt && python download_data.py && python baseline.py`
- Start: `uvicorn api:app --host 0.0.0.0 --port $PORT`
- Environment: PYTHON_VERSION=3.11.11, OMP_NUM_THREADS=2, OPENBLAS_NUM_THREADS=1
- Health endpoint: /health. Docker is also supported.
- Free instances may sleep and builds may fail if dataset hosting is unreachable. Do not call the deployment verified until /health and a prediction succeed.

## Original LSTM research pipeline (offline)
```sh
pip install -r requirements-lstm.txt
python download_data.py
python preprocessing.py
python train_model.py
python evaluate_model.py
```
Training and inference use the same saved scaler and 30 × 21 input shape. The model is retrained; old accuracy claims are not carried forward.

## Data and limitations
Source: [NASA PCoE Turbofan Engine Degradation Simulation](https://zenodo.org/records/15346912), Saxena & Goebel, 2008. Archive MD5 is checked by download_data.py. Official FD001 train/test split is retained. Priority thresholds (30 and 80 cycles) are illustrative. This is a research demonstration, not real-time telemetry or certified aviation maintenance guidance.

Security: database credentials were removed from the current code. Previously committed secrets may remain in Git history; rotate them immediately.
