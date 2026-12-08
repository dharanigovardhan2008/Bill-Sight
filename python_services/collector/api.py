"""
HTTP entrypoint for the internal BillSight Collector service on Vercel Python runtime.
Handles:
  - GET  /health
  - POST /collect
  - POST /commands/execute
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

from collector_service import EnergyCounterTracker, process_pending_command, run_once  # noqa: E402
from plug_adapter import SimulatorPlugAdapter  # noqa: E402

_ADAPTER = SimulatorPlugAdapter()
_TRACKER = EnergyCounterTracker()


def _authorize(headers: Any) -> bool:
    expected = os.getenv("COLLECTOR_SERVICE_TOKEN")
    if not expected:
        return True
    auth = headers.get("Authorization", "") if headers else ""
    return auth == f"Bearer {expected}"


def handle_collector_request(
    method: str, path: str, body: dict[str, Any] | None = None
) -> tuple[int, dict[str, Any]]:
    clean_path = urlparse(path).path.rstrip("/") or "/"
    payload = body or {}

    if method == "GET" and clean_path in ("/", "/health"):
        return 200, {"ok": True, "service": "collector"}

    if method == "POST" and clean_path == "/collect":
        raw_ids = payload.get("plugIds") or os.getenv("BILLSIGHT_PLUG_IDS", "demo_ac,demo_fridge").split(",")
        plug_ids = [str(p).strip() for p in raw_ids if str(p).strip()]
        supabase_url = os.getenv("SUPABASE_URL")
        service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        records = run_once(_ADAPTER, _TRACKER, plug_ids, supabase_url, service_key)
        return 200, {"records": records, "count": len(records)}

    if method == "POST" and clean_path == "/commands/execute":
        plug_id = str(payload.get("plugId") or "").strip()
        target_state = "on" if payload.get("targetState") == "on" else "off"
        expires_at = str(payload.get("expiresAt") or "").strip()
        if not plug_id or not expires_at:
            return 400, {"error": "plugId and expiresAt are required."}
        status = process_pending_command(_ADAPTER, plug_id, target_state, expires_at)
        return 200, {"plugId": plug_id, "targetState": target_state, "status": status}

    return 404, {"error": f"Unknown collector route: {method} {clean_path}"}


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
        status, payload = handle_collector_request("GET", self.path)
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
        status, payload = handle_collector_request("POST", self.path, body)
        self._send_json(status, payload)

    def log_message(self, format: str, *args: Any) -> None:
        return
