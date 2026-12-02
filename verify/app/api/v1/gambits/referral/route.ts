import { NextResponse } from "next/server";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { claimReferral } from "@/lib/gambits-store";
import { isWallet } from "@/lib/gambits/economy";

/** POST /api/v1/gambits/referral { referrer } — name who referred you, within 24 hours of first signing in. */
// LEDGER-FREE: records a referral; the referrer's fixed bonus is paid later in GamBits, never $MADx.
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "gambits-referral", 5, 60_000);
  if (isAuthResponse(auth)) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!isWallet(body.referrer)) return NextResponse.json({ success: false, error: "referrer must be a wallet address" }, { status: 400 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  const result = await claimReferral(getDbPool(), auth.owner, String(body.referrer));
  return NextResponse.json({ success: result === "recorded", result }, { status: result === "recorded" ? 200 : 409 });
}
