"""Compare one prespecified candidate using only run-to-failure TRAIN engines."""
import json

import numpy as np
from sklearn.model_selection import KFold

from baseline import WINDOW, engines, features, load_rows, make_model, model_features
from config import DATA_DIR

def examples(groups, training):
    result = []
    for _, g in groups:
        # Equal weight for early, middle and late cutoffs of every validation engine.
        ends = (range(WINDOW, len(g) + 1, 5) if training else
                [WINDOW + round((len(g) - WINDOW) * fraction) for fraction in (.25, .55, .85)])
        for end in ends:
            result.append((g[end-WINDOW:end, 5:], g[-1, 1] - g[end-1, 1]))
    return result

def compare():
    groups = list(engines(load_rows(DATA_DIR / "train_FD001.txt")))
    errors = {"baseline": [], "candidate": []}
    for train_ids, validation_ids in KFold(5, shuffle=True, random_state=42).split(groups):
        train = examples([groups[i] for i in train_ids], True)
        val = examples([groups[i] for i in validation_ids], False)
        for name, encode in (("baseline", features), ("candidate", model_features)):
            y = np.array([label for _, label in train])
            if name == "candidate":
                y = np.minimum(125, y)
            model = make_model().fit([encode(rows) for rows, _ in train], y)
            predicted = np.maximum(0, model.predict([encode(rows) for rows, _ in val]))
            errors[name].extend(predicted - [label for _, label in val])
    for name, diff in errors.items():
        print(json.dumps({"model": name, "validation_cutoffs": len(diff),
                          "rmse": round(float(np.sqrt(np.mean(np.square(diff)))), 2),
                          "mae": round(float(np.mean(np.abs(diff))), 2)}))

if __name__ == "__main__":
    compare()
