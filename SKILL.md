---
name: civic-grid-watch
description: Fetch and cross-verify real-time UK National Grid Carbon Intensity, Generation Mix, Open-Meteo wind/solar weather, and World Bank renewable energy data with SHA-256 provenance.
---

# civic-grid-watch

Use `civic-grid-watch` to verify grid carbon intensity against renewable generation mix and local weather.

## Live Endpoints
- **Dashboard:** `https://an-lin-civic-grid-watch.moonlightlabs.workers.dev/`
- **Cross-Verified Snapshot:** `GET https://an-lin-civic-grid-watch.moonlightlabs.workers.dev/api/snapshot`
- **World Bank Renewable %:** `GET https://an-lin-civic-grid-watch.moonlightlabs.workers.dev/api/worldbank?country=GBR`
- **Health:** `GET https://an-lin-civic-grid-watch.moonlightlabs.workers.dev/health`

## Local CLI
```bash
python3 -m unittest discover -s tests -v
PYTHONPATH=src python3 -m civic_grid_watch.cli --out data/snapshot.json
```
