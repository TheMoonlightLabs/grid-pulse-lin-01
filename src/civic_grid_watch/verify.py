"""Cross-verification engine for grid carbon intensity, generation mix, and weather."""

from __future__ import annotations

import hashlib
import json
from typing import Any, Dict, List

RENEWABLE_FUELS = {"wind", "solar", "hydro", "biomass"}
FOSSIL_FUELS = {"gas", "coal", "oil"}


def compute_renewable_share(mix_pct: Dict[str, float]) -> float:
    return round(sum(float(mix_pct.get(f, 0.0)) for f in RENEWABLE_FUELS), 2)


def compute_fossil_share(mix_pct: Dict[str, float]) -> float:
    return round(sum(float(mix_pct.get(f, 0.0)) for f in FOSSIL_FUELS), 2)


def cross_verify_snapshot(
    intensity: Dict[str, Any],
    generation: Dict[str, Any],
    weather: Dict[str, Any],
) -> Dict[str, Any]:
    mix = generation.get("mix_pct") or {}
    renewable_pct = compute_renewable_share(mix)
    fossil_pct = compute_fossil_share(mix)
    actual_ci = intensity.get("actual_gco2_kwh")
    if actual_ci is None:
        actual_ci = intensity.get("forecast_gco2_kwh")

    anomalies: List[str] = []
    if actual_ci is not None:
        if renewable_pct >= 60.0 and actual_ci > 250:
            anomalies.append(
                f"High renewable share ({renewable_pct}%) but elevated carbon intensity ({actual_ci} gCO2/kWh)"
            )
        if fossil_pct >= 60.0 and actual_ci < 120:
            anomalies.append(
                f"High fossil share ({fossil_pct}%) but unexpectedly low carbon intensity ({actual_ci} gCO2/kWh)"
            )

    wind_kmh = weather.get("wind_speed_10m_kmh")
    wind_share = float(mix.get("wind", 0.0))
    if wind_kmh is not None and wind_kmh < 5.0 and wind_share > 45.0:
        anomalies.append(
            f"London wind speed low ({wind_kmh} km/h) despite high national wind share ({wind_share}%)"
        )

    verified_record = {
        "window": {"from": intensity.get("from"), "to": intensity.get("to")},
        "carbon_intensity_gco2_kwh": actual_ci,
        "carbon_index": intensity.get("index"),
        "renewable_share_pct": renewable_pct,
        "fossil_share_pct": fossil_pct,
        "generation_mix_pct": mix,
        "weather_london": weather,
        "anomalies": anomalies,
        "status": "consistent" if not anomalies else "flagged",
    }

    canonical = json.dumps(verified_record, sort_keys=True, separators=(",", ":")).encode("utf-8")
    verified_record["provenance_sha256"] = hashlib.sha256(canonical).hexdigest()
    return verified_record
