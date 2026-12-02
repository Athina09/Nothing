import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { ShelfStatus, StoreOverviewData } from '../../types/retail';
import { Panel } from './Panel';
import { shelfUrgency, URGENCY_LABEL, URGENCY_RANK, urgencyDot, urgencyText } from './urgency';

/** Only shelves that need action are listed. The product is the headline; code and location sit beneath it; the quantity carries the status. */
export const ShelvesPanel: React.FC<{ shelves: readonly ShelfStatus[]; freshness: NonNullable<StoreOverviewData['freshness']>[string] | undefined }> = ({ shelves, freshness }) => {
  const navigate = useNavigate();
  const needing = shelves
    .filter((s) => s.condition === 'out_of_stock' || s.condition === 'low_stock')
    .sort((a, b) => URGENCY_RANK[shelfUrgency(a) ?? 'watch'] - URGENCY_RANK[shelfUrgency(b) ?? 'watch'] || (a.stockPercentage ?? 0) - (b.stockPercentage ?? 0));
  const unread = shelves.filter((s) => s.currentUnits === null).length;
  return (
    <Panel
      title="Shelf availability"
      subtitle={needing.length === 0 ? `All ${shelves.length - unread} shelves with a reading are available${unread ? ` · ${unread} without a reading` : ''}.` : `${needing.length} of ${shelves.length} shelves need restock${unread ? ` · ${unread} without a reading` : ''}`}
      freshness={freshness}
      actions={<button type="button" onClick={() => navigate('/smart-inventory')} className="min-h-9 text-sm font-medium text-blue-700 hover:underline">Open inventory</button>}
    >
      {needing.length > 0 && (
        <ul className="-mx-2 divide-y divide-slate-200">
          {needing.map((s) => {
            const empty = s.condition === 'out_of_stock';
            const level = shelfUrgency(s) ?? 'watch';
            const pct = Math.max(0, Math.min(100, s.stockPercentage ?? 0));
            return (
              <li key={s.id} className={level === 'urgent' ? 'urgent-row' : ''}>
                <button type="button" onClick={() => navigate(`/smart-inventory?focus=${encodeURIComponent(s.id)}`)} className="flex min-h-14 w-full items-center justify-between gap-4 px-2 py-3 text-left hover:bg-slate-50">
                  <span className="flex min-w-0 items-start gap-3">
                    <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${urgencyDot(level)}`} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">{s.productName || s.shelfCode}</span>
                      <span className="block truncate text-sm text-slate-600">{s.shelfCode.replace('Shelf ', '')} · {s.zone}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`block text-sm ${urgencyText(level)}`}>{empty ? 'Empty' : `${s.currentUnits} of ${s.capacityUnits}`} · {URGENCY_LABEL[level]}</span>
                    <span className="mt-1 ml-auto block h-1 w-20 rounded-full bg-slate-200" role="img" aria-label={`${pct}% stocked`}>
                      <span className={`block h-full rounded-full ${empty ? 'urgent-dot' : level === 'soon' ? 'bg-amber-500' : 'bg-slate-400'}`} style={{ width: `${pct}%` }} />
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
};
