import { describe, expect, it } from "vitest";
import {
  EngineRejection,
  OpenConstantError,
  STAKE_ONLY,
  alphaOf,
  checkImpact,
  checkLossBound,
  chargeFor,
  fill,
  impactBound,
  pStar,
  type ReserveState,
  skewedDepths,
  skewedPrices,
  type Book,
  type EngineConfig,
} from "./index";

const b = 1200;
/** Every OPEN value supplied explicitly, so the tests exercise the gate rather than the open-constant refusal. */
const CFG: EngineConfig = { k: 156, eta: 0, qBar: 1000, allowNegativeQ: false };
/** A reserve large enough that S9 never binds, for tests of the other checks. */
const RES: ReserveState = { balance: 1e12, required: 0 };

function rejectionCode(f: () => unknown): string | undefined {
  try {
    f();
  } catch (e) {
    if (e instanceof EngineRejection) return e.code;
    if (e instanceof OpenConstantError) return `OPEN:${e.constant}`;
    throw e;
  }
  return undefined;
}

describe("open constants fail closed", () => {
  it("a fill with no k, η, q̄ supplied throws OpenConstantError instead of guessing", () => {
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, 10, {}, RES))).toBe("OPEN:ETA");
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, 10, { eta: 0 }, RES))).toBe("OPEN:Q_BAR");
  });

  it("a fill that would leave q_i < 0 throws OpenConstantError while the negative-q question is open", () => {
    expect(rejectionCode(() => fill({ q: [10, 0], b }, 0, -20, { k: 156, eta: 0, qBar: 1000 }, RES))).toBe("OPEN:ALLOW_NEGATIVE_Q");
  });
});

describe("S11 sells", () => {
  it("a sell on an empty book is refused outright", () => {
    expect(rejectionCode(() => fill({ q: [0, 0, 0], b }, 1, -5, CFG, RES))).toBe("EMPTY_BOOK_SELL");
  });

  it("a sell below zero is refused when negative inventory is not permitted", () => {
    expect(rejectionCode(() => fill({ q: [10, 0], b }, 0, -20, CFG, RES))).toBe("NEGATIVE_Q");
  });

  it("sells route through the same cost function with the sign flipped; the seller gets ΔC (maker keeps the rake)", () => {
    const before: Book = { q: [500, 100], b };
    const after: Book = { q: [400, 100], b };
    const sell = chargeFor(before, after, -100, STAKE_ONLY);
    const buyBack = chargeFor(after, before, 100, STAKE_ONLY);
    expect(sell).toBeLessThan(0);
    expect(-sell * alphaOf(STAKE_ONLY)).toBeCloseTo(buyBack, 9); // a round trip leaves the rake with the maker
  });

  it("the S11 loss-bound assertion passes on every non-negative book and fails when q_i < 0", () => {
    for (const q of [[0, 0], [4768, 0], [10_000, 3000], [3000, 3000, 3000]]) {
      expect(() => checkLossBound({ q, b }, STAKE_ONLY)).not.toThrow();
    }
    // Negative inventory breaks L_max: q = (0, −50,000) costs the maker α·b·ln 2 ≈ 847 > 735 if outcome 0 wins.
    expect(rejectionCode(() => checkLossBound({ q: [0, -50_000], b }, STAKE_ONLY))).toBe("LOSS_BOUND");
  });
});

describe("S9 as decided: a reserve check, not a price bound", () => {
  it("the first fill on a fresh book is accepted (no floor), and flagged below break-even", () => {
    for (const n of [2, 3, 5, 8]) {
      const res = fill({ q: new Array(n).fill(0), b }, 0, 100, CFG, RES);
      expect(res.priceAfter).toBeLessThan(pStar());
      expect(res.belowBreakEven).toBe(true);
    }
  });

  it("a buy past q* is accepted (no cap at q*), and stops adding reserve once it is above p*", () => {
    const res = fill({ q: [0, 0], b }, 0, 6000, { ...CFG, k: 1e-6 }, RES);
    expect(res.priceAfter).toBeGreaterThan(pStar());
    expect(res.belowBreakEven).toBe(false);
    const more = fill(res.book, 0, 500, { ...CFG, k: 1e-6 }, RES);
    expect(more.reserveAdded).toBe(0); // every unit of this fill is bought above p*
  });

  it("a fill is refused when the reserve would not cover the required total, and writes nothing", () => {
    const book: Book = { q: [0, 0], b };
    const snapshot = JSON.stringify(book);
    const ok = fill(book, 0, 100, CFG, RES);
    const need = ok.reserveAdded;
    // 100 units walk the curve from 0.5 up, so the average price is a little above 0.5 and the need a little below 49.06.
    expect(need).toBeGreaterThan(47);
    expect(need).toBeLessThan(49.06);
    expect(() => fill(book, 0, 100, CFG, { balance: need, required: 0 })).not.toThrow();
    expect(rejectionCode(() => fill(book, 0, 100, CFG, { balance: need * 0.999, required: 0 }))).toBe("RESERVE_SHORTFALL");
    expect(rejectionCode(() => fill(book, 0, 100, CFG, { balance: 1000, required: 1000 }))).toBe("RESERVE_SHORTFALL");
    expect(JSON.stringify(book)).toBe(snapshot);
  });

  it("a sell adds no reserve", () => {
    const res = fill({ q: [500, 0], b }, 0, -100, CFG, { balance: 0, required: 0 });
    expect(res.reserveAdded).toBe(0);
  });

  it("a malformed reserve state is refused, not clamped", () => {
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, 10, CFG, { balance: NaN, required: 0 }))).toBe("MALFORMED");
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, 10, CFG, { balance: 10, required: -1 }))).toBe("MALFORMED");
  });
});

describe("S10 inventory skew", () => {
  it("b_i = b·(1 − η·q_i/q̄)", () => {
    const bi = skewedDepths([100, 300], b, { eta: 0.5, qBar: 1000 });
    expect(bi[0]).toBeCloseTo(1200 * (1 - 0.05), 12);
    expect(bi[1]).toBeCloseTo(1200 * (1 - 0.15), 12);
  });

  it("a skew that would drive any b_i to zero or below is refused", () => {
    expect(rejectionCode(() => skewedDepths([2000, 0], b, { eta: 0.5, qBar: 1000 }))).toBe("SKEW_DEPTH");
  });

  it("η = 0 leaves the book unskewed", () => {
    const q = [400, -100, 50];
    const bi = skewedDepths(q, b, { eta: 0, qBar: 1000 });
    const p = skewedPrices(q, bi);
    const e = q.map((x) => Math.exp(x / b));
    const s = e.reduce((a, x) => a + x, 0);
    p.forEach((pi, i) => expect(pi).toBeCloseTo(e[i] / s, 14));
  });

});

describe("S14 impact bound at fill time", () => {
  it("a fill whose steepest slope stays ≤ 0.17/k passes; one above it is refused", () => {
    const k = 156;
    // b ≥ k/σ_max makes p(1−p)/b ≤ ¼/b ≤ 0.17/k.
    expect(() => checkImpact(0.4, 0.6, k / 0.68, k / 0.68, { k })).not.toThrow();
    expect(rejectionCode(() => checkImpact(0.4, 0.6, k / 0.7, k / 0.7, { k }))).toBe("IMPACT_BOUND");
  });

  it("uses ¼ when the path crosses ½ and the nearer endpoint otherwise", () => {
    const k = 1000;
    const bb = 10_000;
    expect(checkImpact(0.4, 0.6, bb, bb, { k })).toBeCloseTo(0.25 / bb, 15);
    expect(checkImpact(0.7, 0.9, bb, bb, { k })).toBeCloseTo((0.7 * 0.3) / bb, 15);
    expect(impactBound(k)).toBeCloseTo(0.17 / k, 15);
  });

  it("k left unchosen refuses rather than defaulting", () => {
    expect(rejectionCode(() => checkImpact(0.4, 0.6, b, b, {}))).toBe("OPEN:K");
  });
});

describe("check before write", () => {
  it("a rejected fill leaves the input book untouched", () => {
    const book: Book = { q: [120, 30, 0], b };
    const snapshot = JSON.stringify(book);
    const empty = { balance: 0, required: 0 };
    for (const [i, dq, res] of [[0, 50, empty], [1, -40, RES], [2, -1, RES], [0, 1500, empty]] as const) {
      expect(() => fill(book, i, dq, CFG, res)).toThrow();
      expect(JSON.stringify(book)).toBe(snapshot);
    }
  });

  it("malformed input is refused", () => {
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 2, 1, CFG, RES))).toBe("MALFORMED");
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, 0, CFG, RES))).toBe("MALFORMED");
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, NaN, CFG, RES))).toBe("MALFORMED");
    expect(rejectionCode(() => fill({ q: [0], b }, 0, 1, CFG, RES))).toBe("MALFORMED");
  });
});
