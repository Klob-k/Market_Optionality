# Transit Time: Future "1-Day Truck Reach" Feature

## Why
The current "Search Radius" control measures straight-line haversine distance. For a freight pricing analyst, the more meaningful question is: **how many Major markets can a truck realistically reach in one day of driving from this point?** That changes the semantics from "distance" to "transit time," and it should be togglable so the analyst can flip between the two lenses.

## The math behind a 1-day truck reach

### Hours of Service constraints (FMCSA, current rules)
- **11 hours** maximum driving per shift
- **14-hour on-duty window** before the shift must end
- A solo driver, loaded, on mixed interstate/arterial routes averages **~55 mph** when you account for stops, fuel, traffic, and urban congestion (free-flow interstate is closer to 65 mph, but this gets eroded fast).
- Net: **~600 road miles** is a reasonable ceiling per HOS-legal day. 550 is conservative, 650 is aggressive.

### Road distance vs. straight-line distance
Real driving routes through the US road network average roughly **1.20x** straight-line distance for typical inter-market lanes. This factor varies:
- **~1.10x** in flat, grid-road regions (Great Plains, parts of the Midwest)
- **~1.20x** typical case (most of the country)
- **~1.35x** in mountain west / across major lakes (CO-UT, MI-WI crossings, Appalachian passes)
- **~1.50x** extreme edge cases (Florida peninsula, island-like geographies)

### Calibrated haversine threshold
```
one_day_road_miles      ≈ 550 - 600
straight_line_equivalent = one_day_road_miles / 1.20
                         ≈ 460 - 500 haversine miles
```

So a toggle that sets the radius slider to somewhere in **460 to 500** miles is a good approximation of a 1-day truck reach without any routing API. The current default of 500 miles is already within this range — effectively already a "1-day truck" setting, just not labeled as such.

## Implementation path

### Phase 1 (recommended, free, no dependencies)
Add a toggle next to the radius control with two modes:
- **Distance (straight line)** — current behavior, shows "Search Radius (mi)"
- **1-Day Truck (est.)** — snaps radius to 475 mi, labels the control "One-Day Truck Reach" and shows a small help text like `~570 road mi at 11 hr HOS + 55 mph avg`.

When "1-Day Truck" is active, the map legend and results table headers should say "reachable within 1 day" instead of "within X mi". Internally, the radius state is still a haversine number — only the label changes.

This gets you 90% of the analyst value for zero infrastructure cost.

### Phase 2 (optional, real road-time routing)
If analysts hit cases where the calibration fails (mountain west, Florida, etc.), add actual driving-time routing. The best free option is **OpenRouteService** (`/v2/matrix/driving-hgv` endpoint):
- **One HTTP call** returns the distance and duration from an origin to all 69 KMA centroids at once (matrix API).
- Free tier: 2000 requests/day — each user search is one request, so this is plenty.
- Requires a free API key (stored in `.env.local` as `VITE_ORS_API_KEY`).
- `driving-hgv` profile models heavy goods vehicle routing (truck-legal roads, bridge weight limits, no restricted tunnels).
- Response gives `durations[]` in seconds, from which we filter KMAs where `duration <= 11 * 3600`.

Alternatives considered and rejected:
- **OSRM public demo** (`router.project-osrm.org`) — explicitly forbidden for production use, no HGV profile.
- **Google Maps Distance Matrix** — requires a credit card, not free.
- **HERE Routing** — requires a credit card, not free.
- **Pre-computed matrix** — only helps KMA-to-KMA, not for arbitrary user-entered origins.

### Phase 3 (if we want to get fancy)
Cache ORS matrix responses by rounded lat/lon bucket (e.g., 0.1 degree) so repeat searches near the same city don't re-hit the API. This is only worth doing if we exceed the 2000/day free tier.

## Relevant constants for when we implement
```js
// From marketData.js or a new lib/transit.js
const AVG_HGV_SPEED_MPH = 55;
const HOS_MAX_DRIVING_HOURS = 11;
const ONE_DAY_ROAD_MILES = AVG_HGV_SPEED_MPH * HOS_MAX_DRIVING_HOURS; // 605
const ROAD_TO_STRAIGHT_LINE_RATIO = 1.20;
const ONE_DAY_HAVERSINE_MILES = Math.round(ONE_DAY_ROAD_MILES / ROAD_TO_STRAIGHT_LINE_RATIO); // 504
```

Rounding to **475 mi** is slightly conservative and accounts for the fact that analysts usually want "realistic reach" rather than "theoretical legal maximum."

## Open questions for later
- Should the 1-day toggle account for **team drivers** (who can run ~22 hours/day with driver swaps, roughly doubling reach)? Probably a separate toggle.
- Should the calibration factor be adjustable per-region, or is a single 1.20x good enough?
- Do we want **time-of-day / traffic** modeling? Probably not worth it — ORS gives free-flow times, which are appropriate for long-haul planning anyway.

## Implementation findings (resolved)

### ORS `driving-hgv` profile is unusable for US trucking
When first wired up, `driving-hgv` returned ~42 mph average on US interstates (Denver → Omaha: 11.66h for 514 road miles). That's roughly half of real-world US truck speeds and caused the 11 hr reach to exclude obviously-in-range markets like SLC and Omaha.

**Resolution:** switched to `driving-car` profile. The `driving-car` profile averages ~65 mph on interstates, which matches actual US truck drive time (US truck speed limits on interstates are the same as cars in most states, and real-world HOS math assumes ~55-65 mph). The `driving-hgv` profile appears calibrated for European trucks with strict speed limiters. For US freight pricing purposes `driving-car` is both faster and more accurate.

The cost: `driving-car` doesn't model bridge weight limits or truck-restricted roads. For Major KMA to Major KMA routing across the interstate system, this doesn't matter — none of the routes touch restricted roads. If we ever need intra-urban truck routing or wilderness/mountain access, revisit this.

### KMA centroids can fail to snap to a routable road
ORS snaps query coordinates to the nearest road within ~350m. KMA centroids are the mean of many Major ZIPs across a whole market area and sometimes land in foothills, industrial sprawl, or residential cul-de-sacs where the nearest road is farther than the snap threshold. Salt Lake City's centroid at `40.66, -111.75` (Draper foothills) returned NULL from ORS.

**Resolution:** each KMA now carries both `{ lat, lon }` (full KMA centroid, used for display and haversine pre-filter) and `{ routeLat, routeLon }` (the representative city's mean ZIP centroid from `cityMap`, used exclusively for the ORS matrix request). City centroids are tighter clusters and reliably snap to urban road networks. After the change, all 69 Major KMAs route successfully from any tested origin.

