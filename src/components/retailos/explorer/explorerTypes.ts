export type Layer = 'occupancy' | 'dwell' | 'inventory' | 'queues';
export type ExplorerTab = '2d' | '3d' | 'camera';
export type StockLevel = 'healthy' | 'low' | 'empty' | 'unknown';

export const LAYERS: ReadonlyArray<{ id: Layer; label: string }> = [
  { id: 'occupancy', label: 'Occupancy' },
  { id: 'dwell', label: 'Dwell' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'queues', label: 'Queues' },
];

export const TABS: ReadonlyArray<{ id: ExplorerTab; label: string }> = [
  { id: '2d', label: '2D Map' },
  { id: '3d', label: '3D Store' },
  { id: 'camera', label: 'Camera' },
];

export const STOCK_LABEL: Record<StockLevel, string> = { healthy: 'Healthy', low: 'Low stock', empty: 'Empty', unknown: 'No reading' };
export const STOCK_FILL: Record<StockLevel, string> = { healthy: '#DCFCE7', low: '#FEF3C7', empty: '#FEE2E2', unknown: '#F1F5F9' };
export const STOCK_RANK: Record<StockLevel, number> = { unknown: 0, healthy: 1, low: 2, empty: 3 };

export interface DetailRow { label: string; value: string }
export interface DetailShelf { id: string; code: string; status: string }

/** Everything the details panel shows for the selected location. */
export interface LocationDetailModel {
  id: string;
  title: string;
  subtitle: string;
  rows: readonly DetailRow[];
  shelves: readonly DetailShelf[];
  /** Present for checkout counters: opens the existing counter details. */
  counterName?: string;
}
