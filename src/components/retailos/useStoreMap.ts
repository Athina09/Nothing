import { useEffect, useState } from 'react';
import { customerApi } from '../../services/customer/api';
import type { StoreMapData } from '../../services/customer/types';

export interface StoreMapState {
  map: StoreMapData | null;
  failed: boolean;
}

const CACHE_MS = 20_000;
const inflight = new Map<string, { at: number; promise: Promise<StoreMapData> }>();

/** One request is shared by every view of the same store (2D map, 3D scene) for a short time. */
function loadMap(storeId: string): Promise<StoreMapData> {
  const hit = inflight.get(storeId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.promise;
  const promise = customerApi.map(storeId).then((m) => m.data);
  inflight.set(storeId, { at: Date.now(), promise });
  promise.catch(() => inflight.delete(storeId));
  return promise;
}

/** The persisted floor plan (sections, shelf placements, walkways) shared by the 2D map and the 3D view. */
export function useStoreMap(storeId: string): StoreMapState {
  const [state, setState] = useState<StoreMapState>({ map: null, failed: false });

  useEffect(() => {
    let cancelled = false;
    setState({ map: null, failed: false });
    loadMap(storeId)
      .then((map) => { if (!cancelled) setState({ map, failed: false }); })
      .catch(() => { if (!cancelled) setState({ map: null, failed: true }); });
    return () => { cancelled = true; };
  }, [storeId]);

  return state;
}
