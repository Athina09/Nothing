import React from 'react';
import type { ShopperAnalyticsData } from '../../types/retail';

interface SecondaryMetricsProps {
  data: ShopperAnalyticsData;
}

const signedPct = (n: number | null): string => (n === null ? '' : ` (${n > 0 ? '+' : ''}${n.toFixed(1)}%)`);

/** Supporting numbers, kept below the map as a plain list. */
export const SecondaryMetrics: React.FC<SecondaryMetricsProps> = ({ data }) => {
  const k = data.kpis;
  const rows: Array<[string, string]> = [
    ['Entries', k.totalEntries === null ? '–' : `${k.totalEntries.toLocaleString()}${signedPct(k.entriesChangePct)}`],
    ['Exits', k.totalExits === null ? '–' : `${k.totalExits.toLocaleString()}${signedPct(k.exitsChangePct)}`],
    ['Peak hour', k.busiestHour ? `${k.busiestHour}${k.busiestHourVolume != null ? ` · ${k.busiestHourVolume}/hr` : ''}` : '–'],
    ['Busiest zone', k.mostVisitedZone ? `${k.mostVisitedZone}${k.mostVisitedZoneSharePct != null ? ` · ${k.mostVisitedZoneSharePct}% of visits` : ''}` : '–'],
  ];
  return (
    <section className="rounded-lg border border-slate-200 bg-white" aria-label="More metrics">
      <dl className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {rows.map(([label, value]) => (
          <div key={label} className="px-4 py-3">
            <dt className="text-xs text-slate-600">{label}</dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
