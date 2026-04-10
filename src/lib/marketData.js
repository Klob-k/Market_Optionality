import Papa from 'papaparse';
import { normalizeState } from './states.js';

const CSV_URL = '/DIM_DAS_GEO_LOCATIONS_MARKET_TYPES.csv';

let cached = null;
let inflight = null;

function stripBom(key) {
  return key.charCodeAt(0) === 0xfeff ? key.slice(1) : key;
}

export function loadMarketData(onProgress) {
  if (cached) return Promise.resolve(cached);
  if (inflight) return inflight;

  inflight = new Promise((resolve, reject) => {
    const zipMap = new Map();
    const cityAccum = new Map();
    const kmaAccum = new Map();

    let rowCount = 0;
    let lastReported = 0;
    let cityKey = 'CITY';
    let cityCapsKey = 'CITY_CAPS';
    let stateKey = 'STATE';
    let zipKey = 'ZIP_CODE';
    let latKey = 'REF_LAT';
    let lonKey = 'REF_LONG';
    let kmaKey = 'KMA';
    let countryKey = 'COUNTRY';
    let marketTypeKey = 'Market Type';
    let headersNormalized = false;

    Papa.parse(CSV_URL, {
      download: true,
      header: true,
      skipEmptyLines: true,
      chunk: (results) => {
        const rows = results.data;
        if (!headersNormalized && rows.length > 0) {
          const sample = rows[0];
          for (const rawKey of Object.keys(sample)) {
            const clean = stripBom(rawKey);
            if (clean === 'CITY') cityKey = rawKey;
            else if (clean === 'CITY_CAPS') cityCapsKey = rawKey;
            else if (clean === 'STATE') stateKey = rawKey;
            else if (clean === 'ZIP_CODE') zipKey = rawKey;
            else if (clean === 'REF_LAT') latKey = rawKey;
            else if (clean === 'REF_LONG') lonKey = rawKey;
            else if (clean === 'KMA') kmaKey = rawKey;
            else if (clean === 'COUNTRY') countryKey = rawKey;
            else if (clean === 'Market Type') marketTypeKey = rawKey;
          }
          headersNormalized = true;
        }

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          if (row[countryKey] !== 'USA') continue;

          const lat = parseFloat(row[latKey]);
          const lon = parseFloat(row[lonKey]);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

          const rawZip = row[zipKey];
          if (rawZip != null && rawZip !== '') {
            const zip = String(rawZip).padStart(5, '0');
            if (!zipMap.has(zip)) zipMap.set(zip, [lat, lon]);
          }

          const cityCaps = row[cityCapsKey];
          const state = row[stateKey];
          if (cityCaps && state) {
            const key = `${cityCaps}|${state}`;
            const existing = cityAccum.get(key);
            if (existing) {
              existing.latSum += lat;
              existing.lonSum += lon;
              existing.count += 1;
            } else {
              cityAccum.set(key, { latSum: lat, lonSum: lon, count: 1 });
            }
          }

          if (row[marketTypeKey] === 'Major') {
            const kma = row[kmaKey];
            if (kma) {
              let entry = kmaAccum.get(kma);
              if (!entry) {
                entry = {
                  latSum: 0,
                  lonSum: 0,
                  count: 0,
                  cityCounts: new Map(),
                  stateByCity: new Map(),
                };
                kmaAccum.set(kma, entry);
              }
              entry.latSum += lat;
              entry.lonSum += lon;
              entry.count += 1;
              const displayCity = row[cityKey];
              if (displayCity) {
                entry.cityCounts.set(
                  displayCity,
                  (entry.cityCounts.get(displayCity) || 0) + 1,
                );
                if (!entry.stateByCity.has(displayCity)) {
                  entry.stateByCity.set(displayCity, state);
                }
              }
            }
          }

          rowCount++;
        }

        if (onProgress && rowCount - lastReported >= 25000) {
          lastReported = rowCount;
          onProgress(rowCount);
        }
      },
      complete: () => {
        if (onProgress) onProgress(rowCount);

        const cityMap = new Map();
        for (const [key, accum] of cityAccum.entries()) {
          cityMap.set(key, [accum.latSum / accum.count, accum.lonSum / accum.count]);
        }

        const majorKmas = [];
        for (const [code, entry] of kmaAccum.entries()) {
          if (entry.count === 0) continue;
          let bestCity = null;
          let bestCount = -1;
          for (const [city, count] of entry.cityCounts.entries()) {
            if (count > bestCount) {
              bestCount = count;
              bestCity = city;
            }
          }
          const state = bestCity ? entry.stateByCity.get(bestCity) : '';
          const kmaLat = entry.latSum / entry.count;
          const kmaLon = entry.lonSum / entry.count;
          const cityCentroid = bestCity
            ? cityMap.get(`${bestCity.toUpperCase()}|${state}`)
            : null;
          majorKmas.push({
            code,
            city: bestCity || code,
            state,
            lat: kmaLat,
            lon: kmaLon,
            routeLat: cityCentroid ? cityCentroid[0] : kmaLat,
            routeLon: cityCentroid ? cityCentroid[1] : kmaLon,
            zipCount: entry.count,
          });
        }

        cached = { majorKmas, zipMap, cityMap, totalRows: rowCount };
        inflight = null;
        resolve(cached);
      },
      error: (err) => {
        inflight = null;
        reject(err);
      },
    });
  });

  return inflight;
}

export function resolveLocation(rawInput, { zipMap, cityMap }) {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    throw new Error('Enter a city, state, or ZIP to search.');
  }

  if (/^\d{5}$/.test(trimmed)) {
    const hit = zipMap.get(trimmed);
    if (!hit) throw new Error(`ZIP ${trimmed} not found in USA data.`);
    return { lat: hit[0], lon: hit[1], label: trimmed };
  }

  const commaIdx = trimmed.lastIndexOf(',');
  let cityPart;
  let statePart;
  if (commaIdx >= 0) {
    cityPart = trimmed.slice(0, commaIdx).trim();
    statePart = trimmed.slice(commaIdx + 1).trim();
  } else {
    const spaceIdx = trimmed.lastIndexOf(' ');
    if (spaceIdx < 0) {
      throw new Error('Enter a city and state, or a 5-digit ZIP.');
    }
    cityPart = trimmed.slice(0, spaceIdx).trim();
    statePart = trimmed.slice(spaceIdx + 1).trim();
  }

  if (!cityPart || !statePart) {
    throw new Error('Enter a city and state, or a 5-digit ZIP.');
  }

  const stateCode = normalizeState(statePart);
  if (!stateCode) {
    throw new Error(`Unknown state: ${statePart}`);
  }

  const key = `${cityPart.toUpperCase()}|${stateCode}`;
  const hit = cityMap.get(key);
  if (!hit) {
    throw new Error(`No match for ${cityPart}, ${stateCode}.`);
  }

  return {
    lat: hit[0],
    lon: hit[1],
    label: `${titleCase(cityPart)}, ${stateCode}`,
  };
}

function titleCase(str) {
  return str
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}
