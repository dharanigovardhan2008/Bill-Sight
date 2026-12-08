import unittest
from api import handle_forecaster_request


class ForecasterApiTests(unittest.TestCase):
    def test_health_endpoint(self) -> None:
        status, data = handle_forecaster_request("GET", "/health")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["service"], "forecaster")

    def test_forecast_handles_short_history(self) -> None:
        status, data = handle_forecaster_request(
            "POST",
            "/forecast",
            {
                "dailyUsage": [
                    {"date": "2026-12-01", "kwh": 12.0},
                    {"date": "2026-12-02", "kwh": 14.0},
                ],
                "weather": [
                    {"date": "2026-12-01", "tempMaxC": 30, "tempMeanC": 26, "humidityPct": 55},
                    {"date": "2026-12-02", "tempMaxC": 31, "tempMeanC": 27, "humidityPct": 58},
                ],
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(data["method"], "baseline_daily_avg")
        self.assertAlmostEqual(data["daily_forecast_kwh"], 13.0, places=2)


if __name__ == "__main__":
    unittest.main()
