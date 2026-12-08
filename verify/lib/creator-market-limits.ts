/** Bounds for a creator-made market. Safe to import from a client component (no node:crypto). */
export const CREATOR_MARKET = {
  QUESTION_MIN: 20,
  QUESTION_MAX: 300,
  /** The spec refuses a close under 30 days away; one spare day keeps "today + this" valid all day. */
  MIN_DAYS: 31,
  MAX_DAYS: 365,
  /** Days after the close by which the result has to be reported. */
  RESULT_WINDOW_DAYS: 7,
} as const;

/** The date `days` from now as YYYY-MM-DD (UTC), the format of a date input. */
export function isoDayFromNow(days: number, now: Date = new Date()): string {
  return new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}
