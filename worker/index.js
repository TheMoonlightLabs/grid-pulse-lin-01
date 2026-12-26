const UK_INTENSITY_URL = "https://api.carbonintensity.org.uk/intensity";
const UK_GENERATION_URL = "https://api.carbonintensity.org.uk/generation";
const OPEN_METEO_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=51.5074&longitude=-0.1278&current=temperature_2m,wind_speed_10m,shortwave_radiation";

const RENEWABLE_FUELS = new Set(["wind", "solar", "hydro", "biomass"]);
const FOSSIL_FUELS = new Set(["gas", "coal", "oil"]);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

function htmlResponse(html, status = 200) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Civic Grid Watch — Live Climate &amp; Grid Cross-Verifier</title>
  <style>
    :root { --bg: #0f172a; --card: #1e293b; --text: #f1f5f9; --muted: #94a3b8; --accent: #38bdf8; --ok: #4ade80; --warn: #fbbf24; }
    body { font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); margin: 0; padding: 2rem; }
    .container { max-width: 860px; margin: 0 auto; }
    h1 { margin-top: 0; color: var(--accent); }
    a { color: var(--accent); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 1rem; margin: 1.5rem 0; }
    .card { background: var(--card); border-radius: 10px; padding: 1.2rem; }
    .label { font-size: 0.85rem; color: var(--muted); }
    .value { font-size: 1.7rem; font-weight: 700; margin-top: 0.3rem; }
    .badge { display: inline-block; padding: 0.25rem 0.6rem; border-radius: 999px; font-size: 0.8rem; font-weight: 600; }
    .ok { background: rgba(74, 222, 128, 0.15); color: var(--ok); }
    .warn { background: rgba(251, 191, 36, 0.15); color: var(--warn); }
    pre { background: #020617; padding: 1rem; border-radius: 8px; overflow-x: auto; font-size: 0.8rem; color: var(--muted); }
  </style>
</head>
<body>
  <div class="container">
    <h1>Civic Grid Watch</h1>
    <p style="color: var(--muted);">Real-time cross-verification of UK National Grid Carbon Intensity, Generation Mix, and Open-Meteo Weather.
      <a href="https://github.com/TheMoonlightLabs/grid-pulse-lin-01" target="_blank">GitHub Repo</a> ·
      <a href="/api/snapshot">/api/snapshot</a> ·
      <a href="/api/worldbank?country=GBR">/api/worldbank</a>
    </p>
    <div id="status-banner">Loading live snapshot...</div>
    <div class="grid" id="metrics"></div>
    <h3>Raw Verified Snapshot</h3>
    <pre id="raw">Fetching...</pre>
  </div>
  <script>
    fetch("/api/snapshot")
      .then((r) => r.json())
      .then((data) => {
        const badgeClass = data.status === "consistent" ? "ok" : "warn";
        document.getElementById("status-banner").innerHTML =
          '<span class="badge ' + badgeClass + '">Status: ' + data.status.toUpperCase() + '</span> ' +
          '<span style="color:var(--muted);font-size:0.85rem;margin-left:0.5rem;">Window: ' + data.window.from + ' → ' + data.window.to + '</span>';
        document.getElementById("metrics").innerHTML =
          '<div class="card"><div class="label">Carbon Intensity</div><div class="value">' + data.carbon_intensity_gco2_kwh + ' <span style="font-size:0.9rem">gCO₂/kWh</span></div></div>' +
          '<div class="card"><div class="label">Renewable Share</div><div class="value">' + data.renewable_share_pct + '%</div></div>' +
          '<div class="card"><div class="label">Fossil Share</div><div class="value">' + data.fossil_share_pct + '%</div></div>' +
          '<div class="card"><div class="label">London Wind (10m)</div><div class="value">' + data.weather_london.wind_speed_10m_kmh + ' <span style="font-size:0.9rem">km/h</span></div></div>';
        document.getElementById("raw").textContent = JSON.stringify(data, null, 2);
      })
      .catch((err) => {
        document.getElementById("status-banner").textContent = "Failed to load: " + err;
      });
  </script>
</body>
</html>`;

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function fetchJson(url) {
  const resp = await fetch(url, {
    headers: { "User-Agent": "civic-grid-watch-worker/0.1.0" },
  });
  if (!resp.ok) {
    throw new Error(`Upstream ${url} returned HTTP ${resp.status}`);
  }
  return resp.json();
}

async function handleSnapshot() {
  const [intensityRaw, generationRaw, weatherRaw] = await Promise.all([
    fetchJson(UK_INTENSITY_URL),
    fetchJson(UK_GENERATION_URL),
    fetchJson(OPEN_METEO_URL),
  ]);

  const intensityEntry = intensityRaw?.data?.[0];
  const mixList = generationRaw?.data?.generationmix;
  const currentWeather = weatherRaw?.current;

  if (!intensityEntry || !Array.isArray(mixList) || !currentWeather) {
    return jsonResponse({ ok: false, error: "Incomplete upstream data" }, 502);
  }

  const mix = Object.create(null);
  for (const item of mixList) {
    if (!item || typeof item.fuel !== "string") continue;
    if (["__proto__", "constructor", "prototype"].includes(item.fuel)) continue;
    const perc = Number(item.perc ?? 0);
    if (!Number.isFinite(perc) || perc < 0 || perc > 100) continue;
    mix[item.fuel] = perc;
  }
  let renewablePct = 0;
  let fossilPct = 0;
  for (const [fuel, perc] of Object.entries(mix)) {
    if (RENEWABLE_FUELS.has(fuel)) renewablePct += perc;
    if (FOSSIL_FUELS.has(fuel)) fossilPct += perc;
  }
  renewablePct = Math.round(renewablePct * 100) / 100;
  fossilPct = Math.round(fossilPct * 100) / 100;

  const actualCi =
    intensityEntry.intensity?.actual ?? intensityEntry.intensity?.forecast ?? null;
  const windKmh = currentWeather.wind_speed_10m ?? null;
  const windShare = Number(mix.wind ?? 0);

  const anomalies = [];
  if (actualCi !== null) {
    if (renewablePct >= 60 && actualCi > 250) {
      anomalies.push(
        `High renewable share (${renewablePct}%) but elevated carbon intensity (${actualCi} gCO2/kWh)`
      );
    }
    if (fossilPct >= 60 && actualCi < 120) {
      anomalies.push(
        `High fossil share (${fossilPct}%) but unexpectedly low carbon intensity (${actualCi} gCO2/kWh)`
      );
    }
  }
  if (windKmh !== null && windKmh < 5 && windShare > 45) {
    anomalies.push(
      `London wind speed low (${windKmh} km/h) despite high national wind share (${windShare}%)`
    );
  }

  const record = {
    ok: true,
    window: { from: intensityEntry.from, to: intensityEntry.to },
    carbon_intensity_gco2_kwh: actualCi,
    carbon_index: intensityEntry.intensity?.index ?? null,
    renewable_share_pct: renewablePct,
    fossil_share_pct: fossilPct,
    generation_mix_pct: mix,
    weather_london: {
      time: currentWeather.time,
      temperature_2m_c: currentWeather.temperature_2m,
      wind_speed_10m_kmh: windKmh,
      shortwave_radiation_wm2: currentWeather.shortwave_radiation,
    },
    anomalies,
    status: anomalies.length === 0 ? "consistent" : "flagged",
  };

  record.provenance_sha256 = await sha256Hex(JSON.stringify(record));
  return jsonResponse(record);
}

async function handleWorldBank(url) {
  const country = (url.searchParams.get("country") || "GBR").toUpperCase();
  if (!/^[A-Z]{3}$/.test(country)) {
    return jsonResponse({ ok: false, error: "Invalid ISO3 country code" }, 400);
  }
  const wbUrl = `https://api.worldbank.org/v2/country/${country}/indicator/EG.FEC.RNEW.ZS?format=json&per_page=10`;
  const payload = await fetchJson(wbUrl);
  const rows = Array.isArray(payload) && Array.isArray(payload[1])
    ? payload[1]
        .filter((r) => r.value !== null && r.value !== undefined)
        .map((r) => ({
          country,
          year: Number(r.date),
          renewable_pct_final_energy: Math.round(Number(r.value) * 100) / 100,
        }))
        .sort((a, b) => b.year - a.year)
    : [];
  return jsonResponse({ ok: true, country, indicator: "EG.FEC.RNEW.ZS", rows });
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== "GET") {
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
    }

    const url = new URL(request.url);
    try {
      if (url.pathname === "/health") {
        return jsonResponse({ ok: true, service: "civic-grid-watch", status: "healthy" });
      }
      if (url.pathname === "/api/snapshot") {
        return await handleSnapshot();
      }
      if (url.pathname === "/api/worldbank") {
        return await handleWorldBank(url);
      }
      if (url.pathname === "/api/info") {
        return jsonResponse({
          ok: true,
          service: "civic-grid-watch",
          endpoints: ["/health", "/api/snapshot", "/api/worldbank?country=GBR"],
          repo: "https://github.com/TheMoonlightLabs/grid-pulse-lin-01",
        });
      }
      return htmlResponse(DASHBOARD_HTML);
    } catch (err) {
      return jsonResponse({ ok: false, error: err?.message || "Upstream error" }, 502);
    }
  },
};
