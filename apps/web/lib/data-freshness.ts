export const DATA_STALE_AFTER_MS = 2 * 60 * 60 * 1000;

export function isTimestampStale(timestamp: string | null | undefined, now: number): boolean {
  if (!timestamp) {
    return false;
  }
  const timestampMs = Date.parse(timestamp);
  return Number.isFinite(timestampMs) && now - timestampMs > DATA_STALE_AFTER_MS;
}
