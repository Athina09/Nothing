export interface Queue3DCounter {
  /** "POS01" - matched to its Q0n queue zone by trailing digits. */
  counterName: string;
  waiting: number | null;
  waitMinutes: number | null;
  status: string;
  congestion: 'optimal' | 'moderate' | 'high' | 'critical';
  onSelect?: () => void;
}

export const CONGESTION_COLOR: Record<Queue3DCounter['congestion'], string> = {
  optimal: '#22C55E', moderate: '#F59E0B', high: '#F97316', critical: '#EF4444',
};
export const CLOSED_COLOR = '#94A3B8';
export const SELECTED_COLOR = '#2563EB';
