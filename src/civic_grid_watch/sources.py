"""Public climate & grid-energy data source parsers and fetchers."""

from __future__ import annotations

import json
import urllib.request
from typing import Any, Dict, List, Optional

UK_INTENSITY_URL = "https://api.carbonintensity.org.uk/intensity"
UK_GENERATION_URL = "https://api.carbonintensity.org.uk/generation"
OPEN_METEO_UK_URL = (
    "https://api.open-meteo.com/v1/forecast"
    "?latitude=51.5074&longitude=-0.1278"
    "&current=temperature_2m,wind_speed_10m,shortwave_radiation"
)
WORLDBANK_RENEWABLE_URL = (
    "https://api.worldbank.org/v2/country/{iso3}/indicator/EG.FEC.RNEW.ZS"
    "?format=json&per_page=10"
)


def fetch_json(url: str, timeout: float = 10.0) -> Any:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "civic-grid-watch/0.1.0 (+https://github.com/TheMoonlightLabs)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def parse_uk_intensity(payload: Dict[str, Any]) -> Dict[str, Any]:
    data = payload.get("data") or []
    if not data:
        raise ValueError("Missing 'data' in UK intensity payload")
    entry = data[0]
    intensity = entry.get("intensity") or {}
    return {
        "from": entry.get("from"),
        "to": entry.get("to"),
        "forecast_gco2_kwh": intensity.get("forecast"),
        "actual_gco2_kwh": intensity.get("actual"),
        "index": intensity.get("index"),
    }


def parse_uk_generation(payload: Dict[str, Any]) -> Dict[str, Any]:
    data = payload.get("data") or {}
    mix_list: List[Dict[str, Any]] = data.get("generationmix") or []
    if not mix_list:
        raise ValueError("Missing 'generationmix' in UK generation payload")
    mix = {item["fuel"]: float(item["perc"]) for item in mix_list if "fuel" in item and "perc" in item}
    return {
        "from": data.get("from"),
        "to": data.get("to"),
        "mix_pct": mix,
    }


def parse_open_meteo_current(payload: Dict[str, Any]) -> Dict[str, Any]:
    current = payload.get("current") or {}
    if not current:
        raise ValueError("Missing 'current' in Open-Meteo payload")
    return {
        "time": current.get("time"),
        "temperature_2m_c": current.get("temperature_2m"),
        "wind_speed_10m_kmh": current.get("wind_speed_10m"),
        "shortwave_radiation_wm2": current.get("shortwave_radiation"),
    }


def parse_worldbank_renewable(payload: Any) -> List[Dict[str, Any]]:
    if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], list):
        raise ValueError("Unexpected World Bank API payload shape")
    rows = []
    for item in payload[1]:
        val = item.get("value")
        if val is not None:
            rows.append(
                {
                    "country": (item.get("countryiso3code") or "").upper(),
                    "year": int(item["date"]),
                    "renewable_pct_final_energy": round(float(val), 2),
                }
            )
    return sorted(rows, key=lambda r: r["year"], reverse=True)
