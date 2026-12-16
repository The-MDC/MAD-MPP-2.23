/**
 * Red-team pass, 2026-12-16. Each block tries to break one guarantee and either shows it holds or pins the gap.
 * Findings are numbered RT-1 … RT-7 and written up in docs/audits/ENGINE_AUDIT_2026-12-16.md.
 */
import { describe, expect, it } from "vitest";
import {
  C,
  EngineRejection,
  Lmax,
  STAKE_ONLY,
  SettlementError,
  alphaOf,
  checkLossBound,
  costToMove,
  fill,
  lifetimeDepth,
  portfolioReserveFloor,
  premium,
  prices,
  requiredReserve,
  reserveFloor,
  sellRelease,
  settleMarket,
  sharesToMove,
  worstCaseLoss,
  type Book,
  type EngineConfig,
  type Stake,
} from "./index";

const CFG: EngineConfig = { k: 156, eta: 0, qBar: 1000, allowNegativeQ: false };
const RICH = 1e12; // a reserve balance large enough that S9 never refuses, so the fuzz explores the whole book

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Walk {
  book: Book;
  cash: number;
  required: number;
  accepted: number;
}

/** Random walk of buys and sells through the gated `fill()`. Rejected fills are skipped, exactly as a caller would. */
function walk(seed: number, n: number, b: number, steps: number, onStep?: (w: Walk) => void): Walk {
  const rand = rng(seed);
  const w: Walk = { book: { q: new Array(n).fill(0), b }, cash: 0, required: 0, accepted: 0 };
  for (let t = 0; t < steps; t++) {
    const i = Math.floor(rand() * n);
    const sell = rand() < 0.3 && w.book.q[i] > 0;
    const size = 1 + Math.floor(rand() * 180);
    const dq = sell ? -Math.min(size, w.book.q[i]) : size;
    try {
      const res = fill(w.book, i, dq, CFG, { balance: RICH, required: w.required });
      w.book = res.book;
      w.cash += res.cashToMaker;
      w.required = res.reserveRequiredAfter;
      w.accepted++;
      onStep?.(w);
    } catch (e) {
      if (!(e instanceof EngineRejection)) throw e;
    }
  }
  return w;
}

describe("RT-1. The S9 sum never asks for less than the maker's exact worst case (fuzz, 600 paths, n = 2…4)", () => {
  it("required ≥ worstCaseLoss and worstCaseLoss ≤ L_max on every accepted step", () => {
    let checks = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const n = 2 + (seed % 3);
      walk(seed, n, 1200, 80, (w) => {
        const exact = worstCaseLoss(w.book, w.cash);
        expect(w.required + 1e-7).toBeGreaterThanOrEqual(exact);
        expect(exact).toBeLessThanOrEqual(Lmax(1200, n) + 1e-7);
        // Cash actually collected is never below α × the book's premium: sells refund ΔC, not α·ΔC.
        expect(w.cash + 1e-7).toBeGreaterThanOrEqual(alphaOf(STAKE_ONLY) * premium(w.book) - 1e-6 * Math.max(1, w.cash));
        checks++;
      });
    }
    expect(checks).toBeGreaterThan(20_000);
  });
});

describe("RT-2. F1 (sup b): the S11 loss check is only valid while b is fixed for the market's life", () => {
  it("buying at a wide b then re-pricing at a narrow b passes S11 while the true loss exceeds L_max(narrow b)", () => {
    // 2,000 shares bought on a wide book (b = 2,400)…
    let book: Book = { q: [0, 0], b: 2400 };
    let cash = 0;
    for (let k = 0; k < 20; k++) {
      const res = fill(book, 0, 100, { ...CFG, k: 1 }, { balance: RICH, required: 0 });
      book = res.book;
      cash += res.cashToMaker;
    }
    // …then the same q is re-read at b = 1,200 (what σ feeding depth would do). S11 recomputes premium at the new b,
    // which is MORE than was actually collected, so the check passes.
    const narrow: Book = { q: book.q, b: 1200 };
    expect(() => checkLossBound(narrow, STAKE_ONLY)).not.toThrow();
    const trueLoss = worstCaseLoss(narrow, cash);
    expect(alphaOf(STAKE_ONLY) * premium(narrow)).toBeGreaterThan(cash); // the check's premium overstates the cash
    // The path-wise S9 sum, built from the prices actually paid, still covers the true loss.
    const pathRequired = 2000 - cash; // every fill was below p*, so each added c·Δq − α·ΔC
    expect(pathRequired + 1e-7).toBeGreaterThanOrEqual(trueLoss);
    // And the true loss is bounded by L_max at the widest b the market traded at, not the terminal one.
    expect(trueLoss).toBeLessThanOrEqual(Lmax(2400, 2) + 1e-7);
  });

  it("Fix 1: with b_sup set, a book wider than b_sup is refused and S11 holds the loss to L_max(b_sup)", () => {
    expect(() => fill({ q: [0, 0], b: 2400 }, 0, 10, { ...CFG, bSup: 1200 }, { balance: RICH, required: 0 })).toThrow(/DEPTH_ABOVE_SUP|wider/);
    expect(lifetimeDepth(156)).toBeCloseTo(156 / 0.09, 9);
    expect(reserveFloor(1800, 2)).toBeCloseTo(Lmax(1800, 2), 12);
    expect(portfolioReserveFloor([{ bSup: 1200, n: 2 }, { bSup: 1800, n: 3 }])).toBeCloseTo(Lmax(1200, 2) + Lmax(1800, 3), 9);
  });

  it("Fix 1 fuzz: b moving anywhere inside (0, b_sup] never pushes the true loss past L_max(b_sup) (400 paths)", () => {
    const bSup = 2400;
    let checked = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const rand = rng(seed * 7919);
      const n = 2 + (seed % 3);
      let book: Book = { q: new Array(n).fill(0), b: bSup };
      let cash = 0;
      for (let t = 0; t < 60; t++) {
        book = { q: book.q, b: 600 + rand() * (bSup - 600) }; // σ moves, so b moves, between fills
        const i = Math.floor(rand() * n);
        const sell = rand() < 0.3 && book.q[i] > 0;
        const dq = sell ? -Math.min(1 + Math.floor(rand() * 150), book.q[i]) : 1 + Math.floor(rand() * 150);
        try {
          const res = fill(book, i, dq, { ...CFG, k: 1, bSup }, { balance: RICH, required: 0 });
          book = res.book;
          cash += res.cashToMaker;
          expect(worstCaseLoss(book, cash)).toBeLessThanOrEqual(reserveFloor(bSup, n) + 1e-6);
          checked++;
        } catch (e) {
          if (!(e instanceof EngineRejection)) throw e;
        }
      }
    }
    expect(checked).toBeGreaterThan(10_000);
  });
});

describe("RT-3. Churn: required reserve only grows inside fill(); sellRelease gives it back", () => {
  it("a buy/sell loop inflates required reserve at the churner's expense, and the release undoes it", () => {
    let book: Book = { q: [0, 0], b: 1200 };
    let required = 0;
    let churnerCost = 0;
    for (let k = 0; k < 50; k++) {
      const buy = fill(book, 0, 100, CFG, { balance: RICH, required });
      const sell = fill(buy.book, 0, -100, CFG, { balance: RICH, required: buy.reserveRequiredAfter });
      churnerCost += buy.cashToMaker + sell.cashToMaker; // paid in minus refunded
      required = sell.reserveRequiredAfter;
      book = sell.book;
    }
    expect(book.q).toEqual([0, 0]);
    expect(required).toBeGreaterThan(2000); // ≈ 50 × 49 of reserve demanded for a book that holds nothing
    expect(churnerCost).toBeGreaterThan(0); // each round trip costs the churner the rake: priced, not free
    // With the release applied on each sell, the requirement returns to zero.
    const avg = (C({ q: [100, 0], b: 1200 }) - C({ q: [0, 0], b: 1200 })) / 100;
    expect(required - 50 * sellRelease(100, 100, avg)).toBeCloseTo(0, 6);
    expect(() => sellRelease(101, 100, avg)).toThrow();
  });
});

describe("RT-4. R1: manipulation is priced, not prevented", () => {
  it("costToMove and sharesToMove agree with the LMSR cost function on a binary book", () => {
    const b = 1200;
    for (const [p0, p1] of [
      [0.5, 0.51],
      [0.5, 0.95],
      [0.2, 0.8],
    ] as const) {
      const dq = sharesToMove(b, p0, p1);
      const q0 = b * Math.log(p0 / (1 - p0));
      const before: Book = { q: [q0, 0], b };
      const after: Book = { q: [q0 + dq, 0], b };
      expect(prices(after)[0]).toBeCloseTo(p1, 12);
      expect(costToMove(b, p0, p1)).toBeCloseTo(C(after) - C(before), 9);
    }
    // Reference figures at b = 1,200 (the advisor's b = 1,060.37 is not this engine's b; see the audit).
    expect(sharesToMove(1200, 0.5, 0.51)).toBeCloseTo(48.0, 0);
    expect(costToMove(1200, 0.5, 0.95)).toBeCloseTo(1200 * Math.log(10), 9); // ≈ 2,763.10
  });

  it("S14 bounds the slope, not the size of a move: one fill can push 50¢ to 95¢, and it pays α × the curve for it", () => {
    // At b = k/σ the steepest slope 0.25/b ≤ 0.17/k always holds, so S14 is a published guarantee, not a size cap.
    // Capping a single fill's move (Q_max for a chosen Δ) would need Δ chosen. That is a decision, not a fix.
    const dq = sharesToMove(1200, 0.5, 0.95);
    const res = fill({ q: [0, 0], b: 1200 }, 0, dq, CFG, { balance: RICH, required: 0 });
    expect(res.priceAfter).toBeCloseTo(0.95, 9);
    expect(res.cashToMaker).toBeCloseTo(alphaOf(STAKE_ONLY) * costToMove(1200, 0.5, 0.95), 6);
    expect(worstCaseLoss(res.book, res.cashToMaker)).toBeLessThanOrEqual(Lmax(1200, 2));
  });
});

describe("RT-5. Settlement refuses malformed stakes and impossible winners", () => {
  const stake = (id: string, outcome: number, shares: number, paid: number): Stake => ({ id, account: id, outcome, shares, paid, status: "OPEN", payout: 0 });

  it("negative shares can no longer offset other payouts inside the solvency sum", () => {
    const stakes = [stake("a", 0, 1000, 500), stake("evil", 0, -1000, 0)];
    expect(() => settleMarket(stakes, { kind: "RESOLVED", winner: 0 }, 0)).toThrow(SettlementError);
  });

  it("a winner outside the market's outcomes is refused, not settled as everyone losing", () => {
    const stakes = [stake("a", 0, 10, 5), stake("b", 1, 10, 5)];
    expect(() => settleMarket(stakes, { kind: "RESOLVED", winner: 2 }, 100, STAKE_ONLY, 2)).toThrow(/not an outcome/);
    expect(() => settleMarket(stakes, { kind: "RESOLVED", winner: 0.5 }, 100)).toThrow(/integer/);
  });

  it("duplicate stake ids are refused, and NaN or infinite amounts never reach the sum", () => {
    expect(() => settleMarket([stake("a", 0, 1, 1), stake("a", 1, 1, 1)], { kind: "VOID" }, 0)).toThrow(/duplicate/);
    expect(() => settleMarket([stake("a", 0, Number.NaN, 1)], { kind: "VOID" }, 0)).toThrow(SettlementError);
    expect(() => settleMarket([stake("a", 0, 1, Number.POSITIVE_INFINITY)], { kind: "VOID" }, 0)).toThrow(SettlementError);
  });

  it("VOID after RESOLVED pays nothing more (idempotent by stake status)", () => {
    const first = settleMarket([stake("a", 0, 10, 6), stake("b", 1, 10, 6)], { kind: "RESOLVED", winner: 0 }, 100, STAKE_ONLY, 2);
    const again = settleMarket(first.stakes, { kind: "VOID" }, 100, STAKE_ONLY, 2);
    expect(again.paidNow).toBe(0);
    expect(again.stakes).toEqual(first.stakes);
  });
});

describe("Independent maths cross-check (values computed in 50-digit Decimal, outside this codebase)", () => {
  it("L_max, b·ln n and p* match the independent computation", () => {
    expect(Lmax(1200, 2)).toBeCloseTo(734.9921215366112, 9);
    expect(Lmax(1200, 3)).toBeCloseTo(1215.060144, 5);
    expect(Lmax(1200, 4)).toBeCloseTo(1557.621445, 5);
    expect(1200 * Math.log(2)).toBeCloseTo(831.7766166719344, 9);
    expect(1 / 1.0188).toBeCloseTo(0.9815469179426777, 12);
  });
});

describe("RT-reserve. The reserve gate refuses at the boundary and never writes on refusal", () => {
  it("a fill that needs one unit more than the balance is refused with RESERVE_SHORTFALL", () => {
    const book: Book = { q: [0, 0], b: 1200 };
    const probe = fill(book, 0, 50, CFG, { balance: RICH, required: 0 });
    const need = probe.reserveAdded;
    expect(() => fill(book, 0, 50, CFG, { balance: need - 1e-3, required: 0 })).toThrow(/RESERVE_SHORTFALL|below the required/);
    expect(fill(book, 0, 50, CFG, { balance: need, required: 0 }).reserveAdded).toBeCloseTo(need, 12);
    expect(requiredReserve([{ units: 50, price: (C(probe.book) - C(book)) / 50 }])).toBeCloseTo(need, 9);
    expect(book.q).toEqual([0, 0]); // the input book is never modified
  });
});
