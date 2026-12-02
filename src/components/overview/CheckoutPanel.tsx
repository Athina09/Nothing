import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { QueueStatus, StoreOverviewData } from '../../types/retail';
import { counterDisplayName, TARGET_WAIT_MINUTES } from './format';
import { Panel } from './Panel';
import { counterUrgency, URGENCY_LABEL, urgencyDot, urgencyText } from './urgency';

/** "5 waiting · 3.3 min", or what the counter actually is: closed, paused, not observed. Missing data is never "healthy". */
function summary(q: QueueStatus): { text: string; over: boolean; muted: boolean } {
  if (q.status === 'closed') return { text: 'Closed', over: false, muted: true };
  if (q.status === 'paused') return { text: 'Paused', over: false, muted: true };
  if (q.waitingCustomers === null && q.estimatedWaitMinutes === null) return { text: 'No observation', over: false, muted: true };
  const wait = q.estimatedWaitMinutes;
  return {
    text: `${q.waitingCustomers ?? '–'} waiting${wait !== null ? ` · ${wait.toFixed(1)} min` : ''}`,
    over: wait !== null && wait > TARGET_WAIT_MINUTES,
    muted: false,
  };
}

const counterUrgencyRank = (q: QueueStatus): number => { const u = counterUrgency(q); return u ? (u.level === 'urgent' ? 0 : 1) : 2; };

export const CheckoutPanel: React.FC<{ queues: readonly QueueStatus[]; freshness: NonNullable<StoreOverviewData['freshness']>[string] | undefined }> = ({ queues, freshness }) => {
  const navigate = useNavigate();
  const open = queues.filter((q) => q.status === 'open').length;
  return (
    <Panel
      title="Checkout status"
      subtitle={`${open} of ${queues.length} counters open · target ${TARGET_WAIT_MINUTES.toFixed(1)} min`}
      freshness={freshness}
      actions={<button type="button" onClick={() => navigate('/queue-intelligence')} className="min-h-9 text-sm font-medium text-blue-700 hover:underline">Open queues</button>}
    >
      <ul className="-mx-2 divide-y divide-slate-200">
        {[...queues].sort((a, b) => (counterUrgencyRank(a) - counterUrgencyRank(b)) || ((b.estimatedWaitMinutes ?? 0) - (a.estimatedWaitMinutes ?? 0))).map((q) => {
          const s = summary(q);
          const u = counterUrgency(q);
          return (
            <li key={q.counterId} className={u?.level === 'urgent' ? 'bg-red-50' : ''}>
              <button type="button" onClick={() => navigate(`/queue-intelligence?focus=${encodeURIComponent(q.counterId)}`)} className="flex min-h-12 w-full items-center justify-between gap-4 px-2 py-2 text-left hover:bg-slate-50">
                <span className="flex items-center gap-3">
                  <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${u ? urgencyDot(u.level) : 'bg-transparent'}`} />
                  <span className="text-sm font-medium text-slate-900">{counterDisplayName(q.counterName, q.counterId)}</span>
                </span>
                <span className="text-right">
                  <span className={`block text-sm ${s.over ? 'font-medium text-red-700' : s.muted ? 'text-slate-600' : 'text-slate-900'}`}>{s.text}</span>
                  {u && u.overMinutes !== null && (
                    <span className={`block text-sm ${urgencyText(u.level)}`}>{URGENCY_LABEL[u.level]} · {u.overMinutes.toFixed(1)} min over target</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
};
