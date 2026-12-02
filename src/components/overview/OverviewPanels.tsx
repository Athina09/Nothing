import React from 'react';
import { useStore } from '../../context/StoreContext';
import { AttentionPanel } from './AttentionPanel';
import { CheckoutPanel } from './CheckoutPanel';
import { ShelvesPanel } from './ShelvesPanel';
import { VisitsPanel } from './VisitsPanel';

/**
 * Left column (60%): needs attention, then visits. Right column (40%): checkout, then shelves. The columns are independent, so no panel is stretched
 * to match another. On small screens the order is attention, checkout, shelves, visits.
 */
export const OverviewPanels: React.FC = () => {
  const { overviewData, alerts, acknowledgeAlert, resolveAlert } = useStore();
  if (!overviewData) return null;
  const f = overviewData.freshness;
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[3fr_2fr] lg:items-start" data-testid="overview-panels">
      <div className="contents lg:flex lg:flex-col lg:gap-6">
        <div className="order-1 lg:order-none"><AttentionPanel shelves={overviewData.shelves} queues={overviewData.queues} alerts={alerts} onAcknowledge={acknowledgeAlert} onResolve={resolveAlert} /></div>
        <div className="order-4 lg:order-none"><VisitsPanel hourly={overviewData.analytics.hourlyTraffic} changePercentage={overviewData.metrics.footfallChangePercentage} freshness={f?.footfall} /></div>
      </div>
      <div className="contents lg:flex lg:flex-col lg:gap-6">
        <div className="order-2 lg:order-none"><CheckoutPanel queues={overviewData.queues} freshness={f?.queues} /></div>
        <div className="order-3 lg:order-none"><ShelvesPanel shelves={overviewData.shelves} freshness={f?.shelves} /></div>
      </div>
    </div>
  );
};
