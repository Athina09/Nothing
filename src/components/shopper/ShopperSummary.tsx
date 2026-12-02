import React from 'react';
import type { ShopperAnalyticsData } from '../../types/retail';

const fmtInt = (n: number | null): string => (n === null ? '–' : n.toLocaleString());

interface ShopperSummaryProps {
  data: ShopperAnalyticsData | null;
}

/** One compact line instead of six cards: who is in the store now, how many visits, how long they stay. */
export const ShopperSummary: React.FC<ShopperSummaryProps> = ({ data }) => {
  if (!data) return <div className="h-6 w-96 max-w-full animate-pulse rounded bg-slate-200" aria-label="Loading summary" />;
  const k = data.kpis;
  const period = data.dateRange === 'today' ? 'today' : data.dateRange === 'week' ? 'this week' : 'this month';
  const parts: Array<[string, string]> = [
    [fmtInt(k.currentOccupancy), 'in store'],
    [fmtInt(k.totalEntries), `visits ${period}`],
    [k.avgDwellTimeMinutes === null ? '–' : `${k.avgDwellTimeMinutes.toFixed(1)} min`, 'average visit'],
  ];
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-slate-700" data-testid="shopper-summary">
      {parts.map(([value, label], i) => (
        <React.Fragment key={label}>
          {i > 0 && <span aria-hidden className="text-slate-400">·</span>}
          <span><strong className="text-base font-semibold text-slate-900">{value}</strong> {label}</span>
        </React.Fragment>
      ))}
    </p>
  );
};
