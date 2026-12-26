"""CLI for civic-grid-watch."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .sources import (
    OPEN_METEO_UK_URL,
    UK_GENERATION_URL,
    UK_INTENSITY_URL,
    fetch_json,
    parse_open_meteo_current,
    parse_uk_generation,
    parse_uk_intensity,
)
from .verify import cross_verify_snapshot


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch and cross-verify UK grid & weather data.")
    parser.add_argument("--out", type=Path, default=None, help="Optional output JSON path")
    args = parser.parse_args()

    intensity = parse_uk_intensity(fetch_json(UK_INTENSITY_URL))
    generation = parse_uk_generation(fetch_json(UK_GENERATION_URL))
    weather = parse_open_meteo_current(fetch_json(OPEN_METEO_UK_URL))
    result = cross_verify_snapshot(intensity, generation, weather)

    rendered = json.dumps(result, indent=2)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
