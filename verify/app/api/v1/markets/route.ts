import { NextResponse } from "next/server";
import { earnQuietly } from "@/lib/gambits-store";
import { getDbPool } from "@/lib/db";
import { withRouteGuard } from "@/lib/with-route-guard";
import { createMarket, listMarkets, type Market, type MarketStatus } from "@/lib/markets";
import { hasDatabaseUrl } from "@/lib/database-url";

const STATUSES: MarketStatus[] = ["open", "resolving", "resolved", "disputed"];

interface CreateBody {
  id?: unknown;
  title?: unknown;
  category?: unknown;
  description?: unknown;
  creatorWallet?: unknown;
  yesOdds?: unknown;
  noOdds?: unknown;
}

/** GET /api/v1/markets?status=&limit= — list prediction markets (Part W). */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const statusRaw = params.get("status");
  const status = statusRaw && (STATUSES as string[]).includes(statusRaw) ? (statusRaw as MarketStatus) : undefined;
  const limit = Math.max(1, Math.min(100, Math.floor(Number(params.get("limit")) || 50)));

  const empty: Market[] = [];
  if (!hasDatabaseUrl()) {
    return NextResponse.json({ success: true, markets: empty, source: "demo" });
  }
  try {
    const pool = getDbPool();
    const markets = await listMarkets(pool, status, limit);
    return NextResponse.json({ success: true, markets, source: "live" });
  } catch (e) {
    console.error("markets GET error:", e);
    return NextResponse.json({ success: true, markets: empty, source: "demo" });
  }
}

/** POST /api/v1/markets — create a prediction market (Part W). 503 without DB. */
/**
 * Creating a market is now SIGNED-IN ONLY. It previously sat behind a rate
 * limit alone, so any anonymous caller could write rows into `markets` — and
 * those rows are not inert: /api/v1/markets/proposals and the market decks
 * read them, so an unauthenticated writer chose what the platform offered.
 * There is no client caller for this POST; markets-panel only reads.
 */
export const POST = withRouteGuard(
  { mode: "session", bucket: "markets-create", limit: 20, windowMs: 60_000 },
  async (req, { owner }) => {

  const body = (await req.json().catch(() => null)) as CreateBody | null;
  if (!body || typeof body.title !== "string" || body.title.trim() === "") {
    return NextResponse.json({ success: false, error: "title required" }, { status: 400 });
  }
  if (!hasDatabaseUrl()) {
    return NextResponse.json({ success: false, error: "markets need DATABASE_URL" }, { status: 503 });
  }

  const id =
    typeof body.id === "string" && body.id.trim()
      ? body.id.trim()
      : `mkt_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const clampOdds = (v: unknown, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 1 ? Math.min(100, n) : d;
  };

  try {
    const pool = getDbPool();
    const market = await createMarket(pool, {
      id,
      title: body.title.trim(),
      category: typeof body.category === "string" ? body.category : "general",
      description: typeof body.description === "string" ? body.description : null,
      // The creator is whoever is signed in. It used to be read from the request body, so any signed-in caller
      // could credit a market to someone else's wallet: that inflates the creator ladder's traction count, which
      // decides creator shares and (since the GamBits economy) purchase eligibility by tier.
      creatorWallet: owner,
      yesOdds: clampOdds(body.yesOdds, 2.0),
      noOdds: clampOdds(body.noOdds, 2.0),
    });
    earnQuietly(pool, { wallet: owner, rule: "market_created", idemKey: id });
    return NextResponse.json({ success: true, market });
  } catch (e) {
    console.error("markets POST error:", e);
    return NextResponse.json({ success: false, error: "create failed" }, { status: 500 });
  }
  },
);
