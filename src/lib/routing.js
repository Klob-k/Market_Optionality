import { haversineMiles } from './geo.js';

const ORS_MATRIX_URL = 'https://api.openrouteservice.org/v2/matrix/driving-car';
const PREFILTER_MAX_SPEED_MPH = 75;

export function preFilterByHaversine(location, kmas, maxHours) {
  const maxMiles = maxHours * PREFILTER_MAX_SPEED_MPH;
  return kmas
    .map((k) => ({
      ...k,
      haversine: haversineMiles(location.lat, location.lon, k.lat, k.lon),
    }))
    .filter((k) => k.haversine <= maxMiles);
}

export async function fetchDriveTimes({
  location,
  candidates,
  apiKey,
  signal,
}) {
  if (!apiKey) {
    throw new Error(
      'Missing VITE_ORS_API_KEY. Add it to .env.local and restart the dev server.',
    );
  }
  if (candidates.length === 0) return [];

  const locations = [
    [location.lon, location.lat],
    ...candidates.map((k) => [k.routeLon ?? k.lon, k.routeLat ?? k.lat]),
  ];

  const body = {
    locations,
    sources: [0],
    destinations: candidates.map((_, i) => i + 1),
    metrics: ['duration', 'distance'],
    units: 'mi',
  };

  const res = await fetch(ORS_MATRIX_URL, {
    method: 'POST',
    signal,
    headers: {
      Authorization: apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let detail = '';
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || JSON.stringify(errJson).slice(0, 200);
    } catch {
      detail = (await res.text().catch(() => '')).slice(0, 200);
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(`ORS auth error (${res.status}). Check your API key.`);
    }
    if (res.status === 429) {
      throw new Error('ORS rate limit hit. Wait a moment and try again.');
    }
    throw new Error(`ORS error ${res.status}: ${detail}`);
  }

  const json = await res.json();
  const durations = json?.durations?.[0] || [];
  const distances = json?.distances?.[0] || [];

  return candidates
    .map((k, i) => ({
      ...k,
      durationSec: durations[i],
      roadMiles: distances[i],
    }))
    .filter((k) => k.durationSec != null && Number.isFinite(k.durationSec));
}

export async function getReachableKmas({
  location,
  allKmas,
  maxHours,
  apiKey,
  signal,
}) {
  const candidates = preFilterByHaversine(location, allKmas, maxHours);
  if (candidates.length === 0) {
    return { results: [], candidateCount: 0 };
  }

  const enriched = await fetchDriveTimes({
    location,
    candidates,
    apiKey,
    signal,
  });
  const maxSeconds = maxHours * 3600;

  const results = enriched
    .filter((k) => k.durationSec <= maxSeconds)
    .sort((a, b) => a.durationSec - b.durationSec);

  return { results, candidateCount: candidates.length };
}

export function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const totalMin = Math.round(seconds / 60);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}
