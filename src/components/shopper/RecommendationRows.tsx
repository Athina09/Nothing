import React, { useMemo } from 'react';
import type { ShopperInsight } from '../../types/retail';

const RANK: Record<ShopperInsight['importance'], number> = { high: 0, medium: 1, info: 2 };
const SHOWN = 3;

interface RecommendationRowsProps {
  insights: readonly ShopperInsight[];
  onShowZone: (zoneId: string) => void;
}

/** The three most relevant recommendations as plain rows (not cards). */
export const RecommendationRows: React.FC<RecommendationRowsProps> = ({ insights, onShowZone }) => {
  const top = useMemo(() => [...insights].sort((a, b) => RANK[a.importance] - RANK[b.importance]).slice(0, SHOWN), [insights]);
  if (!top.length) return null;
  return (
    <section className="rounded-lg border border-slate-200 bg-white" aria-labelledby="recs-title">
      <h2 id="recs-title" className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Recommendations</h2>
      <ul className="divide-y divide-slate-200">
        {top.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className={`text-sm font-medium ${r.importance === 'high' ? 'text-red-700' : 'text-slate-900'}`}>{r.title}</p>
              <p className="mt-0.5 text-sm text-slate-600">{r.suggestedAction || r.description}</p>
            </div>
            {r.zoneId && (
              <button type="button" onClick={() => onShowZone(r.zoneId!)} className="min-h-9 shrink-0 text-sm font-medium text-blue-700 hover:underline">
                Show on map
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
