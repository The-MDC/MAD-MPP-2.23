import { NextResponse } from "next/server";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { presenceBeat } from "@/lib/gambits-store";

/**
 * POST /api/v1/gambits/presence — one heartbeat a minute from a visible, focused tab. The SERVER times the beats:
 * at most one counts per 55 seconds per profile, so a faster client earns nothing extra. Pays the "time on
 * platform" and daily-login rules, and qualifies a referrer once the referee has an hour of verified activity.
 */
// LEDGER-FREE: credits GamBits through lib/gambits-store.ts (its own journal); no $MADx moves.
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "gambits-presence", 3, 60_000);
  if (isAuthResponse(auth)) return auth;
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  try {
    const beat = await presenceBeat(getDbPool(), auth.owner);
    return NextResponse.json({ success: true, ...beat });
  } catch (e) {
    console.error("gambits/presence error:", e);
    return NextResponse.json({ success: false, error: "heartbeat failed" }, { status: 500 });
  }
}
