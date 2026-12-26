"""Unit tests for civic_grid_watch."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from civic_grid_watch.sources import (
    parse_open_meteo_current,
    parse_uk_generation,
    parse_uk_intensity,
    parse_worldbank_renewable,
)
from civic_grid_watch.verify import cross_verify_snapshot


class TestCivicGridWatch(unittest.TestCase):
    def test_consistent_snapshot(self):
        intensity = parse_uk_intensity(
            {
                "data": [
                    {
                        "from": "2026-12-26T15:30Z",
                        "to": "2026-12-26T16:00Z",
                        "intensity": {"forecast": 41, "actual": 46, "index": "low"},
                    }
                ]
            }
        )
        generation = parse_uk_generation(
            {
                "data": {
                    "from": "2026-12-26T15:30Z",
                    "to": "2026-12-26T16:00Z",
                    "generationmix": [
                        {"fuel": "wind", "perc": 55.0},
                        {"fuel": "solar", "perc": 5.0},
                        {"fuel": "gas", "perc": 15.0},
                        {"fuel": "nuclear", "perc": 25.0},
                    ],
                }
            }
        )
        weather = parse_open_meteo_current(
            {
                "current": {
                    "time": "2026-12-26T16:00",
                    "temperature_2m": 10.4,
                    "wind_speed_10m": 24.8,
                    "shortwave_radiation": 0.0,
                }
            }
        )
        result = cross_verify_snapshot(intensity, generation, weather)
        self.assertEqual(result["status"], "consistent")
        self.assertEqual(result["renewable_share_pct"], 60.0)
        self.assertEqual(result["fossil_share_pct"], 15.0)
        self.assertEqual(len(result["provenance_sha256"]), 64)

    def test_anomaly_flagged(self):
        intensity = {
            "from": "2026-12-26T15:30Z",
            "to": "2026-12-26T16:00Z",
            "forecast_gco2_kwh": 300,
            "actual_gco2_kwh": 310,
            "index": "high",
        }
        generation = {
            "from": "2026-12-26T15:30Z",
            "to": "2026-12-26T16:00Z",
            "mix_pct": {"wind": 65.0, "gas": 35.0},
        }
        weather = {"wind_speed_10m_kmh": 20.0}
        result = cross_verify_snapshot(intensity, generation, weather)
        self.assertEqual(result["status"], "flagged")
        self.assertEqual(len(result["anomalies"]), 1)

    def test_worldbank_parser(self):
        payload = [
            {"page": 1},
            [
                {"countryiso3code": "GBR", "date": "2022", "value": None},
                {"countryiso3code": "GBR", "date": "2021", "value": 12.2},
            ],
        ]
        rows = parse_worldbank_renewable(payload)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["year"], 2021)
        self.assertEqual(rows[0]["renewable_pct_final_energy"], 12.2)

    def test_zero_actual_ci_not_overwritten(self):
        intensity = {"from": "t0", "to": "t1", "forecast_gco2_kwh": 120, "actual_gco2_kwh": 0, "index": "very low"}
        generation = {"from": "t0", "to": "t1", "mix_pct": {"wind": 80.0, "nuclear": 20.0}}
        weather = {"wind_speed_10m_kmh": 30.0}
        result = cross_verify_snapshot(intensity, generation, weather)
        self.assertEqual(result["carbon_intensity_gco2_kwh"], 0)
        self.assertEqual(result["status"], "consistent")


if __name__ == "__main__":
    unittest.main()
