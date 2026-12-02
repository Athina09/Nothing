import React from 'react';
import type { ShelfDetail } from '../../types/retail';

interface UrgentShelvesProps {
  shelves: readonly ShelfDetail[];
  onCreateTask: (shelf: ShelfDetail) => void;
  onShowOnMap: (shelfId: string) => void;
}

const SOON_PERCENT = 25;

/** The first thing on the page: empty shelves, in red, with the action to take. Shelves at 25% or less are listed beneath as "running out". */
export const UrgentShelves: React.FC<UrgentShelvesProps> = ({ shelves, onCreateTask, onShowOnMap }) => {
  const empty = shelves.filter((s) => s.condition === 'out_of_stock');
  const soon = shelves
    .filter((s) => s.condition === 'low_stock' && (s.availabilityPercentage ?? 100) <= SOON_PERCENT)
    .sort((a, b) => (a.availabilityPercentage ?? 0) - (b.availabilityPercentage ?? 0));
  if (empty.length === 0 && soon.length === 0) return null;

  return (
    <section aria-label="Urgent shelves" className="overflow-hidden rounded-[10px] border-2 border-red-500 bg-red-50" data-testid="urgent-shelves">
      {empty.length > 0 && (
        <>
          <header className="flex items-center gap-3 bg-red-600 px-5 py-3 text-white">
            <span aria-hidden className="h-3 w-3 rounded-full bg-white" />
            <h2 className="text-lg font-bold">Urgent · {empty.length} empty {empty.length === 1 ? 'shelf' : 'shelves'}</h2>
            <p className="ml-auto hidden text-sm text-red-50 sm:block">Customers cannot buy these right now</p>
          </header>
          <ul className="divide-y divide-red-200">
            {empty.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-base font-bold text-red-800">{s.shelfCode} is empty</p>
                  <p className="text-sm text-red-900">{s.category} · {s.aisleLocation} · 0 of {s.capacityUnits} units</p>
                </div>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => onShowOnMap(s.id)} className="h-10 rounded-lg px-3 text-sm font-medium text-red-800 hover:bg-red-100">Show on map</button>
                  <button type="button" onClick={() => onCreateTask(s)} className="h-10 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700">Create restock task</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {soon.length > 0 && (
        <div className={`px-5 py-3 ${empty.length > 0 ? 'border-t border-red-200 bg-amber-50' : ''}`}>
          <h3 className="text-sm font-semibold text-amber-900">Running out · {soon.length}</h3>
          <ul className="mt-1 divide-y divide-amber-200">
            {soon.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-sm text-slate-900"><span className="font-semibold">{s.shelfCode}</span> · {s.category} · {s.detectedVisibleUnits ?? '–'} of {s.capacityUnits} units</span>
                <span className="flex gap-2">
                  <button type="button" onClick={() => onShowOnMap(s.id)} className="h-9 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-amber-100">Show on map</button>
                  <button type="button" onClick={() => onCreateTask(s)} className="h-9 rounded-lg border border-amber-400 bg-white px-3 text-sm font-medium text-amber-900 hover:bg-amber-100">Create task</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
