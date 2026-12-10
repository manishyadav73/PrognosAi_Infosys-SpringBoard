import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
OUTPUT_DIR = Path(os.getenv("PROGNOS_OUTPUT", str(ROOT / "output"))).resolve()
MODEL_PATH = OUTPUT_DIR / "rul_model.h5"
DATA_PATH = OUTPUT_DIR / "X_train.npy"
