import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { createPurchase, listPurchases, monthUsage } from "@/lib/gambits-store";
import { isFreshSession, REAUTH_REQUIRED } from "@/lib/step-up";

/** GET /api/v1/gambits/purchases — your purchases and this month's usage. */
export async function GET(req: Request) {
  const limited = enforceRateLimit(req, "gambits-purchases-read", 30, 60_000);
  if (limited) return limited;
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  const pool = getDbPool();
  const [purchases, usage] = await Promise.all([listPurchases(pool, session.address), monthUsage(pool, session.address)]);
  return NextResponse.json({ success: true, purchases, thisMonth: { count: usage.count, usd: usage.usdCents / 100 } }, { headers: { "cache-control": "no-store" } });
}

/**
 * POST /api/v1/gambits/purchases { usd, disclaimer: { version, hash } } — open a purchase. Credited only when the
 * payment provider confirms it (purchases/webhook), at 50% of face value. Refused unless purchases are on for the
 * whole platform AND for your tier, you are in an allowed country (US), you accepted the current disclaimer, and it
 * keeps you within 3 purchases and $500 this calendar month. Needs a session signed in within 15 minutes.
 */
// LEDGER-FREE: records a fiat purchase intent for GamBits; no $MADx moves.
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "gambits-purchase", 5, 60_000);
  if (isAuthResponse(auth)) return auth;
  if (!isFreshSession(auth.session)) return NextResponse.json(REAUTH_REQUIRED, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const usd = Number(body.usd);
  const usdCents = Number.isFinite(usd) ? Math.round(usd * 100) : NaN;
  const d = (body.disclaimer ?? {}) as Record<string, unknown>;
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  const country = req.headers.get("x-vercel-ip-country") ?? (process.env.NODE_ENV === "production" ? null : "US");
  try {
    const r = await createPurchase(getDbPool(), { wallet: auth.owner, usdCents, country, accepted: { version: d.version, hash: d.hash } });
    if (r.status === "refused") return NextResponse.json({ success: false, error: r.reason }, { status: r.reason === "purchases-off" ? 503 : 403 });
    return NextResponse.json({ success: true, ...r, next: "Complete payment with the provider; GamBits are credited when it confirms." });
  } catch (e) {
    console.error("gambits/purchases error:", e);
    return NextResponse.json({ success: false, error: "purchase failed" }, { status: 500 });
  }
}
