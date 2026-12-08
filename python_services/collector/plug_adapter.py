"""
BillSight Smart Plug Adapter Interface & Simulator
------------------------------------------------
Follows the strict rule: do NOT invent undocumented hardware APIs.
Implement a concrete HardwarePlugAdapter only after the exact smart plug
model and vendor API documentation are provided.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timezone
import random
from typing import Optional
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


@dataclass
class PlugTelemetry:
    plug_id: str
    recorded_at: datetime
    ist_date: str
    watts: Optional[float]
    current_amps: Optional[float]
    energy_kwh: Optional[float]
    is_on: bool
    source: str


class SmartPlugAdapter(ABC):
    """Abstract adapter interface implemented by both Simulator and real hardware plugs."""

    @abstractmethod
    def read_telemetry(self, plug_id: str) -> PlugTelemetry:
        """Read current (A), power (W), and cumulative energy (kWh). Return None for missing metrics."""

    @abstractmethod
    def set_power(self, plug_id: str, turn_on: bool) -> bool:
        """Send switch command and return True ONLY after the plug confirms the new state."""

    @abstractmethod
    def health_check(self, plug_id: str) -> bool:
        """Return True if the smart plug is reachable."""


class SimulatorPlugAdapter(SmartPlugAdapter):
    """Deterministic/jittered Demo Simulator adapter for testing without physical hardware."""

    def __init__(self, initial_watts: float = 140.0) -> None:
        self._state: dict[str, dict] = {}
        self._default_watts = initial_watts

    def _ensure(self, plug_id: str) -> dict:
        if plug_id not in self._state:
            self._state[plug_id] = {
                "is_on": True,
                "energy_kwh": 12.0,
                "base_watts": self._default_watts,
            }
        return self._state[plug_id]

    def read_telemetry(self, plug_id: str) -> PlugTelemetry:
        entry = self._ensure(plug_id)
        now_utc = datetime.now(timezone.utc)
        now_ist = now_utc.astimezone(IST)
        if entry["is_on"]:
            watts = round(entry["base_watts"] * random.uniform(0.93, 1.07), 2)
            amps = round(watts / 230.0, 3)
            entry["energy_kwh"] = round(entry["energy_kwh"] + (watts / 1000.0) / 60.0, 4)
        else:
            watts = 0.0
            amps = 0.0

        return PlugTelemetry(
            plug_id=plug_id,
            recorded_at=now_utc,
            ist_date=now_ist.strftime("%Y-%m-%d"),
            watts=watts,
            current_amps=amps,
            energy_kwh=entry["energy_kwh"],
            is_on=entry["is_on"],
            source="demo_simulator",
        )

    def set_power(self, plug_id: str, turn_on: bool) -> bool:
        entry = self._ensure(plug_id)
        entry["is_on"] = bool(turn_on)
        return True

    def health_check(self, plug_id: str) -> bool:
        return True
