import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { withRouteGuard } from "@/lib/with-route-guard";
import {
  createShieldOptIn,
  calculateShieldReturnWindow,
  type ShieldTier,
} from "@/lib/gambit-game-math";
import { chargeAndInsertShieldPosition } from "@/lib/shield";
import { hasDatabaseUrl } from "@/lib/database-url";

interface OptInBody {
  stake?: unknown;
  tier?: unknown;
  premiumTier?: unknown;
  requestWhaleTier?: unknown;
  positionRef?: unknown;
}

/** What the server knows about a wallet's whale eligibility today: nothing. */
const UNMEASURED = { lifetimeVolume: 0, accountAgeDays: 0, trustScore: 0, goldenHandCardsStaked: 0 };

/**
 * POST /api/v1/shield/opt-in — open a Shield position (Part P, P-3).
 * Computes the opt-in via the canonical `createShieldOptIn` and persists it.
 *
 * VALUE NOW MOVES HERE. This comment used to read "No real value moves here —
 * the $MADx premium charge + vault deposit is the on-chain Phase-3 slice", and
 * that was accurate about the charge and wrong about the consequence: the route
 * still wrote `premium_paid`, so the table asserted a premium had been paid by a
 * wallet whose balance had never moved. The web2 premium leg is charged as of
 * T1; the on-chain vault deposit remains the Phase-3 slice.
 *
 * Degrades to a non-persisted echo when `DATABASE_URL` is absent so the flow
 * never hard-fails in a demo build — and because nothing is charged on that
 * path either, the echo stays honest.
 *
 * The wallet comes from the SESSION. It was previously read from the request
 * body behind a rate limit alone, so an anonymous caller could open a Shield
 * position — a financial instrument with a premium, a tier and a return window
 * — against any address they cared to name. Nothing about a stake figure is
 * meaningful if the party it is recorded against is caller-supplied.
 */
export const POST = withRouteGuard(
  { mode: "session", bucket: "shield-optin", limit: 20, windowMs: 60_000 },
  async (req, { owner }) => {
  const body = (await req.json().catch(() => null)) as OptInBody | null;
  if (!body) {
    return NextResponse.json({ success: false, error: "invalid JSON" }, { status: 400 });
  }

  const wallet = owner;

  const stake = Number(body.stake);
  if (!Number.isFinite(stake) || stake <= 0) {
    return NextResponse.json(
      { success: false, error: "stake must be a positive number" },
      { status: 400 },
    );
  }

  // The whale tier needs lifetime volume, account age, a trust score and staked cards, and nothing on the server
  // measures all four. They used to be read from the request, so any caller could grant themself the tier.
  if (body.tier === "whale" || body.requestWhaleTier) {
    return NextResponse.json({ success: false, error: "the whale tier is not open yet" }, { status: 403 });
  }
  const tier: ShieldTier = body.tier === "shielded" ? "shielded" : "standard";
  const premiumTier = Math.min(1, Math.max(0, Number(body.premiumTier) || 0));

  const info = createShieldOptIn(stake, tier, premiumTier, UNMEASURED, false);
  if (!info) {
    return NextResponse.json({ success: false, error: "opt-in refused" }, { status: 403 });
  }

  if (!hasDatabaseUrl()) {
    return NextResponse.json({ success: true, persisted: false, info });
  }

  try {
    const pool = getDbPool();

    // THE PREMIUM IS NOW ACTUALLY CHARGED. This route used to write
    // `premium_paid` without debiting anything, so the column recorded a payment
    // that had never happened — and every payout and revenue figure derived from
    // it was counting money nobody had paid. The amount is still §5's
    // (`createShieldOptIn` → `shieldPremium`, clamped to [2%, 4%] of stake);
    // the charge and the row now land in one transaction or neither does.
    const position = await chargeAndInsertShieldPosition(pool, {
      walletAddress: wallet,
      positionRef: typeof body.positionRef === "string" ? body.positionRef : null,
      tier,
      premiumTier: info.premiumTier,
      stakeAmount: stake,
      premiumPaid: info.premiumPaid,
      status: info.status,
      stakedAt: info.stakedAt,
      returnWindowHours: calculateShieldReturnWindow(stake),
    });

    if (position === "insufficient-balance") {
      // 402, not 400: the request was well-formed and the opt-in was eligible —
      // the wallet simply cannot cover the premium §5 priced.
      return NextResponse.json(
        {
          success: false,
          persisted: false,
          error: "insufficient $MADx balance for the Shield premium",
          premiumDue: info.premiumPaid,
        },
        { status: 402 },
      );
    }

    return NextResponse.json({
      success: true,
      persisted: true,
      position,
      premiumCharged: info.premiumPaid,
    });
  } catch (e) {
    console.error("shield/opt-in error:", e);
    // 500 rather than `success: true` — see the same correction in
    // cards/collect. A failed write must not read as a completed opt-in.
    return NextResponse.json(
      { success: false, persisted: false, error: "could not record opt-in" },
      { status: 500 },
    );
  }
  },
);
