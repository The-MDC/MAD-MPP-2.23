import { describe, expect, it } from "vitest";
import {
  EngineRejection,
  OpenConstantError,
  STAKE_ONLY,
  alphaOf,
  checkFloor,
  checkHardCap,
  checkImpact,
  checkLossBound,
  chargeFor,
  fill,
  impactBound,
  pStar,
  qStar,
  skewedDepths,
  skewedPrices,
  type Book,
  type EngineConfig,
} from "./index";

const b = 1200;
/** Every OPEN value supplied explicitly, so the tests exercise the gate rather than the open-constant refusal. */
const CFG: EngineConfig = { k: 156, eta: 0, qBar: 1000, allowNegativeQ: false };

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
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, 10))).toBe("OPEN:ETA");
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, 10, { eta: 0 }))).toBe("OPEN:Q_BAR");
  });

  it("a fill that would leave q_i < 0 throws OpenConstantError while the negative-q question is open", () => {
    expect(rejectionCode(() => fill({ q: [10, 0], b }, 0, -20, { k: 156, eta: 0, qBar: 1000 }))).toBe("OPEN:ALLOW_NEGATIVE_Q");
  });
});

describe("S11 sells", () => {
  it("a sell on an empty book is refused outright", () => {
    expect(rejectionCode(() => fill({ q: [0, 0, 0], b }, 1, -5, CFG))).toBe("EMPTY_BOOK_SELL");
  });

  it("a sell below zero is refused when negative inventory is not permitted", () => {
    expect(rejectionCode(() => fill({ q: [10, 0], b }, 0, -20, CFG))).toBe("NEGATIVE_Q");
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

describe("S9 floor and hard cap", () => {
  it("the floor rejects p_i(q + Δq) < c/α, exactly as written", () => {
    expect(rejectionCode(() => checkFloor(pStar() - 1e-12, STAKE_ONLY))).toBe("PRICE_FLOOR");
    expect(() => checkFloor(pStar(), STAKE_ONLY)).not.toThrow();
  });

  it("SPEC DEFECT: as written, the floor refuses the first fill on every fresh book (p = 1/n < p*)", () => {
    for (const n of [2, 3, 5, 8]) {
      expect(rejectionCode(() => fill({ q: new Array(n).fill(0), b }, 0, 1, CFG))).toBe("PRICE_FLOOR");
      expect(rejectionCode(() => fill({ q: new Array(n).fill(0), b }, 0, 3000, CFG))).toBe("PRICE_FLOOR");
    }
  });

  it("SPEC DEFECT: with the floor and the q* cap together, a buy past q* hits the cap and a buy short of it hits the floor", () => {
    const qs = qStar(b, 2);
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, qs + 1, { ...CFG, k: 1e9 }))).toBe("HARD_CAP_QSTAR");
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, qs - 1, { ...CFG, k: 1e9 }))).toBe("PRICE_FLOOR");
  });

  it("the hard cap rejects q_i > q*", () => {
    expect(rejectionCode(() => checkHardCap(qStar(b, 3) + 1e-6, b, 3, STAKE_ONLY))).toBe("HARD_CAP_QSTAR");
    expect(() => checkHardCap(qStar(b, 3), b, 3, STAKE_ONLY)).not.toThrow();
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

  it("the floor is re-checked against the skewed book", () => {
    // Positive η lowers b_i for a long outcome, which RAISES its skewed price; a book whose plain price clears the
    // floor can still fail on the skewed book when η is negative. Both checks run.
    expect(() => checkFloor(0.99, STAKE_ONLY, "PRICE_FLOOR_SKEWED")).not.toThrow();
    expect(rejectionCode(() => checkFloor(0.97, STAKE_ONLY, "PRICE_FLOOR_SKEWED"))).toBe("PRICE_FLOOR_SKEWED");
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
    for (const [i, dq] of [[0, 50], [1, -40], [2, -1], [0, 1e6]] as const) {
      expect(() => fill(book, i, dq, CFG)).toThrow();
      expect(JSON.stringify(book)).toBe(snapshot);
    }
  });

  it("malformed input is refused", () => {
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 2, 1, CFG))).toBe("MALFORMED");
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, 0, CFG))).toBe("MALFORMED");
    expect(rejectionCode(() => fill({ q: [0, 0], b }, 0, NaN, CFG))).toBe("MALFORMED");
    expect(rejectionCode(() => fill({ q: [0], b }, 0, 1, CFG))).toBe("MALFORMED");
  });
});
