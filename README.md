# PrognosAI · Turbofan inspection bay

Inspect a simulated engine at its last observed cycle, scrub back through its sensor history, and compare the model’s estimate with the answer NASA held back. The public demo uses gradient boosting. The original Infosys Springboard LSTM experiments are available separately.

[Open the inspection bay](https://prognosai-prw7.onrender.com) · [Interactive API](https://prognosai-prw7.onrender.com/docs) · [Interview guide in Hinglish](STUDY.md)

![PrognosAI inspection bay with a turbofan cutaway, risk-ordered fleet and selected engine](docs/media/inspection-bay.webp)

## A case worth inspecting

Open **Prediction error → Largest absolute misses → Engine 093**. At observed cycle 244, the model estimates **49.78** remaining cycles. The held-out answer is **85**, an underestimate of **35.22 cycles**. Replay the earlier windows to see which readings moved. The schematic’s risk indicator describes the whole engine.

![Recorded browser replay of engine 034 across its observed history](docs/media/replay.gif)

## Results in cycles

| Evaluation | Original RMSE | Selected RMSE | Original MAE | Selected MAE |
| --- | ---: | ---: | ---: | ---: |
| Five folds on training engines, 300 validation cutoffs | 29.78 | 25.41 | 21.00 | 16.23 |
| Official FD001 test, one final observation for each of 100 engines | 27.45 | 13.41 | 19.44 | 10.22 |

The original regressor uses four summaries per sensor. The selected candidate caps training targets at 125 cycles and adds the last-five mean and the difference between the last-ten and first-ten means. Both models use the same tree settings. Validation scores use uncapped truths. Each validation engine contributes three observed prefixes at 25%, 55% and 85% of the usable window-end range. Every window of a given engine stays in the same fold. The candidate improved both validation metrics before the official test comparison. Its final test R² is **0.896**. This experiment compares the combined change and cannot isolate the contribution of each modification.

## Architecture

```mermaid
flowchart TD
    A["NASA FD001 archive"] --> B["Run-to-failure training engines"]
    A --> C["Truncated test histories"]
    B --> D["Engine-disjoint validation"]
    B --> E["Fit selected model on training windows"]
    D --> E
    E --> F["Saved gradient boosting model"]
    C --> G["Replay each observed prefix"]
    F --> G
    G --> H["Fleet summary and per-engine histories"]
    H --> I["FastAPI"]
    F --> I
    I --> J["Browser inspection bay"]
    J -->|"CSV window"| I
```

The build generates model weights, metrics and replays. The Python process loads the model on demand. The browser fetches a small fleet summary, then the selected engine’s history. Scrubbing uses that history locally. A CSV prediction goes back through the same feature extractor as training. The app uses native ES modules, CSS and SVG. There is no frontend compilation step.

## Run from a clean clone

Use Python 3.11.11. From the repository root on macOS or Linux:

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
python download_data.py
python baseline.py
python -m unittest discover -s tests -v
uvicorn api:app --host 0.0.0.0 --port 8000
```

In Windows PowerShell, activate with `.\.venv\Scripts\Activate.ps1`, then set `$env:OMP_NUM_THREADS="2"` and `$env:OPENBLAS_NUM_THREADS="1"`. Open [localhost:8000](http://localhost:8000). The downloader verifies the published archive checksum for the primary source and its commit-pinned fallback. For an offline build, place the three original FD001 files in `data/` first. Reproduce model selection with `python validate_model.py`.

**Smoke test.** Open `/health` and check for `ready`. Select an engine and cycle, download its example CSV, then drop it into **Test a sensor window**. The returned estimate should match the replay gauge to two decimal places. Choosing or dropping a valid file starts inference automatically. A failed model request can be retried with the same file.

The optional browser regression check exercises file selection, drag-and-drop, invalid cells and retry. With the local server running on port 8000, run `python -m pip install playwright`, `python -m playwright install chromium`, then `python tests/browser/csv_upload.py` in a development environment.

| Endpoint | Contents |
| --- | --- |
| `GET /health` | Model and fleet readiness |
| `GET /api/fleet` | Test metrics and final per-engine summaries |
| `GET /api/engines/{id}` | Final estimate, benchmark label and final 30-row window |
| `GET /api/engines/{id}/history` | Observed cycles, raw rows, first prediction index and per-cycle predictions |
| `POST /api/predict` | JSON object with a `sensors` array of 30 × 21 finite values |
| `GET /predict` | Original engine-one example endpoint |

**Deployment.** The root `render.yaml` defines one free native Python web service. Its build downloads data, trains the model and runs the tests. The service binds to `$PORT` and exposes `/health`. After the initial successful visit, a service worker caches the static inspection bay so it can show the wake-up state while the API retries. A first-time visitor on a sleeping instance must wait for Render to serve the initial HTML. CSV contents and predictions are never stored by the application.

## Limitations and provenance

- FD001 is simulated historical data from a single operating condition and fault mode. The model has no evidence of performance on real aircraft, new operating regimes or other C-MAPSS subsets.
- A cycle is the dataset time step. No conversion to flight hours is supported. The 30/80-cycle risk boundaries are illustrative display rules. The training target cap limits early-life resolution.
- Replay uses only readings available at the selected cycle. Its predictions can increase between cycles. Held-out labels and the scatter plot support retrospective evaluation. They are unavailable on an unknown engine.
- Sensor scales are independent. A flat channel is marked constant for the relevant history or plotted window. The feature display shows actual inputs, without assigning a causal fault or calibrated confidence interval.
- This is a **research / portfolio demonstration**, not certified maintenance software or live telemetry.
- A historical commit, `0d4bf5b`, contains the same database password literal in `api.py` and `config.py`. The older example environment file used a placeholder. Rotate any still-valid historical credential. The web app requires no database credentials.

Data credit: Saxena and Goebel, NASA Ames Prognostics Center of Excellence. [NASA C-MAPSS archive and checksum](https://zenodo.org/records/15346912).

## Original LSTM research pipeline

Install `requirements-lstm.txt` in a separate environment. Run `download_data.py`, `preprocessing.py`, `train_model.py` and `evaluate_model.py` in order. The offline sequence model saves its own scaler and weights. The scores above apply to the web model.
