import { useEffect, useRef, useState } from 'react';
import type { ShelfDetail, ZoneMetrics } from '../../../types/retail';
import type { Queue3DCounter } from './types';

export interface FeedEvent {
  id: number;
  at: number;
  text: string;
  tone: 'critical' | 'warning' | 'info';
  /** What to pulse in the scene. */
  target: { kind: 'counter'; name: string } | { kind: 'shelf'; id: string } | { kind: 'zone'; id: string };
}

const MAX_EVENTS = 6;
const QUEUE_DELTA = 2; // people
const ZONE_DELTA = 5; // shoppers
const stockLabel = (s: ShelfDetail): string => (s.condition === 'out_of_stock' ? 'is empty' : s.condition === 'low_stock' ? 'is running low' : 'is stocked again');

/** What changed in the store, derived from real readings: queue growth, shelf stock changes and zone crowding. Nothing is invented; the first load only sets the baseline. */
export function useChangeFeed(counters: readonly Queue3DCounter[], shelves: readonly ShelfDetail[], zones: readonly ZoneMetrics[]): FeedEvent[] {
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const prev = useRef<{ waiting: Map<string, number | null>; status: Map<string, string>; cond: Map<string, string>; occ: Map<string, number | null> } | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const next = {
      waiting: new Map(counters.map((c) => [c.counterName, c.waiting])),
      status: new Map(counters.map((c) => [c.counterName, c.status])),
      cond: new Map(shelves.map((s) => [s.id, s.condition])),
      occ: new Map(zones.map((z) => [z.zoneId, z.currentOccupancy])),
    };
    const before = prev.current;
    prev.current = next;
    if (!before) return;
    const fresh: FeedEvent[] = [];
    const add = (text: string, tone: FeedEvent['tone'], target: FeedEvent['target']) => fresh.push({ id: ++seq.current, at: Date.now(), text, tone, target });

    for (const c of counters) {
      const was = before.waiting.get(c.counterName);
      const wasStatus = before.status.get(c.counterName);
      if (wasStatus !== undefined && wasStatus !== c.status) add(`${c.counterName} ${c.status === 'open' ? 'opened' : 'closed'}`, 'info', { kind: 'counter', name: c.counterName });
      else if (c.waiting != null && was != null && Math.abs(c.waiting - was) >= QUEUE_DELTA) {
        add(`${c.counterName}: ${c.waiting} waiting (was ${was})`, c.congestion === 'critical' || c.congestion === 'high' ? 'critical' : 'info', { kind: 'counter', name: c.counterName });
      }
    }
    for (const s of shelves) {
      const was = before.cond.get(s.id);
      if (was !== undefined && was !== s.condition) {
        const detail = s.detectedVisibleUnits != null ? ` (${s.detectedVisibleUnits} of ${s.capacityUnits})` : '';
        add(`${s.shelfCode} ${stockLabel(s)}${detail}`, s.condition === 'out_of_stock' ? 'critical' : s.condition === 'low_stock' ? 'warning' : 'info', { kind: 'shelf', id: s.id });
      }
    }
    for (const z of zones) {
      const was = before.occ.get(z.zoneId);
      if (z.currentOccupancy != null && was != null && Math.abs(z.currentOccupancy - was) >= ZONE_DELTA) {
        add(`${z.zoneName}: ${z.currentOccupancy} shoppers (was ${was})`, 'info', { kind: 'zone', id: z.zoneId });
      }
    }
    if (fresh.length) setEvents((e) => [...fresh.reverse(), ...e].slice(0, MAX_EVENTS));
  }, [counters, shelves, zones]);

  return events;
}
