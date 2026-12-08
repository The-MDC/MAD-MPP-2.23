import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { creatorSpec } from "@/lib/creator-market";
import { earnQuietly } from "@/lib/gambits-store";
import { getDbPool } from "@/lib/db";
import { withRouteGuard } from "@/lib/with-route-guard";
import { getMarket, listMarkets, logAudit, type Market, type MarketStatus } from "@/lib/markets";
import { createMarketWithSpec } from "@/lib/resolution-store";
import { hasDatabaseUrl } from "@/lib/database-url";

const STATUSES: MarketStatus[] = ["open", "resolving", "resolved", "disputed", "cancelled"];

interface CreateBody {
  title?: unknown;
  category?: unknown;
  description?: unknown;
  closesOn?: unknown;
  sources?: unknown;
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

/**
 * POST /api/v1/markets { title, closesOn, sources: [url, url] } — signed-in only. 503 without DB.
 *
 * Every market is written together with the rule that settles it (migration 0027 refuses one without).
 * The id and the creator come from the server, never the body: a caller could otherwise collide with an
 * existing market, or credit one to another wallet and inflate that wallet's creator ladder.
 */
export const POST = withRouteGuard(
  { mode: "session", bucket: "markets-create", limit: 20, windowMs: 60_000 },
  async (req, { owner }) => {

  const body = (await req.json().catch(() => null)) as CreateBody | null;
  if (!body || typeof body.title !== "string" || body.title.trim() === "") {
    return NextResponse.json({ success: false, error: "title required" }, { status: 400 });
  }
  const title = body.title.trim();
  const rule = creatorSpec({ question: title, closesOn: body.closesOn, sources: body.sources });
  if (!rule.ok) return NextResponse.json({ success: false, error: rule.error }, { status: 400 });
  if (!hasDatabaseUrl()) {
    return NextResponse.json({ success: false, error: "markets need DATABASE_URL" }, { status: 503 });
  }

  const id = `mkt_${randomUUID()}`;
  const clampOdds = (v: unknown, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 1 ? Math.min(100, n) : d;
  };

  try {
    const pool = getDbPool();
    await createMarketWithSpec(pool, {
      id,
      title,
      category: typeof body.category === "string" ? body.category.slice(0, 40) : "general",
      description: typeof body.description === "string" ? body.description.slice(0, 2000) : null,
      creatorWallet: owner,
      yesOdds: clampOdds(body.yesOdds, 2.0),
      noOdds: clampOdds(body.noOdds, 2.0),
      spec: rule.spec,
    });
    await logAudit(pool, "market", id, "create", { title }, owner);
    earnQuietly(pool, { wallet: owner, rule: "market_created", idemKey: id });
    return NextResponse.json({ success: true, market: await getMarket(pool, id) });
  } catch (e) {
    console.error("markets POST error:", e);
    return NextResponse.json({ success: false, error: "create failed" }, { status: 500 });
  }
  },
);
