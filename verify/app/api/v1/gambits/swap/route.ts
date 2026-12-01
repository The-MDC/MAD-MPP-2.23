import { NextResponse } from "next/server";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { swapToMadx } from "@/lib/gambits-store";
import { isFreshSession, REAUTH_REQUIRED } from "@/lib/step-up";

const STATUS: Record<string, number> = {
  "bad-amount": 400,
  "below-minimum": 400,
  "not-a-whole-step": 400,
  "not-enough-settled": 409,
  "swaps-off": 503,
  "no-price": 503,
  "stale-price": 503,
  "madx-cap-reached": 409,
  "vault-locked": 503,
  killed: 503,
};

/**
 * POST /api/v1/gambits/swap { gamBits } — trade settled GamBits for $10 of $MADx per 100,000, at the admin-set
 * $MADx price, through the platform's own swap. The GamBits go back to the reserve vault; the $MADx is credited
 * through the one ledger, in the same transaction. Needs a session signed in within 15 minutes.
 */
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "gambits-swap", 5, 60_000);
  if (isAuthResponse(auth)) return auth;
  if (!isFreshSession(auth.session)) return NextResponse.json(REAUTH_REQUIRED, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const gamBits = Number(body.gamBits);
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  try {
    const r = await swapToMadx(getDbPool(), { wallet: auth.owner, gamBits });
    if (r.status === "refused") return NextResponse.json({ success: false, error: r.reason }, { status: STATUS[r.reason] ?? 400 });
    return NextResponse.json({ success: true, ...r });
  } catch (e) {
    console.error("gambits/swap error:", e);
    return NextResponse.json({ success: false, error: "swap failed" }, { status: 500 });
  }
}
