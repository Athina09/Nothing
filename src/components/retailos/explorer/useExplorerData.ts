import { useCallback, useEffect, useState } from 'react';
import { isAbort } from '../../../services/api/client';
import { IS_DEMO_MODE } from '../../../services/api/config';
import { useLiveRefresh } from '../../../services/api/realtime';
import { apiService } from '../../../services/apiService';
import type { ShelfDetail, ZoneMetrics } from '../../../types/retail';

export interface ExplorerData {
  zones: ZoneMetrics[];
  shelves: ShelfDetail[];
  /** False until at least one zone reports an occupancy reading. */
  available: boolean;
}

/** Zone metrics (occupancy, dwell) and shelf conditions for the map layers; refreshed from the live event feed. */
export function useExplorerData(storeId: string): ExplorerData {
  const [zones, setZones] = useState<ZoneMetrics[]>([]);
  const [shelves, setShelves] = useState<ShelfDetail[]>([]);

  const load = useCallback(async () => {
    if (IS_DEMO_MODE) return;
    try {
      const [analytics, shelfList] = await Promise.all([apiService.getShopperAnalytics(storeId, 'today', 'all_day'), apiService.getInventoryShelves(storeId)]);
      setZones(analytics.zones);
      setShelves(shelfList);
    } catch (err) {
      if (!isAbort(err)) { setZones([]); setShelves([]); }
    }
  }, [storeId]);

  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(['footfall.', 'occupancy.', 'shelf.', 'inventory.', 'TELEMETRY_UPDATED'], () => void load());

  return { zones, shelves, available: zones.some((z) => z.currentOccupancy !== null) || shelves.length > 0 };
}
