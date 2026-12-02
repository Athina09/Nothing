import React from 'react';
import { Link } from 'react-router-dom';
import type { QueueStatus, ShelfStatus } from '../../types/retail';
import type { UnassignedTask } from './useUnassignedTasks';

interface NeedsAttentionProps {
  shelves: readonly ShelfStatus[];
  queues: readonly QueueStatus[];
  tasks: readonly UnassignedTask[];
  /** Focus a location on the map: a shelf id, a counter id or a task's shelf id. */
  onShow: (target: string) => void;
}

interface Item { key: string; title: string; detail: string; target: string | null; tone: 'critical' | 'warning' }

const CONGESTED = new Set(['high', 'critical']);

function collect(shelves: readonly ShelfStatus[], queues: readonly QueueStatus[], tasks: readonly UnassignedTask[]): Array<{ heading: string; items: Item[] }> {
  const empty: Item[] = shelves.filter((s) => s.condition === 'out_of_stock').map((s) => ({
    key: `shelf-${s.id}`, title: `${s.shelfCode} is empty`, detail: s.productName ? `${s.productName} · ${s.zone}` : s.zone, target: s.id, tone: 'critical',
  }));
  const congested: Item[] = queues.filter((q) => q.status === 'open' && CONGESTED.has(q.congestion)).map((q) => ({
    key: `queue-${q.counterId}`, title: `${q.counterName} is congested`,
    detail: `${q.waitingCustomers ?? '–'} waiting${q.estimatedWaitMinutes != null ? ` · about ${q.estimatedWaitMinutes.toFixed(1)} min` : ''}`, target: q.counterId, tone: q.congestion === 'critical' ? 'critical' : 'warning',
  }));
  const unassigned: Item[] = tasks.map((t) => ({ key: `task-${t.id}`, title: t.title, detail: 'No one assigned', target: t.shelfId, tone: 'warning' }));
  return [
    { heading: 'Empty shelves', items: empty },
    { heading: 'Congested counters', items: congested },
    { heading: 'Unassigned tasks', items: unassigned },
  ].filter((g) => g.items.length > 0);
}

/** Exceptions only: empty shelves, congested counters and unassigned tasks. Healthy states are not listed. */
export const NeedsAttention: React.FC<NeedsAttentionProps> = ({ shelves, queues, tasks, onShow }) => {
  const groups = collect(shelves, queues, tasks);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <section className="rounded-lg border border-slate-200 bg-white" aria-labelledby="attention-title" data-testid="needs-attention">
      <h2 id="attention-title" className="border-b border-slate-200 px-4 py-3 text-base font-semibold text-slate-900">
        Needs attention{total > 0 && <span className="ml-1.5 font-normal text-slate-600">· {total}</span>}
      </h2>
      {total === 0 ? (
        <p className="px-4 py-6 text-sm text-slate-600">Nothing needs attention right now.</p>
      ) : (
        <div className="divide-y divide-slate-200">
          {groups.map((g) => (
            <div key={g.heading}>
              <h3 className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-600">{g.heading} ({g.items.length})</h3>
              <ul>
                {g.items.map((item) => (
                  <li key={item.key} className="flex items-start justify-between gap-3 px-4 py-2">
                    <div className="min-w-0">
                      <p className={`text-sm font-medium ${item.tone === 'critical' ? 'text-red-700' : 'text-slate-900'}`}>{item.title}</p>
                      <p className="text-sm text-slate-600">{item.detail}</p>
                    </div>
                    {item.target ? (
                      <button type="button" onClick={() => onShow(item.target!)} className="min-h-9 shrink-0 text-sm font-medium text-blue-700 hover:underline">Show on map</button>
                    ) : (
                      <Link to="/staff-management" className="min-h-9 shrink-0 text-sm font-medium text-blue-700 hover:underline">Assign</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
