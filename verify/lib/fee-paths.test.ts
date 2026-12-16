/**
 * Fix 4 (Boardy F4, 2026-12-16): is the 1.88% collected on every path money can take? One test per path, each stating
 * what is collected. Paths where nothing is collected are pinned as such, not hidden; they are listed in the PR report.
 *
 * Where the fee is taken today:
 *   LMSR book (lib/market-engine)  at the fill, on stake: the taker pays α·ΔC, the maker keeps r·ΔC.
 *   P2P challenge (lib/p2p-store)  at settlement, 1.88% of the pot, rounded down to the micro-unit.
 *   Perp conviction (perp-store)   at entry, 1.88% off the top; rolling a leg or exiting charges nothing more.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fill, settleMarket, type Book, type EngineConfig, type Stake } from "@/lib/market-engine";
import { p2pSettlement } from "@/lib/gambits/economy";
import { convictionCost } from "@/lib/perp-store";
import { redemptionValue } from "@/lib/position-exit";

const r = 0.0188;
const CFG: EngineConfig = { k: 156, eta: 0, qBar: 1000, allowNegativeQ: false };
const RICH = 1e12;
const empty: Book = { q: [0, 0], b: 1200 };

function buy(book: Book, i: number, dq: number) {
  const res = fill(book, i, dq, CFG, { balance: RICH, required: 0 });
  const premium = res.cashToMaker / (1 + r);
  return { res, premium, rake: res.cashToMaker - premium };
}

const src = (f: string) => readFileSync(join(__dirname, f), "utf8");
/** The body of an exported function, from its signature to the next top-level `export`. */
function body(file: string, fn: string): string {
  const s = src(file);
  const start = s.indexOf(`export async function ${fn}(`);
  if (start < 0) throw new Error(`${fn} not found in ${file}`);
  const next = s.indexOf("\nexport ", start + 10);
  return s.slice(start, next < 0 ? undefined : next);
}

const stake = (id: string, outcome: number, shares: number, paid: number): Stake => ({ id, account: id, outcome, shares, paid, status: "OPEN", payout: 0 });

describe("Fee path 1-6: the LMSR book (rake on stake, at the fill)", () => {
  it("1. buy: 1.88% of the premium is collected at the fill", () => {
    const { premium, rake } = buy(empty, 0, 100);
    expect(rake).toBeCloseTo(r * premium, 9);
    expect(rake).toBeGreaterThan(0);
  });

  it("2. early close (sell back): the buy's rake is kept; the sell refunds the premium only", () => {
    const b1 = buy(empty, 0, 100);
    const sell = fill(b1.res.book, 0, -100, CFG, { balance: RICH, required: 0 });
    expect(b1.res.cashToMaker + sell.cashToMaker).toBeCloseTo(b1.rake, 9); // net to the maker = the rake, exactly
  });

  it("3. partial close: the rake on the whole buy is kept, whatever fraction is sold", () => {
    const b1 = buy(empty, 0, 100);
    const sell = fill(b1.res.book, 0, -40, CFG, { balance: RICH, required: 0 });
    expect(b1.res.cashToMaker + sell.cashToMaker).toBeGreaterThan(b1.rake); // rake kept, plus the 60 units still held
  });

  it("4. held to resolution, win or lose: collected at the fill, nothing taken from the payout", () => {
    const a = buy(empty, 0, 100);
    const b = buy(a.res.book, 1, 80);
    const stakes = [stake("a", 0, 100, a.res.cashToMaker), stake("b", 1, 80, b.res.cashToMaker)];
    const res = settleMarket(stakes, { kind: "RESOLVED", winner: 0 }, RICH, undefined, 2);
    expect(res.stakes[0].payout).toBe(100); // c = 1 on stake: the winner gets face value, no second fee
    expect(res.stakes[1].payout).toBe(0);
    // The rake was taken at the two fills and is part of the maker's cash whichever side wins.
    expect(a.rake + b.rake).toBeCloseTo(r * (a.premium + b.premium), 9);
  });

  it("5. disputed, then resolved: the same as path 4 (dispute changes when, not what)", () => {
    const a = buy(empty, 0, 50);
    const res = settleMarket([stake("a", 0, 50, a.res.cashToMaker)], { kind: "RESOLVED", winner: 1 }, RICH, undefined, 2);
    expect(res.paidNow).toBe(0);
  });

  it("6. VOID (void, failed or disputed-to-void resolution): the stake is refunded IN FULL, rake included — NOT COLLECTED", () => {
    const a = buy(empty, 0, 100);
    const res = settleMarket([stake("a", 0, 100, a.res.cashToMaker)], { kind: "VOID" }, RICH, undefined, 2);
    expect(res.paidNow).toBeCloseTo(a.res.cashToMaker, 12); // premium + rake back: the platform keeps nothing
  });
});

describe("Fee path 7-8: P2P challenges (1.88% of the pot, at settlement)", () => {
  it("7. settled: 1.88% of the pot, rounded down to the micro-unit, never zero for a valid stake", () => {
    expect(p2pSettlement(100)).toEqual({ pot: 200, rake: 3.76, winnerPayout: 196.24 });
    expect(p2pSettlement(1).rake).toBeGreaterThan(0); // the minimum stake still pays
  });

  it("8. void, cancelled or expired: both stakes refunded, no rake — NOT COLLECTED (refund paths in p2p-store)", () => {
    const settle = body("p2p-store.ts", "settleOffer");
    const voidBranch = settle.slice(settle.indexOf('outcome === "void"'), settle.indexOf("canonicalSide(outcome.winningSide)"));
    expect(voidBranch).toMatch(/releaseWithin\(c, o\.maker, o\.stake/);
    expect(voidBranch).toMatch(/releaseWithin\(c, o\.acceptedBy, o\.stake/);
    expect(voidBranch).not.toMatch(/p2pSettlement/);
    for (const fn of ["cancelOffer", "expireOffers"]) {
      expect(body("p2p-store.ts", fn)).toMatch(/releaseWithin\(c, o\.maker, o\.stake/);
      expect(body("p2p-store.ts", fn)).not.toMatch(/p2pSettlement/);
    }
  });
});

describe("Fee path 9-11: perps (1.88% at entry; no resolution event)", () => {
  it("9. entry: 1.88% off the top; a stake too small for the fee to survive rounding is refused, not fee-free", () => {
    const c = convictionCost(100);
    expect(c).not.toBeNull();
    expect(c!.fee).toBeCloseTo(1.88, 9);
    expect(c!.net).toBeCloseTo(98.12, 9);
    expect(convictionCost(0.00001)).toBeNull();
  });

  it("10. roll to the next leg: no second fee (the entry fee covers the position's life)", () => {
    // rollLeg moves the market's leg and writes no balance; positions carry over untouched.
    expect(body("perp-store.ts", "rollLeg")).not.toMatch(/spendWithin|releaseWithin|convictionCost/);
  });

  it("11. exit (cooling → redeemed): no fee on close — and the redemption value is computed but NOT CREDITED", () => {
    // redeemPosition (perp-store) marks the row redeemed and lowers market volume; it moves no $MADx. The route returns
    // `payout: redemptionValue(...)` as a number only. Pinned here so the gap cannot be missed.
    expect(redemptionValue({ lockedPrice: 0.4 }, 98.12)).toBeCloseTo(39.248, 9);
    expect(body("perp-store.ts", "redeemPosition")).not.toMatch(/releaseWithin|spendWithin|madx_accounts/);
  });
});
