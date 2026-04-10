import { Ruler, Clock } from 'lucide-react';

const DIST_MIN = 100;
const DIST_MAX = 1000;
const DIST_STEP = 25;
const TIME_MIN = 1;
const TIME_MAX = 15;
const TIME_STEP = 0.5;

function clampStep(n, min, max, step) {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n / step) * step));
}

export default function RadiusControl({
  mode,
  onModeChange,
  radius,
  onRadiusChange,
  maxHours,
  onMaxHoursChange,
}) {
  const isTime = mode === 'driveTime';
  const min = isTime ? TIME_MIN : DIST_MIN;
  const max = isTime ? TIME_MAX : DIST_MAX;
  const step = isTime ? TIME_STEP : DIST_STEP;
  const value = isTime ? maxHours : radius;
  const onChange = isTime ? onMaxHoursChange : onRadiusChange;
  const unit = isTime ? 'hr' : 'mi';
  const label = isTime ? 'Max Drive Time' : 'Search Radius';

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 lg:min-w-[360px]">
      <div className="mb-3 flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
        <ModeButton
          active={!isTime}
          onClick={() => onModeChange('distance')}
          icon={<Ruler className="h-3.5 w-3.5" />}
          label="Distance"
        />
        <ModeButton
          active={isTime}
          onClick={() => onModeChange('driveTime')}
          icon={<Clock className="h-3.5 w-3.5" />}
          label="Drive Time"
        />
      </div>

      <div className="flex items-baseline justify-between">
        <label className="text-[10px] font-medium uppercase tracking-widest text-slate-500">
          {label} ({unit})
        </label>
        <div className="text-2xl font-semibold text-sky-400">
          {value}
          <span className="ml-1 text-sm text-slate-500">{unit}</span>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-2 flex-1 cursor-pointer appearance-none rounded-full bg-slate-800 accent-sky-400"
        />
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange(v);
          }}
          onBlur={(e) =>
            onChange(clampStep(Number(e.target.value), min, max, step))
          }
          className="w-20 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-right text-sm text-slate-100 outline-none focus:border-sky-500/60"
        />
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-slate-500">
        <span>
          {min} {unit}
        </span>
        <span>
          {max} {unit}
        </span>
      </div>
      {isTime && (
        <div className="mt-3 text-[11px] text-slate-500">
          Real routing via OpenRouteService. 11 hr ≈ HOS legal max for a solo
          driver.
        </div>
      )}
    </div>
  );
}

function ModeButton({ active, onClick, icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
        active
          ? 'bg-sky-500 text-white shadow-sm'
          : 'text-slate-400 hover:text-slate-200'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
