import { describe, expect, it } from "vitest";
import {
  C,
  EVEN_SPLIT,
  GARCH_ALPHA,
  GARCH_BETA,
  GARCH_OMEGA,
  L,
  Lmax,
  LmaxStake,
  Lprime,
  Lsecond,
  STAKE_ONLY,
  S,
  SIGMA_MAX,
  WINNINGS_ONLY,
  assertGarchStationary,
  depthFromSigma,
  grossExposure,
  impactBound,
  longRunSigma,
  longRunVariance,
  lossDropNearPeak,
  margin,
  netExposure,
  pStar,
  premium,
  price,
  priceSlope,
  prices,
  qMaxForMove,
  qStar,
  r,
  singleOutcomePrice,
} from "./index";

const b = 1200;

describe("S1 state and notation", () => {
  it("r is 0.0188", () => expect(r).toBe(0.0188));

  it("p is the softmax of q/b and sums to 1", () => {
    const p = prices({ q: [300, -50, 120], b });
    const e = [300, -50, 120].map((x) => Math.exp(x / b));
    const s = e[0] + e[1] + e[2];
    p.forEach((pi, i) => expect(pi).toBeCloseTo(e[i] / s, 14));
    expect(p[0] + p[1] + p[2]).toBeCloseTo(1, 14);
  });

  it("the uniform book prices every outcome at 1/n", () => {
    for (const n of [2, 3, 5, 8]) expect(price({ q: new Array(n).fill(0), b }, 0)).toBeCloseTo(1 / n, 15);
  });

  it("refuses a malformed book (fail closed)", () => {
    expect(() => prices({ q: [1], b })).toThrow();
    expect(() => prices({ q: [1, 2], b: 0 })).toThrow();
    expect(() => prices({ q: [1, NaN], b })).toThrow();
  });
});

describe("S2 cost function", () => {
  it("S(0) = 0", () => {
    for (const n of [2, 3, 5, 8]) expect(S(0, b, n)).toBe(0);
  });

  it("matches the written form b·ln((e^(q/b) + n − 1)/n) where that form is finite", () => {
    for (const n of [2, 3, 5, 8]) {
      for (const q of [-3000, -1, 0.5, 10, 777, 4768.68]) {
        expect(S(q, b, n)).toBeCloseTo(b * Math.log((Math.exp(q / b) + n - 1) / n), 9);
      }
    }
  });

  it("is exact past q/b = 709 where the naive form overflows", () => {
    const q = 1_000_000; // q/b ≈ 833
    expect(Math.exp(q / b)).toBe(Infinity); // the naive expression is unusable here
    // e^(−833) underflows to 0 in float64, so the exact value is q − b·ln n.
    expect(S(q, b, 2)).toBeCloseTo(q - b * Math.log(2), 6);
    expect(Number.isFinite(S(1e12, b, 5))).toBe(true);
  });

  it("equals the vector premium C(q) − C(0) when one outcome is moved", () => {
    for (const n of [2, 3, 5, 8]) {
      for (const q of [0, 1, 250, 4769, 20_000]) {
        const vec = new Array(n).fill(0);
        vec[0] = q;
        expect(premium({ q: vec, b })).toBeCloseTo(S(q, b, n), 8);
      }
    }
  });

  it("premium is C(q) − C(0)", () => {
    const book = { q: [100, 40, -20], b };
    expect(premium(book)).toBeCloseTo(C(book) - C({ q: [0, 0, 0], b }), 9);
  });
});

describe("S3 marginal price", () => {
  it("∂S/∂q = p_i(q)", () => {
    const h = 1e-4;
    for (const q of [-500, 0, 300, 4000]) {
      const d = (S(q + h, b, 3) - S(q - h, b, 3)) / (2 * h);
      expect(d).toBeCloseTo(singleOutcomePrice(q, b, 3), 7);
    }
  });

  it("∂p_i/∂q_i = p_i(1 − p_i)/b", () => {
    const h = 1e-3;
    const q = [200, 50];
    const up = price({ q: [q[0] + h, q[1]], b }, 0);
    const dn = price({ q: [q[0] - h, q[1]], b }, 0);
    const p = price({ q, b }, 0);
    expect((up - dn) / (2 * h)).toBeCloseTo(priceSlope(p, b), 9);
  });

  it("SPEC NOTE: p_i is INCREASING in q_i (the spec's 'monotone decreasing' is wrong)", () => {
    let prev = -Infinity;
    for (let q = -5000; q <= 5000; q += 250) {
      const p = singleOutcomePrice(q, b, 2);
      expect(p).toBeGreaterThan(prev);
      prev = p;
    }
  });
});

describe("S4 break-even price", () => {
  it("p* = 1/(1+r) = 0.98155", () => {
    expect(pStar(STAKE_ONLY)).toBeCloseTo(1 / 1.0188, 15);
    expect(pStar(STAKE_ONLY)).toBeCloseTo(0.98155, 5);
  });

  it("margin (1+r)·p − 1 is negative below p* and zero at p*", () => {
    expect(margin(0.5)).toBeLessThan(0);
    expect(margin(pStar())).toBeCloseTo(0, 15);
    expect(margin(0.99)).toBeGreaterThan(0);
  });
});

describe("S5 exposure", () => {
  it("L(q) = q − (1+r)·S(q) on stake", () => {
    for (const q of [0, 100, 4769, 9000]) expect(L(q, b, 2)).toBeCloseTo(q - 1.0188 * S(q, b, 2), 9);
  });

  it("L' = 1 − (1+r)·p_i and L'' = −(1+r)·p(1−p)/b < 0 everywhere", () => {
    const h = 1e-3;
    for (const q of [-8000, -100, 0, 1000, 4769, 12_000]) {
      expect(Lprime(q, b, 3)).toBeCloseTo((L(q + h, b, 3) - L(q - h, b, 3)) / (2 * h), 6);
      expect(Lsecond(q, b, 3)).toBeLessThan(0);
    }
  });

  it("q* is the unique global maximum: L(q) ≤ L(q*) on a wide sweep", () => {
    for (const n of [2, 3, 5, 8]) {
      const top = L(qStar(b, n), b, n);
      for (let q = -20_000; q <= 40_000; q += 37) expect(L(q, b, n)).toBeLessThanOrEqual(top + 1e-9);
      expect(Lprime(qStar(b, n), b, n)).toBeCloseTo(0, 12);
    }
  });
});

describe("S6 the bound", () => {
  it("q* = b·ln((n−1)/r)", () => {
    for (const n of [2, 3, 5, 8]) expect(qStar(b, n)).toBeCloseTo(b * Math.log((n - 1) / r), 9);
  });

  it("reproduces the table (recomputed)", () => {
    const rows = [
      { n: 2, qs: 4768.678, s: 3959.25, lmax: 734.992 },
      { n: 3, qs: 5600.45, s: 4304.47, lmax: 1215.06 },
      { n: 5, qs: 6432.23, s: 4523.26, lmax: 1823.94 },
      { n: 8, qs: 7103.77, s: 4630.79, lmax: 2385.92 },
    ];
    for (const row of rows) {
      expect(qStar(b, row.n)).toBeCloseTo(row.qs, 1);
      expect(S(qStar(b, row.n), b, row.n)).toBeCloseTo(row.s, 1);
      expect(LmaxStake(b, row.n)).toBeCloseTo(row.lmax, 2);
      expect(Lmax(b, row.n)).toBeCloseTo(LmaxStake(b, row.n), 9); // S6 and S8 forms agree on stake
      expect(L(qStar(b, row.n), b, row.n)).toBeCloseTo(Lmax(b, row.n), 8); // L_max = L(q*)
    }
  });

  it("RECONCILED: the n = 2 row is 734.99; the printed 735.5 is wrong (it is the S6 formula at r ≈ 0.01867)", () => {
    expect(LmaxStake(1200, 2)).toBeGreaterThan(734.99);
    expect(LmaxStake(1200, 2)).toBeLessThan(735.0);
    expect(Math.abs(LmaxStake(1200, 2) - 735.5)).toBeGreaterThan(0.5);
  });

  it("is linear in b", () => {
    expect(Lmax(2400, 3)).toBeCloseTo(2 * Lmax(1200, 3), 9);
  });
});

describe("S7 gross and net exposure", () => {
  it("gross = b·ln n (831.8, 1,318.3, 1,663.6, 1,931.3 at b = 1,200)", () => {
    expect(grossExposure(b, 2)).toBeCloseTo(831.777, 2);
    expect(grossExposure(b, 3)).toBeCloseTo(1318.334, 2);
    expect(grossExposure(b, 4)).toBeCloseTo(1663.553, 2);
    // SPEC NOTE: the spec prints 1,931.0 for n = 5; b·ln 5 = 1,931.33.
    expect(grossExposure(b, 5)).toBeCloseTo(1931.325, 2);
  });

  it("net = L_max(b, n, r) and is below gross for every n", () => {
    for (const n of [2, 3, 5, 8]) {
      expect(netExposure(b, n)).toBe(Lmax(b, n));
      expect(netExposure(b, n)).toBeLessThan(grossExposure(b, n));
    }
  });
});

describe("S8 rake placement", () => {
  it("winnings only: p* = 1 − r = 0.9812, q* ≈ 4,746, L_max ≈ 719.8", () => {
    expect(pStar(WINNINGS_ONLY)).toBeCloseTo(0.9812, 12);
    expect(qStar(b, 2, WINNINGS_ONLY)).toBeCloseTo(4745.9, 1);
    // SPEC NOTE: printed 719.9; recomputed 719.78.
    expect(Lmax(b, 2, WINNINGS_ONLY)).toBeCloseTo(719.779, 2);
  });

  it("even split: p* ≈ 0.98138, L_max ≈ 727.4", () => {
    // SPEC NOTE: printed p* = 0.98142 and L_max = 727.7; recomputed 0.981375 and 727.38.
    expect(pStar(EVEN_SPLIT)).toBeCloseTo(0.9906 / 1.0094, 12);
    expect(Lmax(b, 2, EVEN_SPLIT)).toBeCloseTo(727.385, 2);
  });

  it("every placement lands between winnings-only and stake-only: a revenue choice, not a solvency one", () => {
    const lo = Lmax(b, 2, WINNINGS_ONLY);
    const hi = Lmax(b, 2, STAKE_ONLY);
    for (let f = 0; f <= 1; f += 0.05) {
      const v = Lmax(b, 2, { r_a: r * f, r_b: r * (1 - f) });
      expect(v).toBeGreaterThanOrEqual(lo - 1e-9);
      expect(v).toBeLessThanOrEqual(hi + 1e-9);
    }
  });

  it("the generalised L_max equals L(q*) for any placement", () => {
    for (const rp of [STAKE_ONLY, WINNINGS_ONLY, EVEN_SPLIT]) {
      for (const n of [2, 3, 5]) expect(L(qStar(b, n, rp), b, n, rp)).toBeCloseTo(Lmax(b, n, rp), 8);
    }
  });
});

describe("S9 flatness near q*", () => {
  it("about 360 shares past q* costs one further unit (p*(1−p*) = 0.018113)", () => {
    const ps = pStar();
    // SPEC NOTE: printed 0.018109; recomputed 0.018113.
    expect(ps * (1 - ps)).toBeCloseTo(0.018113, 6);
    expect(lossDropNearPeak(360.64, b)).toBeCloseTo(1, 3);
    const qs = qStar(b, 2);
    // The exact drop is 0.91: the quadratic is an approximation and the true curve is slightly flatter past q*.
    const exact = Lmax(b, 2) - L(qs + 360.64, b, 2);
    expect(exact).toBeGreaterThan(0.85);
    expect(exact).toBeLessThan(1);
  });
});

describe("S14 depth map and impact bound", () => {
  it("σ_max/(4k) = 0.17/k", () => {
    expect(SIGMA_MAX / 4).toBeCloseTo(0.17, 15);
    for (const k of [156, 1700, 5000]) expect(impactBound(k)).toBeCloseTo(0.17 / k, 15);
  });

  it("b = k/σ makes |∂p/∂q| = p(1−p)·σ/k ≤ 0.17/k", () => {
    const k = 156;
    for (const sigma of [0.09, 0.13, 0.3, 0.68]) {
      const bb = depthFromSigma(k, sigma);
      for (const p of [0.01, 0.3, 0.5, 0.9]) {
        expect(priceSlope(p, bb)).toBeCloseTo((p * (1 - p) * sigma) / k, 14);
        expect(priceSlope(p, bb)).toBeLessThanOrEqual(impactBound(k) + 1e-15);
      }
    }
  });

  it("Q_max ≈ 46 at k = 156, Δ = 0.05; 500-share fills need k ≈ 1,700 and b ≈ 13,000 at σ = 0.130", () => {
    expect(qMaxForMove(0.05, 156)).toBeCloseTo(45.88, 2);
    expect((500 * SIGMA_MAX) / (4 * 0.05)).toBeCloseTo(1700, 9);
    expect(depthFromSigma(1700, 0.13)).toBeCloseTo(13_076.9, 1);
  });
});

describe("S15 GARCH recalibration", () => {
  it("ω = 0.00085, α + β < 1", () => {
    expect(GARCH_OMEGA).toBe(0.00085);
    expect(() => assertGarchStationary()).not.toThrow();
    expect(() => assertGarchStationary(0.1, 0.9)).toThrow();
  });

  it("long-run variance 0.017, σ ≈ 0.130 (was 0.002, ≈ 0.045 at ω = 0.0001)", () => {
    expect(longRunVariance()).toBeCloseTo(0.017, 12);
    expect(longRunSigma()).toBeCloseTo(0.1304, 4);
    expect(longRunSigma(0.0001)).toBeCloseTo(0.0447, 4);
    expect(GARCH_ALPHA + GARCH_BETA).toBeCloseTo(0.95, 15);
  });
});
