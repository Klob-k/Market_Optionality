# Market Proximity Dashboard

A single-page React dashboard that helps freight pricing analysts find Major freight markets (KMAs) within an adjustable radius of any US city, state, or ZIP code. All computation runs client-side after an initial CSV parse.

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (typically http://localhost:5173).

## Data

The app reads `public/DIM_DAS_GEO_LOCATIONS_MARKET_TYPES.csv` (~835k rows) at startup and streams it with PapaParse. First load shows a progress counter and usually takes a few seconds. The parse builds three in-memory lookups:

1. **Major KMA table** — 69 rows, one per Major-classified KMA, with centroid computed from Major-tagged ZIPs only.
2. **ZIP lookup** — 5-digit zero-padded ZIP to lat/lon, USA only.
3. **City lookup** — mean lat/lon per (city, state) pair, USA only.

Non-USA rows and non-Major market types are excluded where the spec requires.

## Architecture

```
src/
  App.jsx                shared state, data loading, memoized distance math
  components/            Header, SearchBar, RadiusControl, MapPanel, ResultsTable
  lib/
    geo.js               haversine, destination point, equirectangular projection
    states.js            full state name to 2-letter code map
    marketData.js        streaming CSV parser + origin resolver
```

Haversine uses earth radius 3958.8 mi. The radius control re-runs the memoized filter on every drag, so there is no submit button for radius changes.
