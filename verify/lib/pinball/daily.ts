/**
 * Table of the Day: the same table for everyone on a UTC day, so scores compare
 * fairly. The design also renames the day's targets after one satirised headline,
 * picked by an editor and run once through POST /api/v1/satire/roast with human
 * review when it asks for it. That editorial step is not built; until it is, the
 * daily table carries its usual fictional cast.
 */
import type { TableId } from "./tables";

/** The rotation. The tutorial table is never the daily table. */
export const DAILY_ROTATION: TableId[] = ["lounge", "alley", "forest"];

export interface DailyTable {
  tableId: TableId;
  /** Days since 1970-01-01 UTC. */
  dayNumber: number;
  /** YYYY-MM-DD, UTC. */
  dateKey: string;
}

export function dailyTable(at: Date = new Date()): DailyTable {
  const dayNumber = Math.floor(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()) / 86_400_000);
  const tableId = DAILY_ROTATION[((dayNumber % DAILY_ROTATION.length) + DAILY_ROTATION.length) % DAILY_ROTATION.length];
  return { tableId, dayNumber, dateKey: at.toISOString().slice(0, 10) };
}
