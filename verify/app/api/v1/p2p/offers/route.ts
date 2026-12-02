import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { getPauseState } from "@/lib/registrar-queue";
import { createOffer, myOffers, openOffers } from "@/lib/p2p-store";
import { P2P_ACCEPT_WINDOW_H, P2P_MAX_STAKE, P2P_MIN_STAKE } from "@/lib/gambits/economy";

/** GET /api/v1/p2p/offers — open challenges anyone can take, and (signed in) your own. */
export async function GET(req: Request) {
  const limited = enforceRateLimit(req, "p2p-read", 60, 60_000);
  if (limited) return limited;
  const rules = { feeBps: 188, acceptWindowHours: P2P_ACCEPT_WINDOW_H, minStake: P2P_MIN_STAKE, maxStake: P2P_MAX_STAKE };
  if (!hasDatabaseUrl()) return NextResponse.json({ success: true, open: [], mine: [], rules });
  const pool = getDbPool();
  const session = getSessionFromRequest(req);
  const [open, mine] = await Promise.all([openOffers(pool), session ? myOffers(pool, session.address) : Promise.resolve([])]);
  return NextResponse.json({ success: true, open, mine, rules }, { headers: { "cache-control": "no-store" } });
}

/**
 * POST /api/v1/p2p/offers { marketId, side, stake, taker? } — challenge someone (or anyone, with no taker) on a
 * market's outcome. Your stake is escrowed through the $MADx ledger at once; the winner takes both stakes less the
 * platform's 1.88% rake on the pot.
 */
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "p2p-create", 10, 60_000);
  if (isAuthResponse(auth)) return auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ success: false, error: "invalid JSON" }, { status: 400 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "P2P needs DATABASE_URL" }, { status: 503 });
  try {
    const pool = getDbPool();
    const pause = await getPauseState(pool);
    if (pause.paused) return NextResponse.json({ success: false, error: "trading is halted", reason: pause.reason }, { status: 503 });
    const r = await createOffer(pool, {
      maker: auth.owner,
      taker: typeof body.taker === "string" && body.taker ? body.taker : null,
      marketId: body.marketId,
      side: body.side,
      stake: body.stake,
    });
    if (r.status === "refused") return NextResponse.json({ success: false, error: r.reason }, { status: r.reason === "insufficient-balance" ? 402 : 400 });
    if (r.status === "not-found") return NextResponse.json({ success: false, error: "unknown" }, { status: 404 });
    return NextResponse.json({ success: true, offer: r.offer });
  } catch (e) {
    console.error("p2p/offers error:", e);
    return NextResponse.json({ success: false, error: "could not create the challenge" }, { status: 500 });
  }
}
