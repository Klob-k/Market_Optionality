import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import Header from './components/Header.jsx';
import SearchBar from './components/SearchBar.jsx';
import RadiusControl from './components/RadiusControl.jsx';
import MapPanel from './components/MapPanel.jsx';
import ResultsTable from './components/ResultsTable.jsx';
import { loadMarketData, resolveLocation } from './lib/marketData.js';
import { haversineMiles } from './lib/geo.js';
import { getReachableKmas } from './lib/routing.js';

const ORIGIN_KMA_THRESHOLD_MI = 75;
const ORS_API_KEY = import.meta.env.VITE_ORS_API_KEY;

function computeSide(location, majorKmas, radius) {
  if (!location) return { localKma: null, nearby: [] };
  const withDistance = majorKmas.map((k) => ({
    ...k,
    distance: haversineMiles(location.lat, location.lon, k.lat, k.lon),
  }));
  withDistance.sort((a, b) => a.distance - b.distance);
  const closest = withDistance[0];
  const localKma =
    closest && closest.distance <= ORIGIN_KMA_THRESHOLD_MI ? closest : null;
  const nearby = withDistance.filter(
    (k) => k.distance <= radius && (!localKma || k.code !== localKma.code),
  );
  return { localKma, nearby };
}

const IDLE_DRIVE = { status: 'idle', data: [], error: null };

function useDriveTime({
  mode,
  location,
  allKmas,
  maxHours,
  localKmaCode,
  enabled,
}) {
  const [state, setState] = useState(IDLE_DRIVE);

  useEffect(() => {
    if (mode !== 'driveTime' || !enabled || !location || !allKmas.length) {
      setState(IDLE_DRIVE);
      return;
    }

    const controller = new AbortController();
    setState((prev) => ({ ...prev, status: 'loading', error: null }));

    const timer = setTimeout(() => {
      getReachableKmas({
        location,
        allKmas,
        maxHours,
        apiKey: ORS_API_KEY,
        signal: controller.signal,
      })
        .then(({ results }) => {
          const filtered = localKmaCode
            ? results.filter((k) => k.code !== localKmaCode)
            : results;
          setState({ status: 'ready', data: filtered, error: null });
        })
        .catch((err) => {
          if (err.name === 'AbortError') return;
          setState({ status: 'error', data: [], error: err.message });
        });
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, location, allKmas, maxHours, localKmaCode, enabled]);

  return state;
}

export default function App() {
  const [dataState, setDataState] = useState({
    status: 'loading',
    progress: 0,
    data: null,
    error: null,
  });
  const [geoData, setGeoData] = useState(null);
  const [rawOrigin, setRawOrigin] = useState('');
  const [rawDestination, setRawDestination] = useState('');
  const [mode, setMode] = useState('distance');
  const [radius, setRadius] = useState(500);
  const [maxHours, setMaxHours] = useState(11);
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [originError, setOriginError] = useState(null);
  const [destinationError, setDestinationError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/us-states.geojson')
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) setGeoData(json);
      })
      .catch((err) => console.warn('[geo] failed to load states', err));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadMarketData((rows) => {
      if (cancelled) return;
      setDataState((prev) =>
        prev.status === 'loading' ? { ...prev, progress: rows } : prev,
      );
    })
      .then((data) => {
        if (cancelled) return;
        if (data.majorKmas.length !== 69) {
          console.warn(
            `[market-data] expected 69 Major KMAs, got ${data.majorKmas.length}`,
          );
        } else {
          console.log('[market-data] loaded 69 Major KMAs');
        }
        setDataState({
          status: 'ready',
          progress: data.totalRows,
          data,
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setDataState({
          status: 'error',
          progress: 0,
          data: null,
          error: err.message || 'Failed to load data.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const majorKmas = dataState.data?.majorKmas || [];

  const originSide = useMemo(
    () => computeSide(origin, majorKmas, radius),
    [origin, radius, majorKmas],
  );
  const destinationSide = useMemo(
    () => computeSide(destination, majorKmas, radius),
    [destination, radius, majorKmas],
  );

  const originDriveTime = useDriveTime({
    mode,
    location: origin,
    allKmas: majorKmas,
    maxHours,
    localKmaCode: originSide.localKma?.code,
    enabled: !!origin,
  });
  const destinationDriveTime = useDriveTime({
    mode,
    location: destination,
    allKmas: majorKmas,
    maxHours,
    localKmaCode: destinationSide.localKma?.code,
    enabled: !!destination,
  });

  const originNearby =
    mode === 'driveTime' ? originDriveTime.data : originSide.nearby;
  const destinationNearby =
    mode === 'driveTime' ? destinationDriveTime.data : destinationSide.nearby;

  const overlapCodes = useMemo(() => {
    if (!origin || !destination) return new Set();
    const origSet = new Set(originNearby.map((k) => k.code));
    return new Set(
      destinationNearby.filter((k) => origSet.has(k.code)).map((k) => k.code),
    );
  }, [origin, destination, originNearby, destinationNearby]);

  function handleSearch() {
    if (!dataState.data) return;

    if (rawOrigin.trim()) {
      try {
        setOrigin(resolveLocation(rawOrigin, dataState.data));
        setOriginError(null);
      } catch (err) {
        setOrigin(null);
        setOriginError(err.message);
      }
    } else {
      setOrigin(null);
      setOriginError(null);
    }

    if (rawDestination.trim()) {
      try {
        setDestination(resolveLocation(rawDestination, dataState.data));
        setDestinationError(null);
      } catch (err) {
        setDestination(null);
        setDestinationError(err.message);
      }
    } else {
      setDestination(null);
      setDestinationError(null);
    }
  }

  if (dataState.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-100">
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 px-10 py-8">
          <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
          <div className="text-sm text-slate-300">Parsing market data...</div>
          <div className="text-2xl font-semibold tabular-nums text-slate-100">
            {dataState.progress.toLocaleString()} rows
          </div>
          <div className="text-xs text-slate-500">
            First load streams 835k ZIP rows from the CSV.
          </div>
        </div>
      </div>
    );
  }

  if (dataState.status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-100">
        <div className="max-w-md rounded-2xl border border-red-900/60 bg-red-950/40 px-8 py-6 text-center">
          <div className="text-lg font-semibold text-red-300">
            Failed to load data
          </div>
          <p className="mt-2 text-sm text-red-200/80">{dataState.error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        origin={origin}
        destination={destination}
        originCount={originNearby.length}
        destinationCount={destinationNearby.length}
        overlapCount={overlapCodes.size}
        mode={mode}
        radius={radius}
        maxHours={maxHours}
      />
      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto]">
          <SearchBar
            originValue={rawOrigin}
            onOriginChange={setRawOrigin}
            originError={originError}
            destinationValue={rawDestination}
            onDestinationChange={setRawDestination}
            destinationError={destinationError}
            onSubmit={handleSearch}
          />
          <RadiusControl
            mode={mode}
            onModeChange={setMode}
            radius={radius}
            onRadiusChange={setRadius}
            maxHours={maxHours}
            onMaxHoursChange={setMaxHours}
          />
        </section>

        <MapPanel
          majorKmas={majorKmas}
          origin={origin}
          originKma={originSide.localKma}
          originNearby={originNearby}
          destination={destination}
          destinationKma={destinationSide.localKma}
          destinationNearby={destinationNearby}
          overlapCodes={overlapCodes}
          mode={mode}
          radius={radius}
          maxHours={maxHours}
          geoData={geoData}
        />

        <ResultsTable
          origin={origin}
          destination={destination}
          originNearby={originNearby}
          destinationNearby={destinationNearby}
          overlapCodes={overlapCodes}
          mode={mode}
          radius={radius}
          maxHours={maxHours}
          originLoading={
            mode === 'driveTime' && originDriveTime.status === 'loading'
          }
          destinationLoading={
            mode === 'driveTime' && destinationDriveTime.status === 'loading'
          }
          originErrorMsg={
            mode === 'driveTime' ? originDriveTime.error : null
          }
          destinationErrorMsg={
            mode === 'driveTime' ? destinationDriveTime.error : null
          }
        />
      </main>
    </div>
  );
}
