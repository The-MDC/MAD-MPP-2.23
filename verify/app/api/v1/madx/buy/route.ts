import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { buy } from "@/lib/madx-web2";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";

/**
 * POST /api/v1/madx/buy { amount } — PLACEHOLDER beta purchase for the signed-in wallet.
 * Mints beta credits instantly (no real payment) against the shared cap. Clearly labelled
 * beta in the UI; real fiat/on-ramp checkout is a later integration.
 *
 * OFF unless MADX_PLACEHOLDER_BUY=1. With it on, any signed-in wallet could mint 100k per call against the shared
 * supply cap, and wallets are free, so the cap (which paid GamBits swaps, the welcome grant and staking claims also
 * draw on) could be used up for nothing. No UI calls this route today.
 */
export async function POST(req: Request) {
  if (process.env.MADX_PLACEHOLDER_BUY !== "1") {
    return NextResponse.json({ success: false, error: "placeholder purchase is disabled" }, { status: 404 });
  }
  const auth = requireMadxRouteAuth(req, "madx-buy", 10, 60_000);
  if (isAuthResponse(auth)) return auth;

  if (!hasDatabaseUrl()) {
    return NextResponse.json({ success: false, error: "MADx credits need DATABASE_URL" }, { status: 503 });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ success: false, error: "positive amount required" }, { status: 400 });
    }
    const { account, minted } = await buy(getDbPool(), auth.owner, amount);
    return NextResponse.json({ success: true, account, minted, note: minted ? "beta placeholder purchase" : "supply cap reached" });
  } catch (e) {
    console.error("madx/buy error:", e);
    return NextResponse.json({ success: false, error: "failed" }, { status: 500 });
  }
}
