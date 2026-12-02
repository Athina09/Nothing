import type { Alert, QueueStatus, ShelfStatus } from '../../types/retail';
import { TARGET_WAIT_MINUTES } from './format';

/**
 * One set of rules for "how urgent is this", used by every Overview panel so the same item has the same level everywhere.
 *   urgent - lost sales or a long wait right now: an empty shelf, a counter more than 2 min over target
 *   soon   - will become urgent if left: a counter up to 2 min over target, a shelf at 25% or less
 *   watch  - low but not yet at risk: a shelf below its low-stock mark but above 25%
 */
export type Urgency = 'urgent' | 'soon' | 'watch';

export const URGENCY_LABEL: Record<Urgency, string> = { urgent: 'Urgent', soon: 'Soon', watch: 'Watch' };
export const URGENCY_RANK: Record<Urgency, number> = { urgent: 0, soon: 1, watch: 2 };
export const URGENT_OVER_MINUTES = 2;
export const SOON_SHELF_PERCENT = 25;

export const urgencyDot = (u: Urgency): string => (u === 'urgent' ? 'bg-red-600' : u === 'soon' ? 'bg-amber-500' : 'bg-slate-400');
export const urgencyText = (u: Urgency): string => (u === 'urgent' ? 'font-medium text-red-700' : u === 'soon' ? 'font-medium text-amber-800' : 'text-slate-700');

export interface CounterUrgency { level: Urgency; overMinutes: number | null }

/** Null when the counter is closed, not observed, or within target - those are not "urgent", and not "healthy" either. */
export function counterUrgency(q: QueueStatus): CounterUrgency | null {
  if (q.status !== 'open') return null;
  const over = q.estimatedWaitMinutes === null ? null : q.estimatedWaitMinutes - TARGET_WAIT_MINUTES;
  const congested = q.congestion === 'high' || q.congestion === 'critical';
  if (!congested && !(over !== null && over > 0)) return null;
  return { level: q.congestion === 'critical' || (over ?? 0) > URGENT_OVER_MINUTES ? 'urgent' : 'soon', overMinutes: over !== null && over > 0 ? over : null };
}

export function shelfUrgency(s: ShelfStatus): Urgency | null {
  if (s.condition === 'out_of_stock') return 'urgent';
  if (s.condition !== 'low_stock') return null;
  return (s.stockPercentage ?? 100) <= SOON_SHELF_PERCENT ? 'soon' : 'watch';
}

/** Highest-urgency first; within a level, the biggest problem first (longest overrun, emptiest shelf). */
export const byUrgency = <T extends { level: Urgency; magnitude: number }>(a: T, b: T): number => URGENCY_RANK[a.level] - URGENCY_RANK[b.level] || b.magnitude - a.magnitude;

/** When the alert linked to an item was raised, in the words the alert already uses ("2 hrs ago"). */
export const flaggedAgo = (alerts: readonly Alert[]): string | null => alerts.find((a) => a.timestamp)?.timestamp ?? null;
