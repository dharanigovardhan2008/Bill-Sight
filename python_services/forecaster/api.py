"""
HTTP entrypoint for the internal BillSight Forecaster service on Vercel Python runtime.
Handles:
  - GET  /health
  - POST /forecast
"""
from __future__ import annotations

from http.server import BaseHTTPRequestHandler
import json
import os
import sys
from typing import Any
from urllib.parse import urlparse

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)


def _baseline_forecast_fallback(daily_rows: list[dict[str, Any]]) -> dict[str, Any]:
    if len(daily_rows) == 0:
        avg_kwh = 0.0
    else:
        avg_kwh = sum(float(r.get("y", 0.0)) for r in daily_rows) / len(daily_rows)
    return {
        "method": "baseline_daily_avg",
        "limited_history_notice": (
            f"Only {len(daily_rows)} days of data available (14+ needed for Prophet/XGBoost)."
            if len(daily_rows) < 14
            else "Using baseline fallback (ML dependencies unavailable in this runtime)."
        ),
        "daily_forecast_kwh": round(avg_kwh, 2),
        "comparisons": [{"model": "Simple Daily Average", "mae_kwh": None, "mape_pct": None}],
        "shap_factors": [],
    }


def _authorize(headers: Any) -> bool:
    expected = os.getenv("COLLECTOR_SERVICE_TOKEN")
    if not expected:
        return True
    auth = headers.get("Authorization", "") if headers else ""
    return auth == f"Bearer {expected}"


def handle_forecaster_request(
    method: str, path: str, body: dict[str, Any] | None = None
) -> tuple[int, dict[str, Any]]:
    clean_path = urlparse(path).path.rstrip("/") or "/"
    payload = body or {}

    if method == "GET" and clean_path in ("/", "/health"):
        return 200, {"ok": True, "service": "forecaster"}

    if method == "POST" and clean_path == "/forecast":
        daily_rows = payload.get("dailyUsage") or []
        weather_rows = payload.get("weather") or []

        try:
            import pandas as pd
            from forecast_pipeline import fetch_open_meteo_daily, run_forecast_pipeline

            daily_df = pd.DataFrame(
                [
                    {"ds": pd.to_datetime(row["date"]), "y": float(row.get("kwh", 0.0))}
                    for row in daily_rows
                    if "date" in row
                ]
            )
            if len(daily_df) > 0:
                daily_df = daily_df.groupby("ds", as_index=False)["y"].sum()
            else:
                daily_df = pd.DataFrame(columns=["ds", "y"])

            if weather_rows:
                weather_df = pd.DataFrame(
                    [
                        {
                            "ds": pd.to_datetime(w["date"]),
                            "temp_max": float(w.get("tempMaxC", 31.0)),
                            "temp_mean": float(w.get("tempMeanC", 27.5)),
                            "humidity": float(w.get("humidityPct", 58.0)),
                        }
                        for w in weather_rows
                        if "date" in w
                    ]
                )
            else:
                lat = float(payload.get("latitude", 12.9716))
                lon = float(payload.get("longitude", 77.5946))
                weather_df = fetch_open_meteo_daily(lat, lon)

            result = run_forecast_pipeline(daily_df, weather_df)
            return 200, result
        except ImportError:
            normalized = [
                {"ds": row.get("date"), "y": float(row.get("kwh", 0.0))}
                for row in daily_rows
                if isinstance(row, dict)
            ]
            return 200, _baseline_forecast_fallback(normalized)

    return 404, {"error": f"Unknown forecaster route: {method} {clean_path}"}


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status_code: int, data: dict[str, Any]) -> None:
        raw = json.dumps(data).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        if not _authorize(self.headers):
            self._send_json(401, {"error": "Unauthorized"})
            return
        status, payload = handle_forecaster_request("GET", self.path)
        self._send_json(status, payload)

    def do_POST(self) -> None:
        if not _authorize(self.headers):
            self._send_json(401, {"error": "Unauthorized"})
            return
        try:
            body = self._read_json_body()
        except Exception:
            self._send_json(400, {"error": "Invalid JSON body"})
            return
        status, payload = handle_forecaster_request("POST", self.path, body)
        self._send_json(status, payload)

    def log_message(self, format: str, *args: Any) -> None:
        return
