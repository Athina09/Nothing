import { BackendState, DataNotice } from '../components/common/BackendState';
import { isAbort } from '../services/api/client';
import { useLiveRefresh } from '../services/api/realtime';
import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { apiService } from '../services/apiService';
import type { ShopperAnalyticsData, TimeOfDayFilter } from '../types/retail';
import { ShopperHeader } from '../components/shopper/ShopperHeader';
import { ShopperSummary } from '../components/shopper/ShopperSummary';
import { SecondaryMetrics } from '../components/shopper/SecondaryMetrics';
import { RecommendationRows } from '../components/shopper/RecommendationRows';
import { UnifiedShopperMap } from '../components/shopper/UnifiedShopperMap';
import { FootfallChart } from '../components/shopper/FootfallChart';
import { DepartmentDwellChart } from '../components/shopper/DepartmentDwellChart';
import { MapExplorer } from '../components/retailos/explorer/MapExplorer';
import { useExplorerData } from '../components/retailos/explorer/useExplorerData';
import { IS_DEMO_MODE } from '../services/api/config';

export const ShopperAnalytics: React.FC = () => {
  const { selectedStoreId, dateRange, setDateRange, realtimeStatus } = useStore();
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayFilter>('all_day');
  const [shopperData, setShopperData] = useState<ShopperAnalyticsData | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [selectedPathId, setSelectedPathId] = useState<string>('all');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isFullWidthMap, setIsFullWidthMap] = useState<boolean>(false);
  const explorerData = useExplorerData(selectedStoreId);

  const loadShopperData = useCallback(async () => {
    try {
      const data = await apiService.getShopperAnalytics(selectedStoreId, dateRange, timeOfDay);
      setShopperData(data);
      setLoadError(null);
    } catch (err) {
      if (!isAbort(err)) setLoadError(err);
    }
  }, [selectedStoreId, dateRange, timeOfDay]);

  useEffect(() => {
    void loadShopperData();
  }, [loadShopperData]);

  useLiveRefresh(['footfall.', 'occupancy.'], () => void loadShopperData());

  if (loadError && !shopperData) {
    return <BackendState error={loadError} onRetry={() => void loadShopperData()} what="Shopper Analytics" />;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <ShopperSummary data={shopperData} />
        <ShopperHeader timeOfDay={timeOfDay} setTimeOfDay={setTimeOfDay} shopperData={shopperData} onRefresh={() => void loadShopperData()} isRefreshing={false} />
      </div>

      {shopperData && !IS_DEMO_MODE && <DataNotice state={shopperData.dataState} note={shopperData.dataNote} />}

      {shopperData && (IS_DEMO_MODE ? (
        <UnifiedShopperMap
          topPaths={shopperData.movementPatterns.topPaths}
          zones={shopperData.zones}
          transitions={shopperData.movementPatterns.transitions}
          selectedPathId={selectedPathId}
          onSelectPathId={setSelectedPathId}
          selectedZoneId={selectedZoneId}
          onSelectZoneId={setSelectedZoneId}
          isExpandedFullWidth={isFullWidthMap}
          onToggleFullWidth={() => setIsFullWidthMap(!isFullWidthMap)}
        />
      ) : (
        <MapExplorer
          storeId={selectedStoreId}
          zones={explorerData.zones.length ? explorerData.zones : shopperData.zones}
          shelves={explorerData.shelves}
          counters={[]}
          connected={realtimeStatus === 'live'}
          initialLayer="occupancy"
          dataAvailable={shopperData.dataState !== 'unavailable'}
          externalSelectedId={selectedZoneId}
          onSelectionChange={(sel) => setSelectedZoneId(sel?.zoneId ?? null)}
        />
      ))}

      {shopperData && <SecondaryMetrics data={shopperData} />}

      {shopperData && <RecommendationRows insights={shopperData.insights} onShowZone={setSelectedZoneId} />}

      {shopperData && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <FootfallChart data={shopperData} dateRange={dateRange} setDateRange={setDateRange} />
          <DepartmentDwellChart dwellData={shopperData.dwellAnalytics} selectedZoneId={selectedZoneId} onSelectZone={setSelectedZoneId} />
        </div>
      )}
    </div>
  );
};

export default ShopperAnalytics;
