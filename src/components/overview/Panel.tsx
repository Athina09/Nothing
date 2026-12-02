import React from 'react';
import type { StoreOverviewData } from '../../types/retail';
import { ageLabel } from './format';

type Freshness = NonNullable<StoreOverviewData['freshness']>[string] | undefined;

/** "Live" only for fresh data; stale data says so and when it was last observed. */
export const LastObserved: React.FC<{ freshness: Freshness }> = ({ freshness }) => {
  if (!freshness || freshness.state === 'unavailable' || freshness.ageSeconds === null) {
    return <span className="text-sm text-slate-600">No observation yet</span>;
  }
  const fresh = freshness.state === 'fresh';
  return (
    <span className={`text-sm ${fresh ? 'text-slate-600' : 'font-medium text-amber-800'}`}>
      {fresh ? 'Live' : 'Stale'} · last observed {ageLabel(freshness.ageSeconds)}
    </span>
  );
};

interface PanelProps {
  title: string;
  /** One line of context under the title. */
  subtitle?: React.ReactNode;
  freshness?: Freshness;
  /** Controls in the header (a link, a toggle). */
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** A flat panel: 10px corners, a thin neutral border, 24px padding, no shadow. Its height follows its content. */
export const Panel: React.FC<PanelProps> = ({ title, subtitle, freshness, actions, children, className = '' }) => (
  <section aria-label={title} className={`rounded-[10px] border border-slate-200 bg-white p-6 ${className}`}>
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-slate-700">{subtitle}</p>}
        {freshness !== undefined && <p className="mt-0.5"><LastObserved freshness={freshness} /></p>}
      </div>
      {actions && <div className="flex items-center gap-4">{actions}</div>}
    </header>
    <div className="mt-4">{children}</div>
  </section>
);
