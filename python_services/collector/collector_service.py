"""
BillSight Python 60-second Collector & Command Executor
-----------------------------------------------------
Where it runs:
  - Local LAN (e.g., Raspberry Pi or home mini-PC) for local-protocol plugs (Tasmota/Matter/TP-Link Kasa/Tapo local), OR
  - Small always-on cloud worker (Fly.io / Render / Railway) if using a cloud-only plug API.

Authenticates to Supabase using SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (server-only).
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
import os
import time
from typing import Optional
import urllib.request

from plug_adapter import PlugTelemetry, SimulatorPlugAdapter, SmartPlugAdapter


class EnergyCounterTracker:
    """Detects energy counter resets and duplicate timestamps."""

    def __init__(self) -> None:
        self._last_energy: dict[str, float] = {}
        self._last_ts: dict[str, str] = {}

    def process(self, reading: PlugTelemetry) -> tuple[bool, bool]:
        """Returns (is_duplicate, is_counter_reset)."""
        iso_ts = reading.recorded_at.isoformat()
        if self._last_ts.get(reading.plug_id) == iso_ts:
            return True, False
        self._last_ts[reading.plug_id] = iso_ts

        is_reset = False
        if reading.energy_kwh is not None:
            prev = self._last_energy.get(reading.plug_id)
            if prev is not None and reading.energy_kwh < prev:
                is_reset = True
            self._last_energy[reading.plug_id] = reading.energy_kwh
        return False, is_reset


def run_once(
    adapter: SmartPlugAdapter,
    tracker: EnergyCounterTracker,
    plug_ids: list[str],
    supabase_url: Optional[str] = None,
    service_key: Optional[str] = None,
) -> list[dict]:
    records: list[dict] = []
    for plug_id in plug_ids:
        telemetry = adapter.read_telemetry(plug_id)
        is_dup, is_reset = tracker.process(telemetry)
        if is_dup:
            continue
        row = {
            "plug_id": telemetry.plug_id,
            "recorded_at": telemetry.recorded_at.isoformat(),
            "ist_date": telemetry.ist_date,
            "watts": telemetry.watts,
            "current_amps": telemetry.current_amps,
            "energy_kwh": telemetry.energy_kwh,
            "is_counter_reset": is_reset,
            "source": telemetry.source,
        }
        records.append(row)

    if supabase_url and service_key and records:
        req = urllib.request.Request(
            f"{supabase_url.rstrip('/')}/rest/v1/plug_readings",
            data=json.dumps(records).encode("utf-8"),
            method="POST",
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}",
                "Content-Type": "application/json",
                "Prefer": "resolution=ignore-duplicates",
            },
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            if resp.status >= 400:
                raise RuntimeError(f"Supabase insert failed with status {resp.status}")

    return records


def process_pending_command(
    adapter: SmartPlugAdapter,
    plug_id: str,
    target_state: str,
    expires_at_iso: str,
) -> str:
    """Processes pending -> sent -> confirmed/failed/expired safely."""
    now = datetime.now(timezone.utc)
    expires_at = datetime.fromisoformat(expires_at_iso.replace("Z", "+00:00"))
    if now >= expires_at:
        return "expired"

    if not adapter.health_check(plug_id):
        return "failed"

    confirmed = adapter.set_power(plug_id, target_state == "on")
    return "confirmed" if confirmed else "failed"


if __name__ == "__main__":
    adapter = SimulatorPlugAdapter()
    tracker = EnergyCounterTracker()
    supabase_url = os.getenv("SUPABASE_URL")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    demo_plugs = os.getenv("BILLSIGHT_PLUG_IDS", "demo_ac,demo_fridge").split(",")

    print("BillSight collector started (60s interval, Asia/Kolkata).")
    while True:
        rows = run_once(adapter, tracker, demo_plugs, supabase_url, service_key)
        print(f"[{datetime.now(timezone.utc).isoformat()}] Collected {len(rows)} readings")
        time.sleep(60)
