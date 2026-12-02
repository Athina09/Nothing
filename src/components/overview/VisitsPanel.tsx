import React, { useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { FootfallTrendPoint, StoreOverviewData } from '../../types/retail';
import { Panel } from './Panel';

const hourLabel = (t: string): string => {
  const h = parseInt(t.split(':')[0], 10);
  if (Number.isNaN(h)) return t;
  return h === 0 ? '12 AM' : h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
};

const TODAY = '#2563EB';
const YESTERDAY = '#475569';

interface VisitsPanelProps {
  hourly: readonly FootfallTrendPoint[];
  changePercentage: number | null;
  freshness: NonNullable<StoreOverviewData['freshness']>[string] | undefined;
}

/** A clean line with a light fill. Today and Yesterday are toggled in the header and each line is named in the legend. */
export const VisitsPanel: React.FC<VisitsPanelProps> = ({ hourly, changePercentage, freshness }) => {
  const canCompare = hourly.some((p) => p.previousPeriodEntries !== null);
  const [showYesterday, setShowYesterday] = useState(false);
  const total = hourly.reduce((n, p) => n + (p.entries ?? 0), 0);
  const data = hourly.map((p) => ({ hour: hourLabel(p.time), today: p.plotEntries === undefined ? p.entries : p.plotEntries, yesterday: p.previousPeriodEntries }));
  const yesterdayOn = canCompare && showYesterday;

  return (
    <Panel
      title="Visits today"
      subtitle={`${total.toLocaleString()} visits${changePercentage !== null ? ` · ${changePercentage > 0 ? '+' : ''}${changePercentage}% vs yesterday` : ''}`}
      freshness={freshness}
      actions={(
        <div role="group" aria-label="Lines shown" className="inline-flex gap-1 text-sm">
          <button type="button" aria-pressed disabled className="min-h-9 rounded-md border border-slate-300 px-3 font-medium text-slate-900">Today</button>
          {canCompare && (
            <button type="button" aria-pressed={showYesterday} onClick={() => setShowYesterday((v) => !v)} className={`min-h-9 rounded-md border px-3 ${showYesterday ? 'border-slate-300 font-medium text-slate-900' : 'border-transparent text-slate-700 hover:bg-slate-50'}`}>Yesterday</button>
          )}
        </div>
      )}
    >
      {hourly.length === 0 ? (
        <p className="text-sm text-slate-700">No visits have been counted yet today.</p>
      ) : (
        <>
          <div className="h-64 w-full" role="img" aria-label="Visits per hour today">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="hour" tick={{ fill: '#475569', fontSize: 13 }} tickLine={false} axisLine={{ stroke: '#CBD5E1' }} interval="preserveStartEnd" />
                <YAxis tick={{ fill: '#475569', fontSize: 13 }} tickLine={false} axisLine={false} />
                <Tooltip />
                <Area dataKey="today" name="Today" stroke="none" fill={TODAY} fillOpacity={0.08} />
                <Line dataKey="today" name="Today" stroke={TODAY} strokeWidth={2} dot={false} />
                {yesterdayOn && <Line dataKey="yesterday" name="Yesterday" stroke={YESTERDAY} strokeWidth={2} strokeDasharray="6 4" dot={false} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-700" aria-label="Legend">
            <li className="inline-flex items-center gap-2"><span aria-hidden className="inline-block h-0.5 w-6" style={{ background: TODAY }} />Today: visits in each hour</li>
            {yesterdayOn && <li className="inline-flex items-center gap-2"><span aria-hidden className="inline-block w-6 border-t-2 border-dashed" style={{ borderColor: YESTERDAY }} />Yesterday: visits in the same hour</li>}
          </ul>
        </>
      )}
    </Panel>
  );
};
