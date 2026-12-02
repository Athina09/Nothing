import React from 'react';
import type { LocationDetailModel } from './explorerTypes';

interface LocationDetailsProps {
  detail: LocationDetailModel | null;
  onSelectShelf: (shelfId: string) => void;
  onOpenCounter?: (counterName: string) => void;
  onClear: () => void;
  /** Shown after focusing a location: returns to the whole-store view. */
  onBackToOverview?: () => void;
  /** Details sit under the map on every screen size (no side column). */
  stacked?: boolean;
}

const buttonClass = 'min-h-11 w-full rounded-lg px-3 text-sm font-medium';

/** Side panel on large screens, bottom sheet on small ones. Short labels live on the map; the detail is here. */
export const LocationDetails: React.FC<LocationDetailsProps> = ({ detail, onSelectShelf, onOpenCounter, onClear, onBackToOverview, stacked = false }) => {
  const sideClasses = stacked ? 'lg:border-t lg:border-l-0' : 'lg:border-l lg:border-t-0';
  if (!detail) {
    if (stacked) return null;
    return (
      <aside className={`hidden border-t border-slate-200 p-5 lg:block ${sideClasses}`} data-testid="location-details-empty">
        <h3 className="text-base font-semibold text-slate-900">Inspect your store</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">Select a zone, shelf or counter, or search for one, to see its details here.</p>
      </aside>
    );
  }
  return (
    <aside
      aria-live="polite"
      data-testid="location-details"
      className={`fixed inset-x-0 bottom-0 z-40 max-h-[44vh] overflow-auto rounded-t-lg border border-slate-200 bg-white p-4 shadow-2xl lg:static lg:z-auto lg:max-h-none lg:rounded-none lg:border-0 lg:p-5 lg:shadow-none ${stacked ? 'lg:border-t' : 'lg:border-l'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Selected</span>
          <h3 className="mt-1 break-words text-lg font-semibold text-slate-900">{detail.title}</h3>
          <p className="text-xs text-slate-500">{detail.subtitle}</p>
        </div>
        <button type="button" onClick={onClear} aria-label="Clear selection" className="-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden">✕</button>
      </div>

      <dl className="mt-3 text-sm">
        {detail.rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3 border-b border-slate-100 py-2.5">
            <dt className="text-slate-500">{row.label}</dt>
            <dd className="text-right font-semibold text-slate-900">{row.value}</dd>
          </div>
        ))}
      </dl>

      {detail.shelves.length > 0 && (
        <div className="mt-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Shelves</h4>
          <ul className="mt-1 max-h-44 overflow-auto">
            {detail.shelves.map((sh) => (
              <li key={sh.id}>
                <button type="button" onClick={() => onSelectShelf(sh.id)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded px-1 text-left text-xs hover:bg-slate-50">
                  <span className="font-mono text-slate-700">{sh.code}</span>
                  <span className="text-slate-600">{sh.status}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 space-y-2">
        {detail.counterName && onOpenCounter && (
          <button type="button" onClick={() => onOpenCounter(detail.counterName!)} className={`${buttonClass} bg-blue-600 text-white`}>Open counter details</button>
        )}
        {onBackToOverview && <button type="button" onClick={onBackToOverview} className={`${buttonClass} border border-slate-200 text-slate-700 hover:bg-slate-50`}>Back to store overview</button>}
        <button type="button" onClick={onClear} className={`${buttonClass} hidden text-slate-600 hover:bg-slate-100 lg:block`}>Clear selection</button>
      </div>
    </aside>
  );
};
