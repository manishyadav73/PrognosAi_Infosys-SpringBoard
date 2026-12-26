"""Exercise the HTTP contract against reproducible model fixtures."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import joblib
import numpy as np
from fastapi.testclient import TestClient
from sklearn.dummy import DummyRegressor

import api


class ApiTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        setting = patch.object(api, "OUTPUT_DIR", self.root)
        setting.start()
        self.addCleanup(setting.stop)
        api.assets.cache_clear()
        self.addCleanup(api.assets.cache_clear)
        self.window = np.ones((30, 21)).tolist()
        model = DummyRegressor(strategy="constant", constant=12).fit([[0] * 84], [12])
        joblib.dump(model, self.root / "baseline.joblib")
        self.detail = {"engine_id": 1, "cycle": 30, "actual_rul": 11,
                       "predicted_rul": 12, "sensors": self.window}
        (self.root / "fleet.json").write_text(json.dumps({
            "metrics": {"test_engines": 1}, "engines": [self.detail]}))
        self.client = TestClient(api.app)
        self.addCleanup(self.client.close)

    def test_home_health_and_static(self):
        self.assertIn("PrognosAI", self.client.get("/").text)
        self.assertEqual(self.client.get("/health").json()["status"], "ready")
        self.assertEqual(self.client.get("/static/tokens.css").status_code, 200)
        self.assertEqual(self.client.get("/static/missing.css").status_code, 404)

    def test_api_documentation(self):
        self.assertIn("swagger-ui-dist@5.17.14", self.client.get("/docs").text)
        self.assertIn("redoc@2.2.0", self.client.get("/redoc").text)
        self.assertEqual(self.client.get("/docs/oauth2-redirect").status_code, 200)
        self.assertIn("/api/predict", self.client.get("/openapi.json").json()["paths"])

    def test_worker_caches_only_the_app_shell(self):
        result = self.client.get("/sw.js")
        self.assertEqual(result.status_code, 200)
        for encoding in ("gzip", "identity", "gzip"):
            again = self.client.get("/sw.js", headers={"Accept-Encoding": encoding})
            self.assertEqual(again.content, result.content)
        self.assertIn("/static/bay.js", result.text)
        self.assertNotIn("/api/fleet", result.text)

    def test_fleet_engine_and_legacy(self):
        fleet = self.client.get("/api/fleet").json()
        self.assertEqual(fleet["metrics"]["test_engines"], 1)
        self.assertNotIn("sensors", fleet["engines"][0])
        self.assertEqual(self.client.get("/api/engines/1").json(), self.detail)
        self.assertEqual(self.client.get("/predict").json(), {"engine_id": 1, "predicted_rul": 12})
        self.assertEqual(self.client.get("/api/engines/999").status_code, 404)
        self.assertEqual(self.client.get("/api/engines/abc").status_code, 422)

    def test_history(self):
        route = "/api/engines/1/history"
        self.assertEqual(self.client.get(route).status_code, 503)
        (self.root / "histories").mkdir()
        history = {"cycles": list(range(1, 31)), "readings": self.window,
                   "first_prediction": 29, "predictions": [12]}
        (self.root / "histories/1.json").write_text(json.dumps(history))
        self.assertEqual(self.client.get(route).json(), history)
        self.assertEqual(self.client.get("/api/engines/2/history").status_code, 404)
        self.assertEqual(self.client.get("/api/engines/no/history").status_code, 422)

    def test_prediction_and_validation(self):
        predict = lambda data: self.client.post("/api/predict", json=data)
        result = predict({"sensors": self.window})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["predicted_rul"], 12)
        for rows in (self.window[:-1], self.window + self.window[:1],
                     [[1]] * 30, [["invalid"] * 21] * 30, [["Infinity"] * 21] * 30):
            with self.subTest(rows=len(rows)):
                self.assertEqual(predict({"sensors": rows}).status_code, 422)
        self.assertEqual(predict({}).status_code, 422)

    def test_missing_assets(self):
        (self.root / "baseline.joblib").unlink()
        for path in ("/health", "/api/fleet", "/api/engines/1", "/predict"):
            self.assertEqual(self.client.get(path).status_code, 503)
        self.assertEqual(self.client.post("/api/predict", json={"sensors": self.window}).status_code, 503)
