import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Alert, QueueStatus, ShelfStatus } from '../../types/retail';
import { counterDisplayName, TARGET_WAIT_MINUTES } from './format';
import { Panel } from './Panel';
import { byUrgency, counterUrgency, flaggedAgo, shelfUrgency, URGENCY_LABEL, urgencyDot, urgencyText, type Urgency } from './urgency';

interface AttentionPanelProps {
  shelves: readonly ShelfStatus[];
  queues: readonly QueueStatus[];
  alerts: readonly Alert[];
  onAcknowledge: (alertId: string) => void;
  onResolve: (alertId: string) => void;
}

const COUNTER_FIRST = 100;

interface Row {
  key: string;
  level: Urgency;
  /** Larger = worse within a level (minutes over target, or how empty the shelf is). */
  magnitude: number;
  issue: string;
  location: string;
  /** Why it has this level, and for how long it has been flagged. */
  why: string;
  action?: { label: string; to: string };
  alerts: Alert[];
}

/** Rows come from the same shelves, counters and alerts shown on this page, so the count always matches the list. */
function buildRows(shelves: readonly ShelfStatus[], queues: readonly QueueStatus[], alerts: readonly Alert[]): Row[] {
  const open = alerts.filter((a) => a.status !== 'resolved');
  const used = new Set<string>();
  const rows: Row[] = [];
  const withAge = (why: string, mine: Alert[]): string => { const ago = flaggedAgo(mine); return ago ? `${why} · flagged ${ago}` : why; };

  for (const q of queues) {
    const u = counterUrgency(q);
    if (!u) continue;
    const mine = open.filter((a) => a.counterId === q.counterId);
    mine.forEach((a) => used.add(a.id));
    rows.push({
      key: `counter-${q.counterId}`, level: u.level, magnitude: COUNTER_FIRST + (u.overMinutes ?? 0), // people waiting right now outrank a shelf at the same level
      issue: `${counterDisplayName(q.counterName, q.counterId)} · ${q.waitingCustomers ?? '–'} waiting`,
      location: 'Checkout',
      why: withAge(u.overMinutes !== null ? `${u.overMinutes.toFixed(1)} min over the ${TARGET_WAIT_MINUTES}-minute target` : 'Queue is building', mine),
      action: { label: 'Assign cashier', to: `/queue-intelligence?focus=${encodeURIComponent(q.counterId)}` }, alerts: mine,
    });
  }
  for (const s of shelves) {
    const level = shelfUrgency(s);
    if (!level) continue;
    const mine = open.filter((a) => a.shelfId === s.id);
    mine.forEach((a) => used.add(a.id));
    const empty = s.condition === 'out_of_stock';
    rows.push({
      key: `shelf-${s.id}`, level, magnitude: 100 - (s.stockPercentage ?? 0),
      issue: `${s.productName || s.shelfCode} ${empty ? 'is empty' : `is low (${s.currentUnits ?? '–'} of ${s.capacityUnits})`}`,
      location: `${s.shelfCode.replace('Shelf ', '')} · ${s.zone}`,
      why: withAge(empty ? 'Customers cannot buy this now' : `${s.stockPercentage ?? '–'}% stocked`, mine),
      action: { label: 'Assign restock', to: `/smart-inventory?focus=${encodeURIComponent(s.id)}` }, alerts: mine,
    });
  }
  for (const a of open) {
    if (used.has(a.id) || a.severity === 'info') continue;
    rows.push({ key: `alert-${a.id}`, level: a.severity === 'critical' ? 'urgent' : 'soon', magnitude: 0, issue: a.title, location: a.zone, why: a.timestamp ? `Flagged ${a.timestamp}` : '', alerts: [a] });
  }
  return rows.sort(byUrgency);
}

export const AttentionPanel: React.FC<AttentionPanelProps> = ({ shelves, queues, alerts, onAcknowledge, onResolve }) => {
  const navigate = useNavigate();
  const rows = useMemo(() => buildRows(shelves, queues, alerts), [shelves, queues, alerts]);
  const count = (l: Urgency): number => rows.filter((r) => r.level === l).length;
  const subtitle = rows.length === 0
    ? 'Nothing needs attention right now.'
    : (['urgent', 'soon', 'watch'] as const).filter((l) => count(l) > 0).map((l) => `${count(l)} ${URGENCY_LABEL[l].toLowerCase()}`).join(' · ');

  return (
    <Panel title={rows.length ? `Needs attention · ${rows.length}` : 'Needs attention'} subtitle={subtitle}>
      {rows.length > 0 && (
        <ul className="-mx-2 divide-y divide-slate-200">
          {rows.map((r) => (
            <li key={r.key} className={r.level === 'urgent' ? 'urgent-row' : ''}>
              <details className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-2 px-2 py-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${urgencyDot(r.level)}`} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900"><span className={`mr-2 ${urgencyText(r.level)}`}>{URGENCY_LABEL[r.level]}</span>{r.issue}</p>
                      <p className="text-sm text-slate-700">{r.why}</p>
                      <p className="text-sm text-slate-600">{r.location}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    {r.action && (
                      <button type="button" onClick={(e) => { e.preventDefault(); navigate(r.action!.to); }} className="min-h-9 rounded-md px-2 text-sm font-medium text-blue-700 hover:underline">
                        {r.action.label}
                      </button>
                    )}
                    <span className="text-sm text-slate-600 group-open:hidden">Details</span>
                    <span className="hidden text-sm text-slate-600 group-open:inline">Hide</span>
                  </div>
                </summary>
                <div className="space-y-3 pb-3 pl-8 pr-2 text-sm text-slate-700">
                  {r.alerts.length === 0 && <p>No open alert is linked to this item.</p>}
                  {r.alerts.map((a) => (
                    <div key={a.id}>
                      <p className="text-slate-900">{a.title}{a.timestamp ? <span className="text-slate-600"> · {a.timestamp}</span> : null}</p>
                      {a.recommendedAction && <p>{a.recommendedAction}</p>}
                      <div className="flex gap-4">
                        {a.status === 'active' && <button type="button" onClick={() => onAcknowledge(a.id)} className="min-h-9 text-sm font-medium text-blue-700 hover:underline">Acknowledge</button>}
                        <button type="button" onClick={() => onResolve(a.id)} className="min-h-9 text-sm font-medium text-slate-700 hover:underline">Mark resolved</button>
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};
