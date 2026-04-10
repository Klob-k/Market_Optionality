import { MapPin, Flag, Shuffle, Loader2, AlertTriangle } from 'lucide-react';
import { formatDuration } from '../lib/routing.js';

export default function ResultsTable({
  origin,
  destination,
  originNearby,
  destinationNearby,
  overlapCodes,
  mode,
  radius,
  maxHours,
  originLoading,
  destinationLoading,
  originErrorMsg,
  destinationErrorMsg,
}) {
  const hasAny = origin || destination;

  if (!hasAny) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60">
        <div className="flex flex-col items-center justify-center gap-2 px-5 py-16 text-center">
          <MapPin className="h-6 w-6 text-slate-600" />
          <p className="text-sm text-slate-400">
            Enter a lane above to see reachable Major markets from each end.
          </p>
        </div>
      </section>
    );
  }

  const reachDesc =
    mode === 'driveTime' ? `${maxHours} hr drive` : `${radius} mi`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <SideTable
        title="From Origin"
        locationLabel={origin?.label}
        icon={<MapPin className="h-4 w-4 text-sky-400" />}
        accent="sky"
        nearby={originNearby}
        overlapCodes={overlapCodes}
        reachDesc={reachDesc}
        mode={mode}
        loading={originLoading}
        errorMsg={originErrorMsg}
        emptyHint={
          origin
            ? `No Major markets within ${reachDesc} of ${origin.label}.`
            : 'No origin entered.'
        }
      />
      <SideTable
        title="From Destination"
        locationLabel={destination?.label}
        icon={<Flag className="h-4 w-4 text-emerald-400" />}
        accent="emerald"
        nearby={destinationNearby}
        overlapCodes={overlapCodes}
        reachDesc={reachDesc}
        mode={mode}
        loading={destinationLoading}
        errorMsg={destinationErrorMsg}
        emptyHint={
          destination
            ? `No Major markets within ${reachDesc} of ${destination.label}.`
            : 'No destination entered.'
        }
      />
    </div>
  );
}

const ACCENT_STYLES = {
  sky: { code: 'text-sky-400' },
  emerald: { code: 'text-emerald-400' },
};

function SideTable({
  title,
  locationLabel,
  icon,
  accent,
  nearby,
  overlapCodes,
  reachDesc,
  mode,
  loading,
  errorMsg,
  emptyHint,
}) {
  const styles = ACCENT_STYLES[accent];
  const isDriveTime = mode === 'driveTime';

  return (
    <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/60">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-2">
          {icon}
          <h2 className="text-sm font-semibold uppercase tracking-widest text-slate-400">
            {title}
          </h2>
        </div>
        <div className="text-right text-xs text-slate-500">
          <div>{locationLabel || '—'}</div>
          <div>
            {nearby.length} within {reachDesc}
          </div>
        </div>
      </div>

      {errorMsg ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 py-10 text-center">
          <AlertTriangle className="h-5 w-5 text-amber-400" />
          <div className="text-sm text-amber-300">Routing error</div>
          <div className="max-w-xs text-xs text-slate-400">{errorMsg}</div>
        </div>
      ) : loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 px-5 py-12 text-center text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
          Computing drive times...
        </div>
      ) : nearby.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-5 py-12 text-center text-sm text-slate-400">
          {emptyHint}
        </div>
      ) : (
        <div className="max-h-[440px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-900 text-[10px] uppercase tracking-widest text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Market</th>
                <th className="px-4 py-3 text-left font-medium">State</th>
                <th className="px-4 py-3 text-left font-medium">KMA</th>
                {isDriveTime ? (
                  <>
                    <th className="px-4 py-3 text-right font-medium">Time</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Road mi
                    </th>
                  </>
                ) : (
                  <th className="px-4 py-3 text-right font-medium">
                    Dist (mi)
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {nearby.map((k) => {
                const isOverlap = overlapCodes.has(k.code);
                return (
                  <tr
                    key={k.code}
                    className="transition hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-100">
                      <div className="flex items-center gap-2">
                        {isOverlap && (
                          <Shuffle className="h-3 w-3 text-amber-400" />
                        )}
                        {k.city}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{k.state}</td>
                    <td
                      className={`px-4 py-2.5 font-mono text-xs ${styles.code}`}
                    >
                      {k.code}
                    </td>
                    {isDriveTime ? (
                      <>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-100">
                          {formatDuration(k.durationSec)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-400">
                          {k.roadMiles != null ? k.roadMiles.toFixed(0) : '—'}
                        </td>
                      </>
                    ) : (
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-300">
                        {k.distance.toFixed(1)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
