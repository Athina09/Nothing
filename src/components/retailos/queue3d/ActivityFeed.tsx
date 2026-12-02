import React, { useEffect, useState } from 'react';
import type { FeedEvent } from './useChangeFeed';

const SHOWN = 4;
const TONE_CLASS: Record<FeedEvent['tone'], string> = { critical: 'text-red-700', warning: 'text-amber-800', info: 'text-slate-800' };

const ago = (at: number, now: number): string => {
  const s = Math.max(0, Math.round((now - at) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
};

/** The latest real changes in the store, newest first. Empty until something actually changes. */
export const ActivityFeed: React.FC<{ events: readonly FeedEvent[] }> = ({ events }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-10 w-72 max-w-[calc(100%-1.5rem)] rounded-md border border-slate-200 bg-white/95 p-2" aria-live="polite" data-testid="activity-feed">
      <p className="text-xs font-semibold text-slate-700">Happening now</p>
      {events.length === 0 ? (
        <p className="mt-1 text-xs text-slate-600">Watching for changes in queues, shelves and zones.</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {events.slice(0, SHOWN).map((e) => (
            <li key={e.id} className="flex justify-between gap-2 text-xs">
              <span className={`min-w-0 ${TONE_CLASS[e.tone]}`}>{e.text}</span>
              <span className="shrink-0 text-slate-500">{ago(e.at, now)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
