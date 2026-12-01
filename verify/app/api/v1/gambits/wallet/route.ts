import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { monthUsage, profileTier, readSettings, walletSummary } from "@/lib/gambits-store";
import { EARN_RULES, DAILY_ACTIVITY_CAP } from "@/lib/gambits/earn-rules";
import {
  GAMBITS_PER_USD,
  PURCHASE_DISCLAIMER,
  PURCHASE_DISCLAIMER_VERSION,
  PURCHASE_MAX_PER_MONTH,
  PURCHASE_MAX_USD_CENTS_PER_MONTH,
  SWAP_MIN_GAMBITS,
  SWAP_STEP_GAMBITS,
  disclaimerHash,
} from "@/lib/gambits/economy";

/**
 * GET /api/v1/gambits/wallet — the signed-in profile's GamBits counter, traceable entry by entry (each line carries
 * its journal entry id and chain hash), plus what the platform has switched on and the published rules.
 */
export async function GET(req: Request) {
  const limited = enforceRateLimit(req, "gambits-wallet", 60, 60_000);
  if (limited) return limited;
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  const rules = Object.values(EARN_RULES).map((r) => ({ id: r.id, label: r.label, source: r.source, amount: r.amount, perDay: r.perDay, once: r.once, wired: r.wired }));
  const published = {
    rate: { gamBitsPerUsd: GAMBITS_PER_USD, note: "100,000 GamBits = $10 worth of $MADx" },
    dailyActivityCap: DAILY_ACTIVITY_CAP,
    swap: { min: SWAP_MIN_GAMBITS, step: SWAP_STEP_GAMBITS },
    purchases: { maxPerMonth: PURCHASE_MAX_PER_MONTH, maxUsdPerMonth: PURCHASE_MAX_USD_CENTS_PER_MONTH / 100, creditedPercent: 50 },
    disclaimer: { version: PURCHASE_DISCLAIMER_VERSION, hash: disclaimerHash(), text: PURCHASE_DISCLAIMER },
    rules,
  };
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL", published }, { status: 503 });
  try {
    const pool = getDbPool();
    const [wallet, settings, usage, tier] = await Promise.all([
      walletSummary(pool, session.address),
      readSettings(pool),
      monthUsage(pool, session.address),
      profileTier(pool, session.address),
    ]);
    return NextResponse.json(
      {
        success: true,
        wallet,
        tier,
        switches: {
          earning: settings.earningEnabled,
          swaps: settings.swapsEnabled && settings.madxUsdPrice !== null,
          purchases: settings.purchasesEnabled && settings.purchaseTiers.includes(tier),
          madxUsdPrice: settings.madxUsdPrice,
          madxPriceSetAt: settings.madxPriceSetAt,
        },
        purchasesThisMonth: { count: usage.count, usd: usage.usdCents / 100 },
        published,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    console.error("gambits/wallet error:", e);
    return NextResponse.json({ success: false, error: "could not read your GamBits" }, { status: 500 });
  }
}
