import React, { useMemo } from 'react';
import type { MapLocation } from './floorPlan';
import { searchLocations } from './LocationSearch';

interface LocationListProps {
  locations: readonly MapLocation[];
  query: string;
  metricOf: (id: string) => string;
  selectedId: string | null;
  onPick: (id: string) => void;
}

const GROUPS: ReadonlyArray<{ kind: MapLocation['kind']; title: string }> = [
  { kind: 'counter', title: 'Counters' },
  { kind: 'department', title: 'Departments' },
  { kind: 'rack', title: 'Aisles' },
  { kind: 'service', title: 'Services' },
  { kind: 'entrance', title: 'Entrance' },
  { kind: 'exit', title: 'Exit' },
  { kind: 'shelf', title: 'Shelves' },
];

/** Accessible, searchable list of every location - the keyboard / screen-reader alternative to the map. */
export const LocationList: React.FC<LocationListProps> = ({ locations, query, metricOf, selectedId, onPick }) => {
  const visible = useMemo(() => (query.trim() ? searchLocations(locations, query, 200) : [...locations]), [locations, query]);
  return (
    <div className="max-h-[68vh] overflow-auto rounded-lg border border-slate-200 bg-white" data-testid="location-list">
      {visible.length === 0 && <p className="p-4 text-sm text-slate-500">No matching location.</p>}
      {GROUPS.map((group) => {
        const items = visible.filter((l) => l.kind === group.kind);
        if (!items.length) return null;
        return (
          <section key={group.kind} aria-label={group.title}>
            <h3 className="sticky top-0 bg-slate-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">{group.title} ({items.length})</h3>
            <ul>
              {items.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => onPick(l.id)}
                    aria-current={selectedId === l.id}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50 ${selectedId === l.id ? 'bg-blue-50' : ''}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">{l.label}</span>
                      <span className="block truncate text-xs text-slate-500">{l.detail}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-slate-600">{metricOf(l.id)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};
