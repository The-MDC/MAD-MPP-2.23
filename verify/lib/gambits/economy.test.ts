import { describe, expect, it } from "vitest";
import {
  ALL_TIERS,
  GAMBITS_PER_USD,
  GAMBITS_RESERVE,
  PRICE_MAX_AGE_HOURS,
  PURCHASE_DISCLAIMER,
  PURCHASE_DISCLAIMER_VERSION,
  PURCHASE_MAX_PER_MONTH,
  PURCHASE_MAX_USD_CENTS_PER_MONTH,
  P2P_MAX_STAKE,
  allowedCountries,
  disclaimerHash,
  isWallet,
  monthKey,
  p2pOfferProblem,
  p2pSettlement,
  purchaseProblem,
  purchaseQuote,
  swapQuote,
  usdForGamBits,
  walletAccount,
  type PurchaseCheck,
} from "@/lib/gambits/economy";
import { PLATFORM } from "@/lib/gambit-game-math";

const W = "0x1234567890123456789012345678901234567890";
const NOW = new Date("2026-12-01T12:00:00Z");

describe("founder's numbers", () => {
  it("holds 10 billion GamBits in reserve and prices 100,000 GamBits at $10", () => {
    expect(GAMBITS_RESERVE).toBe(10_000_000_000);
    expect(GAMBITS_PER_USD).toBe(10_000);
    expect(usdForGamBits(100_000)).toBe(10);
    expect(usdForGamBits(1_000_000)).toBe(100);
  });

  it("names wallets the way the journal does", () => {
    expect(walletAccount(`  ${W.toUpperCase().replace("0X", "0x")} `)).toBe(`wallet:${W}`);
    expect(isWallet(W)).toBe(true);
    expect(isWallet("0x123")).toBe(false);
    expect(isWallet(null)).toBe(false);
  });
});

describe("swap: GamBits to $MADx", () => {
  it("gives $10 of $MADx per 100,000 at the admin price, rounding down", () => {
    expect(swapQuote(100_000, 0.5, NOW, NOW)).toEqual({ gamBits: 100_000, usd: 10, madx: 20, madxUsdPrice: 0.5 });
    expect(swapQuote(250_000, 3, NOW, NOW)).toMatchObject({ usd: 25, madx: 8.333333 }); // 8.3333333... rounds down
    expect(swapQuote(100_000, 1, NOW, NOW)).toMatchObject({ madx: 10 });
  });

  it("refuses every bad input with its reason", () => {
    expect(swapQuote(0, 1, NOW, NOW)).toBe("bad-amount");
    expect(swapQuote(1.5, 1, NOW, NOW)).toBe("bad-amount");
    expect(swapQuote(90_000, 1, NOW, NOW)).toBe("below-minimum");
    expect(swapQuote(105_000, 1, NOW, NOW)).toBe("not-a-whole-step");
    expect(swapQuote(100_000, null, null, NOW)).toBe("no-price");
    expect(swapQuote(100_000, 0, NOW, NOW)).toBe("no-price");
    expect(swapQuote(100_000, 1, null, NOW)).toBe("stale-price");
    const old = new Date(NOW.getTime() - (PRICE_MAX_AGE_HOURS * 3_600_000 + 1));
    expect(swapQuote(100_000, 1, old, NOW)).toBe("stale-price");
  });
});

describe("purchases", () => {
  const base: PurchaseCheck = {
    usdCents: 1_000,
    purchasesEnabled: true,
    enabledTiers: ["user"],
    tier: "user",
    country: "US",
    allowedCountries: ["US"],
    disclaimerAccepted: { version: PURCHASE_DISCLAIMER_VERSION, hash: disclaimerHash() },
    monthCount: 0,
    monthUsdCents: 0,
  };

  it("credits half the face value: $10 buys 100,000 and credits 50,000", () => {
    expect(purchaseQuote(1_000)).toEqual({ usdCents: 1_000, faceGamBits: 100_000, creditedGamBits: 50_000, penaltyGamBits: 50_000 });
    expect(purchaseQuote(50_000)).toMatchObject({ faceGamBits: 5_000_000, creditedGamBits: 2_500_000 });
  });

  it("the disclaimer says it, and its hash pins the exact text", () => {
    expect(PURCHASE_DISCLAIMER).toMatch(/half/);
    expect(PURCHASE_DISCLAIMER).toMatch(/50,000/);
    expect(PURCHASE_DISCLAIMER).toMatch(/3 times and \$500/);
    expect(disclaimerHash()).toMatch(/^[0-9a-f]{64}$/);
  });

  it("allows a purchase that meets every rule", () => {
    expect(purchaseProblem(base)).toBeNull();
  });

  it("refuses, in order: switch off, tier, country, disclaimer, dollars, minimum, count, monthly dollars", () => {
    expect(purchaseProblem({ ...base, purchasesEnabled: false })).toBe("purchases-off");
    expect(purchaseProblem({ ...base, enabledTiers: ["vip"] })).toBe("tier-not-eligible");
    expect(purchaseProblem({ ...base, country: "CA" })).toBe("country-not-allowed");
    expect(purchaseProblem({ ...base, country: null })).toBe("country-not-allowed");
    expect(purchaseProblem({ ...base, disclaimerAccepted: { version: "old", hash: disclaimerHash() } })).toBe("disclaimer-not-accepted");
    expect(purchaseProblem({ ...base, disclaimerAccepted: { version: PURCHASE_DISCLAIMER_VERSION, hash: "x" } })).toBe("disclaimer-not-accepted");
    expect(purchaseProblem({ ...base, usdCents: 1_050 })).toBe("not-whole-dollars");
    expect(purchaseProblem({ ...base, usdCents: 400 })).toBe("below-minimum");
    expect(purchaseProblem({ ...base, monthCount: PURCHASE_MAX_PER_MONTH })).toBe("too-many-this-month");
    expect(purchaseProblem({ ...base, monthUsdCents: PURCHASE_MAX_USD_CENTS_PER_MONTH - 999 })).toBe("over-monthly-limit");
    expect(purchaseProblem({ ...base, usdCents: 50_000 })).toBeNull(); // $500 in one go is allowed
    expect(purchaseProblem({ ...base, usdCents: 50_000, monthUsdCents: 100 })).toBe("over-monthly-limit");
  });

  it("every tier from User to Creator VIP can be switched on", () => {
    expect(ALL_TIERS).toEqual(["user", "minor", "cr8tr", "vip", "creatorVip"]);
    for (const t of ALL_TIERS) expect(purchaseProblem({ ...base, tier: t, enabledTiers: [t] })).toBeNull();
  });

  it("counts a calendar month in UTC, and is US-only by default", () => {
    expect(monthKey(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12");
    expect(monthKey(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
    expect(allowedCountries({})).toEqual(["US"]);
    expect(allowedCountries({ GAMBITS_PURCHASE_COUNTRIES: "us, ca ,xx1" })).toEqual(["US", "CA"]);
  });
});

describe("P2P at the flat 1.88%", () => {
  it("takes 1.88% of the pot, from the one platform constant", () => {
    expect(PLATFORM.FEE_BPS).toBe(188);
    expect(p2pSettlement(100)).toEqual({ pot: 200, rake: 3.76, winnerPayout: 196.24 });
    expect(p2pSettlement(1)).toEqual({ pot: 2, rake: 0.0376, winnerPayout: 1.9624 });
  });

  it("never rakes more than 1.88%, and value is conserved to the micro", () => {
    for (const stake of [1, 7.5, 33.333333, 999.999999, 5000]) {
      const s = p2pSettlement(stake);
      expect(s.rake).toBeLessThanOrEqual((s.pot * 188) / 10_000 + 1e-9);
      expect(Math.abs(s.rake + s.winnerPayout - s.pot)).toBeLessThan(2e-6);
    }
  });

  it("validates an offer", () => {
    const ok = { maker: W, taker: null, marketId: "mkt_1", side: "YES", stake: 10 };
    expect(p2pOfferProblem(ok)).toBeNull();
    expect(p2pOfferProblem({ ...ok, stake: 0 })).toBe("bad-stake");
    expect(p2pOfferProblem({ ...ok, stake: P2P_MAX_STAKE + 1 })).toBe("stake-too-large");
    expect(p2pOfferProblem({ ...ok, stake: 0.5 })).toBe("stake-too-small");
    expect(p2pOfferProblem({ ...ok, taker: W })).toBe("self-challenge");
    expect(p2pOfferProblem({ ...ok, taker: "0xabc" })).toBe("bad-taker");
    expect(p2pOfferProblem({ ...ok, marketId: "a b" })).toBe("bad-market");
    expect(p2pOfferProblem({ ...ok, side: "<script>" })).toBe("bad-side");
  });
});
