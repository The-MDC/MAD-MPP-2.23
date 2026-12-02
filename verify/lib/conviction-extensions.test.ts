/**
 * Tests for the legacy-maths port in conviction-extensions.ts.
 * Canon is read, never written: the first test fails if the fee moves.
 */
import { describe, it, expect } from "vitest";
import { PLATFORM, kellyFraction } from "./gambit-game-math";
import {
  kellyNetOfRake,
  murphyDecomposition,
  betaBinomialBaseRate,
  shinDeVig,
  stochasticDecayClamped,
  earlyBirdBonus,
  reputationMultiplier,
  timeWeightedContribution,
  effectiveAttention,
  aggregateSentiment,
  engagementVelocity,
  meetsMinimums,
  viralityEulerStep,
  projectedBrandMove,
  adRevenueLossMillions,
  projectionConfidence,
} from "./conviction-extensions";

describe("canon is untouched", () => {
  it("the fee the sizing reads is still 188 bps", () => {
    expect(PLATFORM.FEE_BPS).toBe(188);
  });
});

describe("kellyNetOfRake", () => {
  const stake = (0.6 * 0.9624 - 0.4) / 0.9624; // fee off the stake: b = (1 - 0.5 - 0.0188) / 0.5
  it("charges the fee on the stake by default and matches the worked case", () => {
    expect(kellyNetOfRake(0.6, 0.5, 1)).toBeCloseTo(stake, 10);
    expect(kellyNetOfRake(0.6, 0.5, 1)).toBeCloseTo(0.184372, 5);
    expect(kellyNetOfRake(0.6, 0.5, 1)).toBeLessThan(kellyFraction(0.6, 1, 1));
  });
  it("keeps the fee-on-winnings variant, which is milder", () => {
    const w = kellyNetOfRake(0.6, 0.5, 1, PLATFORM.FEE_BPS, "winnings");
    expect(w).toBeCloseTo(0.192336, 5);
    expect(w).toBeGreaterThan(kellyNetOfRake(0.6, 0.5, 1));
    expect(w).toBeLessThan(kellyFraction(0.6, 1, 1));
  });
  it("equals gross Kelly at a zero rake on either basis", () => {
    expect(kellyNetOfRake(0.6, 0.5, 1, 0)).toBeCloseTo(kellyFraction(0.6, 1, 1), 10);
    expect(kellyNetOfRake(0.6, 0.5, 1, 0, "winnings")).toBeCloseTo(kellyFraction(0.6, 1, 1), 10);
  });
  it("defaults to half-Kelly", () => {
    expect(kellyNetOfRake(0.6, 0.5)).toBeCloseTo(stake / 2, 10);
  });
  it("says nothing when the fee removes the edge", () => {
    // break-even after the fee is about 0.5096 on the stake basis and 0.5048 on winnings
    expect(kellyFraction(0.503, 1, 1)).toBeGreaterThan(0);
    expect(kellyNetOfRake(0.503, 0.5, 1)).toBe(0);
    expect(kellyNetOfRake(0.503, 0.5, 1, PLATFORM.FEE_BPS, "winnings")).toBe(0);
  });
  it("returns 0 when the fee alone swallows the payout, for prices outside (0,1) and for non-finite input", () => {
    expect(kellyNetOfRake(0.99, 0.99)).toBe(0); // 1 - 0.99 - 0.0188 < 0
    expect(kellyNetOfRake(0.9, 0)).toBe(0);
    expect(kellyNetOfRake(0.9, 1)).toBe(0);
    expect(kellyNetOfRake(Number.NaN, 0.5)).toBe(0);
  });
});

describe("murphyDecomposition", () => {
  it("scores a base-rate forecaster as zero skill", () => {
    const r = murphyDecomposition([0.5, 0.5, 0.5, 0.5], [1, 0, 1, 0]);
    expect(r.brier).toBeCloseTo(0.25, 10);
    expect(r.uncertainty).toBeCloseTo(0.25, 10);
    expect(r.resolution).toBeCloseTo(0, 10);
    expect(r.skill).toBeCloseTo(0, 10);
  });
  it("scores a perfect forecaster as skill 1", () => {
    const r = murphyDecomposition([1, 0, 1, 0], [1, 0, 1, 0]);
    expect(r.brier).toBe(0);
    expect(r.reliability).toBe(0);
    expect(r.skill).toBeCloseTo(1, 10);
  });
  it("closes the identity exactly when forecasts are constant inside each bin", () => {
    const f = [0.2, 0.2, 0.2, 0.2, 0.2, 0.8, 0.8, 0.8, 0.8, 0.8];
    const o = [0, 0, 0, 0, 1, 1, 1, 1, 0, 1];
    const r = murphyDecomposition(f, o);
    expect(Math.abs(r.residual)).toBeLessThan(1e-12);
    expect(r.brier).toBeCloseTo(r.reliability - r.resolution + r.uncertainty, 10);
  });
  it("never reports positive skill for a forecaster worse than the base rate, even with within-bin spread", () => {
    // Two bins; forecasts vary inside each, so (resolution - reliability) alone reads +0.19 while Brier is worse than the base rate.
    const f = [0.55, 0.0, 0.0, 0.0, 0.4, 0.0];
    const o = [1, 0, 1, 0, 0, 0];
    const r = murphyDecomposition(f, o, 2);
    expect(r.brier).toBeGreaterThan(r.uncertainty);
    expect((r.resolution - r.reliability) / r.uncertainty).toBeGreaterThan(0.1);
    expect(r.skill).toBeLessThan(0);
  });
  it("reports overconfidence as reliability error", () => {
    const r = murphyDecomposition([0.9, 0.9, 0.9, 0.9], [1, 0, 0, 0]);
    expect(r.reliability).toBeGreaterThan(0.3);
  });
  it("returns zeros for empty or mismatched input", () => {
    expect(murphyDecomposition([], []).n).toBe(0);
    expect(murphyDecomposition([0.5], [1, 0]).n).toBe(0);
  });
});

describe("betaBinomialBaseRate", () => {
  it("uses Jeffreys by default", () => {
    const r = betaBinomialBaseRate(0, 0);
    expect(r.mean).toBeCloseTo(0.5, 10);
    expect(r.weight).toBeCloseTo(1, 10);
  });
  it("shrinks small samples and trusts large ones", () => {
    const small = betaBinomialBaseRate(3, 4);
    const big = betaBinomialBaseRate(300, 400);
    expect(small.mean).toBeCloseTo(0.7, 10);
    expect(big.mean).toBeCloseTo(300.5 / 401, 10);
    expect(big.variance).toBeLessThan(small.variance);
  });
  it("clamps successes to trials", () => {
    expect(betaBinomialBaseRate(9, 4).mean).toBeCloseTo(4.5 / 5, 10);
  });
});

describe("shinDeVig", () => {
  const book = [2.0, 3.5, 4.0, 9.0];
  it("sums to 1 and finds a positive insider share", () => {
    const { probs, z } = shinDeVig(book);
    expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(z).toBeGreaterThan(0);
    expect(z).toBeLessThan(0.5);
  });
  it("puts less probability on the long shot than proportional does", () => {
    const raw = book.map((o) => 1 / o);
    const total = raw.reduce((a, b) => a + b, 0);
    const { probs } = shinDeVig(book);
    expect(probs[3]).toBeLessThan(raw[3] / total);
    expect(probs[0]).toBeGreaterThan(raw[0] / total);
  });
  it("falls back to proportional with no overround or two outcomes", () => {
    expect(shinDeVig([3, 3, 3]).z).toBe(0);
    const two = shinDeVig([1.9, 1.9]);
    expect(two.z).toBe(0);
    expect(two.probs[0]).toBeCloseTo(0.5, 10);
  });
});

describe("stochasticDecayClamped", () => {
  it("is deterministic per seed and always inside [0,1]", () => {
    const a = stochasticDecayClamped(0.1, 0.3, 5, 42);
    expect(a).toBe(stochasticDecayClamped(0.1, 0.3, 5, 42));
    for (let s = 0; s < 200; s++) {
      const v = stochasticDecayClamped(0.05, 0.9, 10, s);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it("is 1 at t = 0 and plain exponential decay at zero volatility", () => {
    expect(stochasticDecayClamped(0.2, 0.3, 0, 1)).toBe(1);
    expect(stochasticDecayClamped(0.2, 0, 3, 7)).toBeCloseTo(Math.exp(-0.6), 12);
  });
});

describe("attention, sentiment and station", () => {
  it("early-bird starts at 1.45 and fades to 1", () => {
    expect(earlyBirdBonus(0)).toBeCloseTo(1.45, 12);
    expect(earlyBirdBonus(30)).toBeLessThan(earlyBirdBonus(5));
    expect(earlyBirdBonus(1000)).toBeCloseTo(1, 6);
  });
  it("reputation is 1 with nothing and grows slowly", () => {
    expect(reputationMultiplier(0)).toBe(1);
    expect(reputationMultiplier(100)).toBeGreaterThan(reputationMultiplier(10));
    expect(reputationMultiplier(100)).toBeLessThan(4);
  });
  it("time-weighted contribution halves at the half-life and ignores the future", () => {
    const delta = 0.12;
    const half = Math.LN2 / delta;
    expect(timeWeightedContribution([{ impact: 1, t: 10 }], 10, delta)).toBeCloseTo(1, 12);
    expect(timeWeightedContribution([{ impact: 1, t: 10 - half }], 10, delta)).toBeCloseTo(0.5, 10);
    expect(timeWeightedContribution([{ impact: 5, t: 11 }], 10, delta)).toBe(0);
  });
  it("effective attention matches the closed form for constant attention", () => {
    const T = 10;
    const lambda = 0.12;
    const samples = Array.from({ length: 2001 }, (_, i) => ({ u: (i * T) / 2000, a: 1 }));
    expect(effectiveAttention(samples, T, lambda)).toBeCloseTo((1 - Math.exp(-lambda * T)) / lambda, 5);
    expect(effectiveAttention([{ u: 1, a: 1 }], T, lambda)).toBe(0);
  });
  it("sentiment decays without conviction and recharges with it", () => {
    expect(aggregateSentiment(100, 10, [])).toBeCloseTo(100 * Math.exp(-1.5), 10);
    expect(aggregateSentiment(100, 10, [{ psi: 1, conv: 50 }])).toBeGreaterThan(aggregateSentiment(100, 10, []));
    expect(aggregateSentiment(100, 10, [{ psi: 1, conv: 50, cardMultiplier: 2 }])).toBeGreaterThan(
      aggregateSentiment(100, 10, [{ psi: 1, conv: 50 }]),
    );
  });
  it("velocity and the minimum gate behave", () => {
    expect(engagementVelocity(0.2, 2, 3)).toBeCloseTo(1.2, 12);
    expect(engagementVelocity(-1, 2, 3)).toBe(0);
    expect(meetsMinimums(5, 2, 3, 2)).toBe(true);
    expect(meetsMinimums(2, 2, 3, 2)).toBe(false);
  });
  it("the virality step saturates at the ceiling", () => {
    let i = 1;
    for (let n = 0; n < 5000; n++) i = viralityEulerStep(i, 0.1, 0.5, 1, 100, 0.3, 0.5);
    expect(i).toBeLessThanOrEqual(100);
    expect(i).toBeGreaterThan(99);
    expect(viralityEulerStep(100, 1, 1, 1, 100, 1, 1)).toBe(100);
  });
});

describe("§12b projections", () => {
  it("follow the spec and hold sigma inside the canon band", () => {
    expect(projectedBrandMove(50, 0.3)).toBeCloseTo(0.285, 12);
    expect(adRevenueLossMillions(100, 0.68)).toBeCloseTo(61.2, 10);
    expect(projectedBrandMove(50, 0.01)).toBeCloseTo(50 * PLATFORM.SIGMA_MIN * 0.019, 12);
    expect(adRevenueLossMillions(50, 5)).toBeCloseTo(50 * PLATFORM.SIGMA_MAX * 0.9, 10);
    expect(projectionConfidence(100)).toBeCloseTo(90, 10);
    expect(projectionConfidence(-20)).toBeCloseTo(58, 10);
  });
});
