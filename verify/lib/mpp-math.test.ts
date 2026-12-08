import { describe, expect, it } from "vitest";
import { accountPayoutFactor, calculateBookPrice, calculateConviction, generateStochasticSeries } from "./mpp-math";

/**
 * Remediation item 1: the public price must be a function of book state only. Both halves have to hold, or the fix
 * has only moved the hole: the price ignores who is asking, AND the account attributes still change that account's
 * own payoff.
 *
 * THIS FILE MUST STAY UNDER `lib/` — vitest's `include` is `lib/**\/*.test.ts`.
 */
// A small deterministic generator, so a failure is reproducible.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

describe("book price vs account payoff", () => {
  it("the public price takes no account attribute at all (same state, same number, for any pair of accounts)", () => {
    expect(calculateBookPrice.length).toBe(6); // floor, conviction, slope, elasticity, epoch, maxEpochs — no multiplier
    const r = rng(2023);
    for (let i = 0; i < 500; i++) {
      const args = [1 + r() * 10, r() * 1e5, r() * 0.5, r() * 40, Math.floor(r() * 50), 50 + Math.floor(r() * 50)] as const;
      const a = calculateBookPrice(...args);
      const b = calculateBookPrice(...args);
      expect(a).toBe(b);
      expect(Number.isFinite(a)).toBe(true);
    }
  });

  it("account attributes DO change the account's own payoff, in the multiplier's direction", () => {
    expect(accountPayoutFactor(1)).toBe(1);
    expect(accountPayoutFactor(2)).toBeGreaterThan(accountPayoutFactor(1.5));
    expect(accountPayoutFactor(1.5)).toBeGreaterThan(accountPayoutFactor(1));
    const r = rng(7);
    for (let i = 0; i < 200; i++) {
      const lo = 1 + r();
      const hi = lo + 0.01 + r();
      expect(accountPayoutFactor(hi)).toBeGreaterThan(accountPayoutFactor(lo));
    }
  });

  it("the simulator quotes the book price: the multiplier moves conviction, never the formula", () => {
    const params = {
      currentStake: 1000, userMultiplier: 1.5, alpha: 0.12, baseThreshold: 900, governanceWeight: 40,
      simulatedEpochs: 20, bondingPriceFloor: 120, pricingSlope: 0.85, elasticity: 4.5,
    };
    for (const point of generateStochasticSeries(params)) {
      const conviction = calculateConviction(params.currentStake, params.userMultiplier, params.alpha, point.epoch);
      const book = calculateBookPrice(120, conviction, 0.85, 4.5, point.epoch, 20);
      expect(point.mppPrice).toBeCloseTo(book, 2);
    }
  });
});
