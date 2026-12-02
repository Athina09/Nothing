import React from 'react';
import type { DateRange } from '../../types/retail';

interface QueueHeaderProps {
  selectedSection: string;
  onSectionChange: (section: string) => void;
  dateRange: DateRange;
  onDateRangeChange: (range: DateRange) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onOpenRulesConfig: () => void;
  lastUpdated: string;
  /** The one-line queue summary shown at the start of the row. */
  summary?: React.ReactNode;
}

const SECTIONS = [
  { id: 'all', label: 'All counters' },
  { id: 'main', label: 'Main (2, 3)' },
  { id: 'express', label: 'Express (1)' },
  { id: 'self_checkout', label: 'Self-checkout' },
];
const RANGES: ReadonlyArray<{ id: DateRange; label: string }> = [
  { id: 'today', label: 'Live' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: '7D' },
  { id: 'month', label: '30D' },
];

const segment = (active: boolean): string =>
  `min-h-9 rounded-md px-3 text-sm ${active ? 'bg-white font-medium text-slate-900 ring-1 ring-slate-300' : 'text-slate-600 hover:text-slate-900'}`;

/** Summary, filters and two quiet actions in a single row. */
export const QueueHeader: React.FC<QueueHeaderProps> = ({ selectedSection, onSectionChange, dateRange, onDateRangeChange, onRefresh, isRefreshing, onOpenRulesConfig, lastUpdated, summary }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
    {summary}
    <div className="flex flex-wrap items-center gap-3">
      <div role="group" aria-label="Counter group" className="inline-flex flex-wrap gap-1 rounded-md bg-slate-100 p-1">
        {SECTIONS.map((s) => (
          <button key={s.id} type="button" aria-pressed={selectedSection === s.id} onClick={() => onSectionChange(s.id)} className={segment(selectedSection === s.id)}>{s.label}</button>
        ))}
      </div>
      <div role="group" aria-label="Time range" className="inline-flex gap-1 rounded-md bg-slate-100 p-1">
        {RANGES.map((r) => (
          <button key={r.id} type="button" aria-pressed={dateRange === r.id} onClick={() => onDateRangeChange(r.id)} className={segment(dateRange === r.id)}>{r.label}</button>
        ))}
      </div>
      <button type="button" onClick={onOpenRulesConfig} className="min-h-9 rounded-md px-3 text-sm font-medium text-slate-700 hover:bg-slate-100">SLA rules</button>
      <button type="button" onClick={onRefresh} disabled={isRefreshing} className="min-h-9 rounded-md px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50">{isRefreshing ? 'Refreshing…' : 'Refresh'}</button>
      <span className="hidden whitespace-nowrap text-xs text-slate-600 2xl:inline">{lastUpdated}</span>
    </div>
  </div>
);
