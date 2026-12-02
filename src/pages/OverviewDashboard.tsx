import React, { useState } from 'react';
import { CameraSection } from '../components/dashboard/CameraSection';
import { TrafficAnalyticsSection } from '../components/dashboard/TrafficAnalyticsSection';
import { AiActionCenterSection } from '../components/dashboard/AiActionCenterSection';
import { NeedsAttention } from '../components/dashboard/NeedsAttention';
import { useUnassignedTasks } from '../components/dashboard/useUnassignedTasks';
import { MapExplorer } from '../components/retailos/explorer/MapExplorer';
import { useExplorerData } from '../components/retailos/explorer/useExplorerData';
import type { Queue3DCounter } from '../components/retailos/queue3d/types';
import { BackendState } from '../components/common/BackendState';
import { IS_DEMO_MODE } from '../services/api/config';
import { useStore } from '../context/StoreContext';

export const OverviewDashboard: React.FC = () => {
  const { overviewData, overviewError, refreshData, selectedStoreId, realtimeStatus } = useStore();
  const explorerData = useExplorerData(selectedStoreId);
  const tasks = useUnassignedTasks(selectedStoreId);
  const [focusRequest, setFocusRequest] = useState<{ target: string; nonce: number } | null>(null);

  if (overviewError && !overviewData) {
    return <BackendState error={overviewError} onRetry={() => void refreshData()} what="The store overview" />;
  }

  const counters: Queue3DCounter[] = (overviewData?.queues ?? []).map((q) => ({
    counterName: q.counterName,
    waiting: q.waitingCustomers,
    waitMinutes: q.estimatedWaitMinutes,
    status: q.status,
    congestion: q.congestion,
  }));
  const metrics = overviewData?.metrics;

  return (
    <div className="space-y-4">
      {metrics && (
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-slate-700" data-testid="overview-summary">
          <span><strong className="text-base font-semibold text-slate-900">{metrics.currentOccupancy ?? '–'}</strong> in store</span>
          <span aria-hidden className="text-slate-400">·</span>
          <span><strong className="text-base font-semibold text-slate-900">{metrics.totalFootfallToday?.toLocaleString() ?? '–'}</strong> visits today</span>
          <span aria-hidden className="text-slate-400">·</span>
          <span><strong className="text-base font-semibold text-slate-900">{metrics.averageDwellTimeMinutes != null ? `${metrics.averageDwellTimeMinutes.toFixed(1)} min` : '–'}</strong> average visit</span>
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(320px,2fr)_minmax(0,5fr)]">
        <NeedsAttention
          shelves={overviewData?.shelves ?? []}
          queues={overviewData?.queues ?? []}
          tasks={tasks}
          onShow={(target) => setFocusRequest((r) => ({ target, nonce: (r?.nonce ?? 0) + 1 }))}
        />
        {!IS_DEMO_MODE && (
          <MapExplorer
            storeId={selectedStoreId}
            zones={explorerData.zones}
            shelves={explorerData.shelves}
            counters={counters}
            connected={realtimeStatus === 'live'}
            initialLayer="occupancy"
            dataAvailable={explorerData.available}
            focusRequest={focusRequest}
            detailsLayout="stacked"
          />
        )}
      </div>

      <details className="rounded-lg border border-slate-200 bg-white">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-900">
          Cameras{overviewData ? ` (${overviewData.cameras.length})` : ''}
        </summary>
        <div className="border-t border-slate-200 p-4"><CameraSection /></div>
      </details>

      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-2 [&>*]:h-full">
        <TrafficAnalyticsSection />
        <AiActionCenterSection />
      </div>
    </div>
  );
};

export default OverviewDashboard;
