import { useMemo } from 'react';
import { buildRadiusPolygon, projectEquirectangular } from '../lib/geo.js';

const WIDTH = 1000;
const HEIGHT = 600;
const EXCLUDED_STATES = new Set(['Alaska', 'Hawaii', 'Puerto Rico']);

const ACCENTS = {
  origin: {
    stroke: 'rgba(56, 189, 248, 0.6)',
    fill: 'rgba(56, 189, 248, 0.06)',
    line: 'rgba(56, 189, 248, 0.35)',
    dot: '#38bdf8',
    pin: '#38bdf8',
    pinStroke: '#7dd3fc',
    labelBorder: 'rgba(56, 189, 248, 0.5)',
    labelText: '#bae6fd',
  },
  destination: {
    stroke: 'rgba(52, 211, 153, 0.6)',
    fill: 'rgba(52, 211, 153, 0.06)',
    line: 'rgba(52, 211, 153, 0.35)',
    dot: '#34d399',
    pin: '#34d399',
    pinStroke: '#6ee7b7',
    labelBorder: 'rgba(52, 211, 153, 0.5)',
    labelText: '#a7f3d0',
  },
};

function ringToPath(ring, projectOpts) {
  let d = '';
  for (let i = 0; i < ring.length; i++) {
    const [lon, lat] = ring[i];
    const p = projectEquirectangular({ lat, lon }, projectOpts);
    d += (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1);
  }
  return d + 'Z';
}

function featureToPath(feature, projectOpts) {
  const geom = feature.geometry;
  if (!geom) return '';
  if (geom.type === 'Polygon') {
    return geom.coordinates.map((r) => ringToPath(r, projectOpts)).join(' ');
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates
      .flatMap((poly) => poly.map((r) => ringToPath(r, projectOpts)))
      .join(' ');
  }
  return '';
}

function radiusPolygonPoints(location, radius, projectOpts) {
  if (!location) return null;
  const poly = buildRadiusPolygon(location.lat, location.lon, radius);
  return poly
    .map(([lat, lon]) => {
      const p = projectEquirectangular({ lat, lon }, projectOpts);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');
}

export default function MapPanel({
  majorKmas,
  origin,
  originKma,
  originNearby,
  destination,
  destinationKma,
  destinationNearby,
  overlapCodes,
  mode,
  radius,
  maxHours,
  geoData,
}) {
  const projectOpts = { width: WIDTH, height: HEIGHT };
  const polygonMiles =
    mode === 'driveTime' ? Math.round((maxHours * 55) / 1.2) : radius;

  const statePaths = useMemo(() => {
    if (!geoData || !geoData.features) return [];
    return geoData.features
      .filter((f) => !EXCLUDED_STATES.has(f.properties?.name))
      .map((f) => ({
        id: f.id || f.properties?.name,
        d: featureToPath(f, projectOpts),
      }));
  }, [geoData]);

  const projectedKmas = useMemo(
    () =>
      majorKmas.map((k) => ({
        ...k,
        pt: projectEquirectangular({ lat: k.lat, lon: k.lon }, projectOpts),
      })),
    [majorKmas],
  );

  const originPt = useMemo(
    () =>
      origin
        ? projectEquirectangular(
            { lat: origin.lat, lon: origin.lon },
            projectOpts,
          )
        : null,
    [origin],
  );
  const destPt = useMemo(
    () =>
      destination
        ? projectEquirectangular(
            { lat: destination.lat, lon: destination.lon },
            projectOpts,
          )
        : null,
    [destination],
  );

  const originCirclePoints = useMemo(
    () => radiusPolygonPoints(origin, polygonMiles, projectOpts),
    [origin, polygonMiles],
  );
  const destCirclePoints = useMemo(
    () => radiusPolygonPoints(destination, polygonMiles, projectOpts),
    [destination, polygonMiles],
  );

  const originNearbyCodes = useMemo(
    () => new Set(originNearby.map((k) => k.code)),
    [originNearby],
  );
  const destNearbyCodes = useMemo(
    () => new Set(destinationNearby.map((k) => k.code)),
    [destinationNearby],
  );

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-slate-400">
          US Market Coverage Explorer
        </h2>
        <div className="text-xs text-slate-500">
          {majorKmas.length} Major KMAs
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <radialGradient id="bgGrad" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="#0b1220" />
              <stop offset="100%" stopColor="#020617" />
            </radialGradient>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect width={WIDTH} height={HEIGHT} fill="url(#bgGrad)" />

          <g>
            {statePaths.map((s) => (
              <path
                key={s.id}
                d={s.d}
                fill="#0f172a"
                stroke="#1e293b"
                strokeWidth={0.8}
                strokeLinejoin="round"
              />
            ))}
          </g>

          {projectedKmas.map((k) => {
            const isOriginNearby = originNearbyCodes.has(k.code);
            const isDestNearby = destNearbyCodes.has(k.code);
            const isLocalKma =
              (originKma && originKma.code === k.code) ||
              (destinationKma && destinationKma.code === k.code);
            if (isOriginNearby || isDestNearby || isLocalKma) return null;
            return (
              <circle
                key={k.code}
                cx={k.pt.x}
                cy={k.pt.y}
                r={2.5}
                fill="#475569"
                opacity={0.65}
              />
            );
          })}

          {origin && originCirclePoints && (
            <polygon
              points={originCirclePoints}
              fill={ACCENTS.origin.fill}
              stroke={ACCENTS.origin.stroke}
              strokeWidth={1.5}
              strokeDasharray="6 6"
            />
          )}
          {destination && destCirclePoints && (
            <polygon
              points={destCirclePoints}
              fill={ACCENTS.destination.fill}
              stroke={ACCENTS.destination.stroke}
              strokeWidth={1.5}
              strokeDasharray="6 6"
            />
          )}

          {origin &&
            originNearby.map((k) => {
              const pt = projectEquirectangular(
                { lat: k.lat, lon: k.lon },
                projectOpts,
              );
              return (
                <line
                  key={`oline-${k.code}`}
                  x1={originPt.x}
                  y1={originPt.y}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={ACCENTS.origin.line}
                  strokeWidth={1}
                />
              );
            })}
          {destination &&
            destinationNearby.map((k) => {
              const pt = projectEquirectangular(
                { lat: k.lat, lon: k.lon },
                projectOpts,
              );
              return (
                <line
                  key={`dline-${k.code}`}
                  x1={destPt.x}
                  y1={destPt.y}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={ACCENTS.destination.line}
                  strokeWidth={1}
                />
              );
            })}

          {origin && destination && originPt && destPt && (
            <line
              x1={originPt.x}
              y1={originPt.y}
              x2={destPt.x}
              y2={destPt.y}
              stroke="rgba(251, 191, 36, 0.5)"
              strokeWidth={2}
              strokeDasharray="2 6"
            />
          )}

          {projectedKmas.map((k) => {
            const isOriginNearby = originNearbyCodes.has(k.code);
            const isDestNearby = destNearbyCodes.has(k.code);
            if (!isOriginNearby && !isDestNearby) return null;
            const isOverlap = overlapCodes.has(k.code);
            let fill;
            if (isOverlap) fill = '#fbbf24';
            else if (isOriginNearby) fill = ACCENTS.origin.dot;
            else fill = ACCENTS.destination.dot;
            return (
              <g key={`near-${k.code}`} filter="url(#glow)">
                <circle
                  cx={k.pt.x}
                  cy={k.pt.y}
                  r={isOverlap ? 5 : 4}
                  fill={fill}
                  stroke={isOverlap ? '#fef3c7' : 'none'}
                  strokeWidth={isOverlap ? 1 : 0}
                />
              </g>
            );
          })}

          {[originKma, destinationKma].map((kma, i) => {
            if (!kma) return null;
            const pt = projectEquirectangular(
              { lat: kma.lat, lon: kma.lon },
              projectOpts,
            );
            return (
              <circle
                key={`localkma-${i}`}
                cx={pt.x}
                cy={pt.y}
                r={4}
                fill="#64748b"
                stroke="#94a3b8"
                strokeWidth={1}
              />
            );
          })}

          {origin && originPt && (
            <EndpointMarker
              pt={originPt}
              label={origin.label}
              accent={ACCENTS.origin}
            />
          )}
          {destination && destPt && (
            <EndpointMarker
              pt={destPt}
              label={destination.label}
              accent={ACCENTS.destination}
            />
          )}
        </svg>
      </div>

      <Legend
        hasOrigin={!!origin}
        hasDestination={!!destination}
        mode={mode}
      />
    </section>
  );
}

function EndpointMarker({ pt, label, accent }) {
  return (
    <g>
      <circle
        cx={pt.x}
        cy={pt.y}
        r={7}
        fill={accent.pin}
        stroke={accent.pinStroke}
        strokeWidth={2}
        filter="url(#glow)"
      />
      <circle cx={pt.x} cy={pt.y} r={2} fill="#fff" />
      <OriginLabel
        x={pt.x}
        y={pt.y}
        label={label}
        border={accent.labelBorder}
        textColor={accent.labelText}
      />
    </g>
  );
}

function OriginLabel({ x, y, label, border, textColor }) {
  const charWidth = 7;
  const padding = 8;
  const width = label.length * charWidth + padding * 2;
  const height = 22;
  const boxX = x + 12;
  const boxY = y - height / 2;
  return (
    <g>
      <rect
        x={boxX}
        y={boxY}
        width={width}
        height={height}
        rx={4}
        fill="rgba(15, 23, 42, 0.9)"
        stroke={border}
        strokeWidth={1}
      />
      <text
        x={boxX + padding}
        y={boxY + height / 2 + 4}
        fill={textColor}
        fontSize={12}
        fontWeight={600}
        fontFamily="Inter, system-ui, sans-serif"
      >
        {label}
      </text>
    </g>
  );
}

function Legend({ hasOrigin, hasDestination, mode }) {
  return (
    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400">
      <LegendDot color="#475569" label="Major KMA (out of range)" />
      {hasOrigin && <LegendDot color="#38bdf8" label="From origin" />}
      {hasDestination && (
        <LegendDot color="#34d399" label="From destination" />
      )}
      {hasOrigin && hasDestination && (
        <LegendDot color="#fbbf24" label="Reachable from both" />
      )}
      {(hasOrigin || hasDestination) && (
        <LegendDot color="#64748b" label="Local KMA (excluded)" />
      )}
      {mode === 'driveTime' && (hasOrigin || hasDestination) && (
        <span className="text-[11px] italic text-slate-500">
          Circle shows approximate reach; actual drive time via
          OpenRouteService.
        </span>
      )}
    </div>
  );
}

function LegendDot({ color, label }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="inline-block h-2.5 w-2.5 rounded-full"
        style={{ background: color }}
      />
      <span>{label}</span>
    </div>
  );
}
