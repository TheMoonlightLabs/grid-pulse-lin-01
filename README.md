# civic-grid-watch

Reproducible public climate & grid-energy cross-verification tool, dataset, and live Cloudflare Worker API.

## Data Sources
- **UK National Grid ESO Carbon Intensity API** (`/intensity`, `/generation`)
- **Open-Meteo** (`/v1/forecast` for London wind speed, temperature, shortwave radiation)
- **World Bank Open Data** (`EG.FEC.RNEW.ZS` renewable energy % of final energy consumption)

## Quickstart
```bash
python3 -m unittest discover -s tests
PYTHONPATH=src python3 -m civic_grid_watch.cli --out data/snapshot.json
```
