import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { hallOfFame } from "@/lib/bounty-store";

/** GET /api/v1/bounty/hall-of-fame — reporters who chose to be listed, wallets shortened. */
export async function GET(req: Request) {
  const limited = enforceRateLimit(req, "bounty-hof", 30, 60_000);
  if (limited) return limited;
  if (!hasDatabaseUrl()) return NextResponse.json({ success: true, hallOfFame: [] });
  return NextResponse.json({ success: true, hallOfFame: await hallOfFame(getDbPool()) });
}
