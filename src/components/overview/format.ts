/** Wait target shown against every counter (minutes). */
export const TARGET_WAIT_MINUTES = 4;

/** "cnt-02", "POS02", "Counter 2 (Standard Billing)" and "Q02" are the same counter: show "Counter 2". The technical id stays in details. */
export function counterDisplayName(counterName: string, counterId?: string): string {
  const digits = /(\d+)/.exec(counterName.split(' (')[0])?.[1] ?? /(\d+)/.exec(counterId ?? '')?.[1];
  return digits ? `Counter ${Number(digits)}` : counterName.split(' (')[0];
}

export function ageLabel(seconds: number | null): string {
  if (seconds === null) return 'never';
  if (seconds < 60) return `${seconds} s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} hr ago`;
  return `${Math.round(seconds / 86400)} days ago`;
}
