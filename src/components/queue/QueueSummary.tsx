import React from 'react';
import type { QueueIntelligenceData } from '../../types/retail';

interface QueueSummaryProps {
  kpis: QueueIntelligenceData['kpis'];
}

/** One line instead of six cards. The SLA breach is the only coloured part, because it is the exception. */
export const QueueSummary: React.FC<QueueSummaryProps> = ({ kpis }) => {
  const longest = kpis.longestQueueLength != null && kpis.longestQueueCounter
    ? `${kpis.longestQueueLength} at ${kpis.longestQueueCounter}${kpis.longestQueueWaitMinutes != null ? ` (${kpis.longestQueueWaitMinutes.toFixed(1)} min)` : ''}`
    : '–';
  const breached = kpis.congestedCountersCount > 0;
  const parts: Array<[string, string]> = [
    [`${kpis.activeCounters} of ${kpis.totalCounters}`, 'counters open'],
    [kpis.waitingCustomers == null ? '–' : String(kpis.waitingCustomers), 'waiting'],
    [kpis.avgWaitMinutes == null ? '–' : `${kpis.avgWaitMinutes.toFixed(1)} min`, 'average wait'],
    [longest, 'longest queue'],
  ];
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-slate-700" data-testid="queue-summary">
      {parts.map(([value, label], i) => (
        <React.Fragment key={label}>
          {i > 0 && <span aria-hidden className="text-slate-400">·</span>}
          <span><strong className="text-base font-semibold text-slate-900">{value}</strong> {label}</span>
        </React.Fragment>
      ))}
      {breached && <span className="font-medium text-red-700">· {kpis.congestedCountersCount} over SLA</span>}
    </p>
  );
};
