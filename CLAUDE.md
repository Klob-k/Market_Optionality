# Market Proximity Dashboard

A single-page Vite + React + Tailwind dashboard that freight pricing analysts use to explore **lane optionality**: given a lane (origin → destination), how many Major freight markets (KMAs) are within reach at each end, and which ones overlap. Everything runs client-side after an initial CSV parse; no backend.

## Domain vocabulary
- **KMA** (Key Market Area) — freight industry market identifier, e.g. `IL_CHI` = Chicago. There are 135 US KMAs total; **69** of them contain at least one Major-classified ZIP and are the ones this app cares about.
- **Market Type** — ZIP-level classification: `Major`, `Mid-Major`, `Non-Major`, `Cross Border`. Only `Major` matters for this tool. A single KMA can contain a mix at the ZIP level; centroids use only the Major-tagged ZIPs.
- **Lane optionality** — for a given origin → destination lane, how many alternative Major markets are within reach of each endpoint. High optionality = the carrier has lots of options if the primary deal falls through.
- **HOS** (Hours of Service) — FMCSA rules, 11 hr max driving per shift in a 14 hr window. `11 hr @ 55-65 mph ≈ 600-700 road miles/day` is the analyst's mental model.

## Architecture

```
public/
  DIM_DAS_GEO_LOCATIONS_MARKET_TYPES.csv   ~92 MB, ~835k rows, ZIP-level
  us-states.geojson                         ~87 KB, base map
src/
  App.jsx                    top-level state, data loading, memoized per-side computation
  main.jsx                   entry
  index.css                  tailwind directives + Inter font
  components/
    Header.jsx               sticky header, three stat blocks (origin/destination/overlap)
    SearchBar.jsx             two-field lane input with one Search button
    RadiusControl.jsx        mode toggle (Distance / Drive Time) + slider
    MapPanel.jsx             inline SVG map, state outlines, pins, radius polygons, connection lines
    ResultsTable.jsx         two side-by-side tables, mode-aware columns
  lib/
    geo.js                   haversine, destination point, equirectangular projection
    states.js                full state name → 2-letter code map
    marketData.js            streaming CSV parser, resolveLocation()
    routing.js               ORS matrix client, haversine pre-filter, formatDuration()
docs/
  TRANSIT_TIME_NOTES.md      deferred-feature thinking + implementation findings
```

**Data preprocessing (once, at app startup):** `loadMarketData()` streams the CSV with PapaParse, filters `COUNTRY === 'USA'`, and builds three lookups:
1. `majorKmas[]` — 69 rows. Each has `{ code, city, state, lat, lon, routeLat, routeLon, zipCount }`. `lat/lon` is the mean of Major-tagged ZIPs in that KMA (used for display and haversine). `routeLat/routeLon` is the representative city's mean ZIP centroid (used for ORS queries — see gotcha below).
2. `zipMap` — 5-digit zero-padded ZIP → `[lat, lon]`. First occurrence wins.
3. `cityMap` — `${CITY_CAPS}|${STATE}` → `[lat, lon]` (mean across that city's ZIPs).

**Sanity check:** `majorKmas.length` must equal 69; the app logs a warning if not. Chicago, IL at 500mi should return all of: Milwaukee, Indianapolis, Detroit, St. Louis. Denver, CO at 11h drive time should return: Salt Lake City, Omaha, Kansas City, Oklahoma City, Tulsa.

## Critical decisions and their reasoning

### Client-side CSV parse
The CSV is ~92 MB / 835k rows, but only ~41k are USA. Parsing takes a few seconds on first load. We use PapaParse streaming with `chunk` callbacks so the UI shows a live progress counter. Module-level caching means re-renders don't re-parse.

### 75 mi "local KMA" exclusion
The closest Major KMA within 75 mi of an endpoint is considered the endpoint's own market and excluded from results. Otherwise a search like "Aurora, IL" would return "Chicago" as its top result, which isn't useful — the analyst already knows their own market.

### Two-endpoint lane search, shared radius
We compute two independent `{ localKma, nearby }` sets via `computeSide()` (haversine mode) or `useDriveTime` (drive time mode). Overlap (markets reachable from both ends) is the real optionality signal and gets visually highlighted in amber.

### Color convention
- **Sky** (`#38bdf8`) = origin everywhere (pin, radius ring, connection lines, table header)
- **Emerald** (`#34d399`) = destination
- **Amber** (`#fbbf24`) = overlap / local KMA excluded marker

### Mode toggle: Distance vs Drive Time
- **Distance mode** — fast, synchronous `useMemo`, uses haversine with earth radius 3958.8 mi. Default 500 mi.
- **Drive Time mode** — async `useDriveTime` hook, calls OpenRouteService matrix API. Default 11 hr (HOS max for solo driver). Debounced 400ms, cancellable via `AbortController`.

Straight-line mode doubles as a fallback when the ORS API is down or rate-limited, and as a fast sanity check when you want an alternate lens.

### Haversine pre-filter before ORS
We pre-filter candidates by `haversine <= maxHours * 75 mph` (75 is a conservative max US truck speed) before the ORS matrix call. Road distance is always ≥ straight-line, so any KMA further than that is definitively unreachable. This typically cuts ~69 candidates to ~30 and halves the API payload. Safe, free optimization.

### ORS profile: `driving-car`, NOT `driving-hgv` (non-obvious)
The `driving-hgv` profile returned ~42 mph average on US interstates — roughly half of real-world US truck speeds. Denver → Omaha came back at 11.66h for 514 road miles when reality is ~8h. The HGV profile appears calibrated for European trucks with strict speed limiters. **`driving-car` averages ~65 mph on interstates, which matches actual US truck drive time.** Interstate speed limits in the US are typically the same for both cars and trucks.

The cost: `driving-car` doesn't model bridge weight limits or truck-restricted roads. For Major KMA to Major KMA routing across the interstate system this is irrelevant. If we ever need intra-urban truck routing or mountain/wilderness access, revisit.

### `routeLat`/`routeLon` for ORS queries (non-obvious)
ORS snaps query coordinates to the nearest road within ~350m. KMA centroids are the mean of many Major ZIPs spread across a whole market and can land in foothills, residential cul-de-sacs, or industrial sprawl where no road is within the snap radius. Salt Lake City's KMA centroid at `40.66, -111.75` (Draper foothills) returned NULL from ORS.

**Fix:** each `majorKmas` entry carries a separate `routeLat/routeLon` pulled from the representative city's `cityMap` entry. The routing module uses these for the ORS matrix request. City centroids are tighter clusters and reliably snap to urban road networks. All 69 KMAs now route successfully from any tested origin.

Keep `lat/lon` (full KMA centroid) for map display and haversine — those don't need to snap to a road.

### No mapping libraries
Inline SVG + a bundled GeoJSON of US states. Projected through our own `projectEquirectangular` with continental US bounds (`lat 24-50, lon -125 to -66`). Alaska, Hawaii, and Puerto Rico are filtered out of the state outlines since they fall outside the projection bounds. Keeps the bundle small and dependencies minimal.

## Running the app

```bash
npm install
# Set VITE_ORS_API_KEY in .env.local (free signup at openrouteservice.org)
npm run dev
npm run build       # production build to dist/
npm run preview     # serve the production build locally
```

`.env.local` is git-ignored. The ORS key is only required for Drive Time mode; Distance mode works without it. Vite exposes `VITE_*` env vars at build time. If you change `.env.local`, Vite auto-restarts the dev server.

First load streams the CSV (~5 sec on a reasonable machine) and shows a progress counter.

## External dependencies

| Dep | Purpose | Notes |
|---|---|---|
| `react` / `react-dom` | UI | 18.3 |
| `vite` + `@vitejs/plugin-react` | build / dev server | 5.x |
| `tailwindcss` | styling | 3.4, no plugins |
| `papaparse` | streaming CSV parse | chunk mode for the 92MB file |
| `lucide-react` | icons | tree-shaken |
| **OpenRouteService** (external API) | car matrix routing | free tier, 2000 req/day, 40 req/min; `driving-car` profile (NOT `driving-hgv`, see decision above); key in `VITE_ORS_API_KEY` |

No charting libraries, no mapping libraries, no topojson, no d3.

## Future work

See `docs/TRANSIT_TIME_NOTES.md` for detailed thinking. At a glance: real isochrone polygons (second ORS call), team-driver toggle (~22 hr/day), ORS response caching if we ever hit the free-tier limit, `localStorage` persistence of last search, and a lane rate/cost overlay if we ever get a rate feed.

## Debugging

**No automated tests exist.** Sanity checks are manual — use the Chicago and Denver recipes in the Architecture section.

**When drive time results look wrong** (missing markets, weird durations), don't guess — query ORS directly from Node using the real CSV. The pattern:

1. Read `.env.local` and grep the ORS key
2. Parse the CSV with PapaParse (re-running the `marketData.js` logic in Node works fine because it's pure JS)
3. Build `majorKmas` with both `lat/lon` and `routeLat/routeLon`
4. POST to `https://api.openrouteservice.org/v2/matrix/driving-car` with `sources: [0]`, the origin as `locations[0]`, and candidate city centroids as `locations[1..n]`
5. Inspect the raw `durations[0]` / `distances[0]` arrays, paying attention to **`null` entries** (snap failures) and **avg mph** (`distance / (duration/3600)`) which should be 55-70 on interstates

This is how the `driving-hgv` calibration issue and the SLC snap failure were diagnosed. See `docs/TRANSIT_TIME_NOTES.md` for the findings.

## Conventions

- JavaScript, not TypeScript.
- No comments explaining *what* code does; only non-obvious *why* or hidden gotchas (see `src/lib/routing.js` for an example of comment-worthy surprise).
- No em dashes in UI copy (em dashes are fine in this file and in `docs/`).
- Distances always in miles (earth radius 3958.8). Durations formatted as `XhYm`.
- Components receive primitives or stable references in props; expensive derivations go in `useMemo` keyed on `[origin, radius, data.majorKmas]` or similar.

## Gotchas (things that bit us)

1. **CSV has a BOM** on the first header byte. `marketData.js` strips it on first chunk so `header: true` doesn't produce a `\uFEFFCITY` key.
2. **ZIP codes must be treated as 5-digit zero-padded strings**, never integers. The CSV has leading zeros for New England ZIPs.
3. **COUNTRY is a mix of `USA` and `CAN`**. Filter to USA only; Canadian rows dominate the row count (~795k of ~835k).
4. **A single KMA's centroid uses ONLY its Major-tagged ZIPs**, not all ZIPs. Example: `AL_DEC` has 44 Major + 188 Non-Major ZIPs; centroid uses the 44.
5. **The representative city for a KMA is whichever `CITY` value has the most Major ZIPs**, which occasionally produces counterintuitive names like `IN_SBD = Berrien Springs, MI` instead of South Bend. Not a bug.
6. **ORS `driving-hgv` profile** — see decision above. Do not switch back without re-validating against real US drive times.
7. **KMA centroids can land off-road** — see `routeLat/routeLon` decision above.
