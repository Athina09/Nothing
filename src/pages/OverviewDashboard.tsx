import React from 'react';
import { KpiCardsSection } from '../components/dashboard/KpiCardsSection';
import { CameraSection } from '../components/dashboard/CameraSection';
import { OverviewPanels } from '../components/overview/OverviewPanels';
import { BackendState } from '../components/common/BackendState';
import { useStore } from '../context/StoreContext';

export const OverviewDashboard: React.FC = () => {
  const { overviewData, overviewError, refreshData } = useStore();
  if (overviewError && !overviewData) {
    return <BackendState error={overviewError} onRetry={() => void refreshData()} what="The store overview" />;
  }
  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* 1. Key Store Metrics (Single Row) */}
      <KpiCardsSection />

      {/* 2. Live AI Cameras (Single Row of 4 Feeds) */}
      <CameraSection />

      {/* 3. Needs attention, checkout, shelves and visits */}
      <OverviewPanels />
    </div>
  );
};

export default OverviewDashboard;
