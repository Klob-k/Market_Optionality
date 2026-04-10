import { Search, MapPin, Flag } from 'lucide-react';

export default function SearchBar({
  originValue,
  onOriginChange,
  originError,
  destinationValue,
  onDestinationChange,
  destinationError,
  onSubmit,
}) {
  function handleSubmit(e) {
    e.preventDefault();
    onSubmit();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <LaneField
          label="Origin"
          icon={<MapPin className="h-4 w-4 text-sky-400" />}
          value={originValue}
          onChange={onOriginChange}
          error={originError}
          placeholder="City, state or ZIP (e.g., Atlanta, GA)"
          ringColor="focus:border-sky-500/60 focus:ring-sky-500/20"
        />
        <LaneField
          label="Destination"
          icon={<Flag className="h-4 w-4 text-emerald-400" />}
          value={destinationValue}
          onChange={onDestinationChange}
          error={destinationError}
          placeholder="City, state or ZIP (optional)"
          ringColor="focus:border-emerald-500/60 focus:ring-emerald-500/20"
        />
      </div>
      <div className="mt-4 flex items-center justify-between">
        <p className="text-xs text-slate-500">
          Enter either end or both. Press Enter or click Search to resolve the lane.
        </p>
        <button
          type="submit"
          className="flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 active:bg-sky-600"
        >
          <Search className="h-4 w-4" />
          Search Lane
        </button>
      </div>
    </form>
  );
}

function LaneField({
  label,
  icon,
  value,
  onChange,
  error,
  placeholder,
  ringColor,
}) {
  return (
    <div>
      <label className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-widest text-slate-500">
        {icon}
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`mt-2 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:ring-2 ${ringColor}`}
      />
      {error && <div className="mt-1.5 text-xs text-red-400">{error}</div>}
    </div>
  );
}
