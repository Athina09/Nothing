import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { MapLocation } from './floorPlan';

const MAX_RESULTS = 8;
const KIND_LABEL: Record<MapLocation['kind'], string> = { department: 'Department', rack: 'Aisle', counter: 'Counter', shelf: 'Shelf', entrance: 'Entrance', exit: 'Exit', service: 'Service' };

export function searchLocations(locations: readonly MapLocation[], query: string, limit = MAX_RESULTS): MapLocation[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return locations
    .filter((l) => words.every((w) => l.searchText.includes(w)))
    .sort((a, b) => Number(b.label.toLowerCase().startsWith(words[0])) - Number(a.label.toLowerCase().startsWith(words[0])) || a.label.localeCompare(b.label))
    .slice(0, limit);
}

interface LocationSearchProps {
  locations: readonly MapLocation[];
  onPick: (id: string) => void;
  query: string;
  onQueryChange: (q: string) => void;
}

/** Find a department, shelf or counter; picking a result centres and highlights it. Full keyboard support. */
export const LocationSearch: React.FC<LocationSearchProps> = ({ locations, onPick, query, onQueryChange }) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const results = useMemo(() => searchLocations(locations, query), [locations, query]);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const pick = (loc: MapLocation) => {
    onPick(loc.id);
    onQueryChange('');
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative w-full sm:max-w-xs">
      <input
        type="search"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
        aria-label="Search departments, shelves and counters"
        placeholder="Search e.g. Counter 2, Dairy, R01-L-B02"
        value={query}
        onChange={(e) => { onQueryChange(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); }
          else if (e.key === 'Escape') { setOpen(false); }
        }}
        className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
      />
      {open && query.trim() !== '' && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-slate-500" role="option" aria-selected="false">No matching location</li>
          ) : results.map((loc, i) => (
            <li
              key={loc.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => { e.preventDefault(); pick(loc); }}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${i === active ? 'bg-blue-50' : ''}`}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-900">{loc.label}</span>
                <span className="block truncate text-xs text-slate-500">{loc.detail}</span>
              </span>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{KIND_LABEL[loc.kind]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
