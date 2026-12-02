import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import type { DateRange, TimeOfDayFilter, ShopperAnalyticsData } from '../../types/retail';

interface ShopperHeaderProps {
  timeOfDay: TimeOfDayFilter;
  setTimeOfDay: (filter: TimeOfDayFilter) => void;
  shopperData: ShopperAnalyticsData | null;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export const ShopperHeader: React.FC<ShopperHeaderProps> = ({
  timeOfDay,
  setTimeOfDay,
  shopperData,
}) => {
  const { selectedStore, dateRange, setDateRange } = useStore();
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const dateOptions: { label: string; value: DateRange }[] = [
    { label: 'Today', value: 'today' },
    { label: '7D', value: 'week' },
    { label: '30D', value: 'month' },
  ];

  const timeOptions: { label: string; value: TimeOfDayFilter }[] = [
    { label: 'Full Day', value: 'all_day' },
    { label: 'Morning (08-12)', value: 'morning' },
    { label: 'Afternoon (12-17)', value: 'afternoon' },
    { label: 'Evening Peak (17-21)', value: 'evening' },
  ];

  const handleExportCSV = () => {
    if (!shopperData) return;

    const headers = ['Time Slot', 'Customer Entries', 'Customer Exits', 'Store Occupancy', 'Previous Period Entries'];
    const rows = shopperData.footfallTrend.map((row) => [
      row.time,
      row.entries,
      row.exits,
      row.occupancy,
      row.previousPeriodEntries,
    ]);

    const zoneHeaders = ['Zone ID', 'Zone Name', 'Department', 'Total Visitors', 'Current Occupancy', 'Avg Dwell (Mins)', 'Density Score (0-100)'];
    const zoneRows = shopperData.zones.map((z) => [
      z.zoneId,
      `"${z.zoneName}"`,
      `"${z.category}"`,
      z.totalVisitors,
      z.currentOccupancy,
      z.avgDwellMinutes,
      z.densityScore,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [
        `# RetailOS - Shopper Analytics Report`,
        `# Store: ${selectedStore.name} (${selectedStore.code})`,
        `# Period: ${dateRange.toUpperCase()} | Window: ${timeOfDay.toUpperCase()}`,
        `# Generated At: ${new Date().toISOString()}`,
        ``,
        `=== HOURLY FOOTFALL TRAFFIC ===`,
        headers.join(','),
        ...rows.map((r) => r.join(',')),
        ``,
        `=== STORE ZONE PERFORMANCE ===`,
        zoneHeaders.join(','),
        ...zoneRows.map((r) => r.join(',')),
      ].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `RetailOS_ShopperAnalytics_${selectedStore.code}_${dateRange}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 2500);
  };

  const segment = (active: boolean): string =>
    `min-h-9 rounded-md px-3 text-sm ${active ? 'bg-white font-medium text-slate-900 ring-1 ring-slate-300' : 'text-slate-600 hover:text-slate-900'}`;

  return (
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Date range" className="inline-flex gap-1 rounded-md bg-slate-100 p-1">
          {dateOptions.map((opt) => (
            <button key={opt.value} type="button" aria-pressed={dateRange === opt.value} onClick={() => setDateRange(opt.value)} className={segment(dateRange === opt.value)}>{opt.label}</button>
          ))}
        </div>
        <div role="group" aria-label="Time of day" className="inline-flex flex-wrap gap-1 rounded-md bg-slate-100 p-1">
          {timeOptions.map((t) => (
            <button key={t.value} type="button" aria-pressed={timeOfDay === t.value} onClick={() => setTimeOfDay(t.value)} className={segment(timeOfDay === t.value)}>{t.label}</button>
          ))}
        </div>
      </div>
      <button type="button" onClick={handleExportCSV} className="min-h-9 self-start rounded-md px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:self-auto" title="Export CSV report">
        {downloadSuccess ? 'Downloaded' : 'Export CSV'}
      </button>
    </div>
  );
};

export default ShopperHeader;
