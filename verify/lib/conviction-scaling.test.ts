import { describe, expect, it } from "vitest";
import {
  CANONICAL_EXPONENTS,
  convictionCore,
  convictionNormalised,
  homogeneityDegree,
  measuredScale,
  normalisedExponents,
  scaleFactor,
} from "./conviction-scaling";
import { calculateConviction } from "./gambit-game-math";

describe("MADConv homogeneity", () => {
  it("the shipped exponents sum to 4.70", () => {
    expect(homogeneityDegree(CANONICAL_EXPONENTS)).toBeCloseTo(4.7, 12);
  });

  it("the shipped function is homogeneous of degree 4.70: doubling gives x25.99, ten times gives x50,119", () => {
    expect(measuredScale(2, 21, 120, 2.4, 1.1)).toBeCloseTo(Math.pow(2, 4.7), 9);
    expect(measuredScale(10, 21, 120, 2.4, 1.1)).toBeCloseTo(Math.pow(10, 4.7), 6);
    expect(Math.pow(2, 4.7)).toBeGreaterThan(25.9);
    expect(Math.pow(2, 4.7)).toBeLessThan(26.1);
  });

  it("the shipped function is NOT homogeneous of degree 1 (the failing test the founder's choice turns green)", () => {
    expect(measuredScale(2, 21, 120, 2.4, 1.1)).not.toBeCloseTo(2, 1);
  });

  it("Option A: the normalised exponents sum to 1 and match the published values", () => {
    const e = normalisedExponents();
    expect(homogeneityDegree(e)).toBeCloseTo(1, 12);
    expect(e.t).toBeCloseTo(0.2872, 4);
    expect(e.c).toBeCloseTo(0.1596, 4);
    expect(e.d).toBeCloseTo(0.3085, 4);
    expect(e.p).toBeCloseTo(0.2447, 4);
  });

  it("Option A: doubling every input doubles the score, for random inputs", () => {
    for (const [t, c, d, p] of [[21, 120, 2.4, 1.1], [3, 9, 0.7, 2], [88, 5, 4.4, 0.3]] as const) {
      expect(convictionNormalised(2 * t, 2 * c, 2 * d, 2 * p) / convictionNormalised(t, c, d, p)).toBeCloseTo(2, 9);
    }
  });

  it("the normalised core with canonical exponents reproduces calculateConviction's core", () => {
    expect(convictionCore(21, 120, 2.4, 1.1, CANONICAL_EXPONENTS)).toBeCloseTo(calculateConviction(21, 120, 2.4, 1.1, 1, 1), 6);
  });

  it("a position ten times larger scores about 50,000 times more at 4.70 and exactly 10 times at degree 1", () => {
    expect(scaleFactor(10, 4.7)).toBeGreaterThan(50000);
    expect(scaleFactor(10, 1)).toBe(10);
  });

  it("is safe on bad input: negatives and non-finite values give 0 or the identity, never NaN", () => {
    expect(convictionNormalised(-1, 5, 5, 5)).toBe(0);
    expect(convictionNormalised(2, 2, 2, 2, Number.NaN, Number.NaN)).toBeCloseTo(2, 9);
    expect(scaleFactor(-3, 4.7)).toBe(0);
  });
});
