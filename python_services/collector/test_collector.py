import unittest
from datetime import datetime, timedelta, timezone

from plug_adapter import PlugTelemetry, SimulatorPlugAdapter
from collector_service import EnergyCounterTracker, process_pending_command


class CollectorTests(unittest.TestCase):
    def test_counter_reset_and_duplicate_detection(self) -> None:
        tracker = EnergyCounterTracker()
        t0 = datetime(2026, 11, 24, 10, 0, tzinfo=timezone.utc)
        r1 = PlugTelemetry("p1", t0, "2026-11-24", 120.0, 0.52, 10.5, True, "demo_simulator")
        r_dup = PlugTelemetry("p1", t0, "2026-11-24", 120.0, 0.52, 10.5, True, "demo_simulator")
        r_reset = PlugTelemetry("p1", t0 + timedelta(minutes=1), "2026-11-24", 110.0, 0.48, 0.2, True, "demo_simulator")

        self.assertEqual(tracker.process(r1), (False, False))
        self.assertEqual(tracker.process(r_dup), (True, False))
        self.assertEqual(tracker.process(r_reset), (False, True))

    def test_command_expiration_and_confirmation(self) -> None:
        adapter = SimulatorPlugAdapter()
        past_iso = (datetime.now(timezone.utc) - timedelta(seconds=10)).isoformat()
        future_iso = (datetime.now(timezone.utc) + timedelta(seconds=30)).isoformat()

        self.assertEqual(process_pending_command(adapter, "p1", "off", past_iso), "expired")
        self.assertEqual(process_pending_command(adapter, "p1", "off", future_iso), "confirmed")
        self.assertFalse(adapter.read_telemetry("p1").is_on)


if __name__ == "__main__":
    unittest.main()
