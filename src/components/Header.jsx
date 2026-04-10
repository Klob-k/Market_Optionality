import { Activity, MapPin, Flag, Shuffle } from 'lucide-react';

export default function Header({
  origin,
  destination,
  originCount,
  destinationCount,
  overlapCount,
  mode,
  radius,
  maxHours,
}) {
  const reachLabel =
    mode === 'driveTime' ? `${maxHours}h drive` : `${radius}mi reach`;
  return (
    <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-400">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-50">
              Market Proximity Dashboard
            </h1>
            <p className="text-xs text-slate-500">
              Lane optionality explorer &middot; {reachLabel}
            </p>
          </div>
        </div>

        <div className="flex gap-6">
          <StatBlock
            label="Origin Options"
            sublabel={origin?.label || 'Not set'}
            value={origin ? String(originCount) : '—'}
            icon={<MapPin className="h-3 w-3 text-sky-400" />}
            accent="sky"
          />
          <StatBlock
            label="Destination Options"
            sublabel={destination?.label || 'Not set'}
            value={destination ? String(destinationCount) : '—'}
            icon={<Flag className="h-3 w-3 text-emerald-400" />}
            accent="emerald"
          />
          {origin && destination && (
            <StatBlock
              label="Both Ends"
              sublabel="Overlap"
              value={String(overlapCount)}
              icon={<Shuffle className="h-3 w-3 text-amber-400" />}
              accent="amber"
            />
          )}
        </div>
      </div>
    </header>
  );
}

const ACCENTS = {
  sky: 'text-sky-400',
  emerald: 'text-emerald-400',
  amber: 'text-amber-400',
};

function StatBlock({ label, sublabel, value, icon, accent }) {
  return (
    <div className="min-w-[140px]">
      <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-widest text-slate-500">
        {icon}
        {label}
      </div>
      <div className={`mt-1 text-2xl font-semibold ${ACCENTS[accent]}`}>
        {value}
      </div>
      <div className="mt-0.5 truncate text-[11px] text-slate-500">
        {sublabel}
      </div>
    </div>
  );
}
