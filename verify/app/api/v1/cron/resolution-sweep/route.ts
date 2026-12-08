import { NextResponse } from "next/server";
import { requireBearerSecret } from "@/lib/bearer-secret";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sweepDue } from "@/lib/resolution-store";

/**
 * POST /api/v1/cron/resolution-sweep — once a day: close the markets whose time has passed, and cancel the ones
 * nobody resolved by deadline + fallback_after, returning every stake. Safe to run any number of times.
 */
export async function POST(req: Request) {
  const auth = requireBearerSecret(req, "CRON_SECRET");
  if (auth) return auth;

  const limited = enforceRateLimit(req, "resolution-sweep", 12, 60_000);
  if (limited) return limited;

  if (!hasDatabaseUrl()) {
    return NextResponse.json({ success: false, error: "the sweep needs DATABASE_URL" }, { status: 503 });
  }

  try {
    return NextResponse.json({ success: true, ...(await sweepDue(getDbPool())) });
  } catch (e) {
    console.error("resolution sweep error:", e);
    return NextResponse.json({ success: false, error: "sweep failed" }, { status: 500 });
  }
}

// Vercel Cron invokes with GET. The handler reads only headers, never a body.
export { POST as GET };
