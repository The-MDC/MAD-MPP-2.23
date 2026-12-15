import { describe, expect, it } from "vitest";
import { PLATFORM, SIGMA_SOFT_WIDTH, garchAmplification } from "./gambit-game-math";
import { amplificationSoft, hardBound, slopeAt, softBound } from "./volatility-bound";

const LO = PLATFORM.SIGMA_MIN;
const HI = PLATFORM.SIGMA_MAX;
const W = SIGMA_SOFT_WIDTH;
const N = 100_000;
const X0 = -0.3;
const X1 = 1.1;
const STEP = (X1 - X0) / N;

/** Sweep f over the 100,000-point grid and report the properties the maths file lists as proof obligations. */
function sweep(f: (x: number) => number, from = X0, to = X1) {
  let continuousViolations = 0;
  let nondecreasingViolations = 0;
  let minSlope = Infinity;
  let maxSlope = -Infinity;
  let maxSlopeJump = 0;
  let prevY = f(from);
  let prevSlope: number | null = null;
  const n = Math.round((to - from) / STEP);
  for (let i = 1; i <= n; i++) {
    const x = from + i * STEP;
    const y = f(x);
    const s = (y - prevY) / STEP;
    if (y < prevY) nondecreasingViolations++;
    if (Math.abs(y - prevY) > STEP * 1.0000001) continuousViolations++; // slope <= 1 means a step of h moves f by at most h
    minSlope = Math.min(minSlope, s);
    maxSlope = Math.max(maxSlope, s);
    if (prevSlope !== null) maxSlopeJump = Math.max(maxSlopeJump, Math.abs(s - prevSlope));
    prevSlope = s;
    prevY = y;
  }
  return { continuousViolations, nondecreasingViolations, minSlope, maxSlope, maxSlopeJump };
}

describe("soft bound: the proof obligations, over a 100,000-point sweep", () => {
  const soft = sweep(softBound);

  it("is continuous (it never moves by more than the step: slope at most 1)", () => {
    expect(soft.continuousViolations).toBe(0);
  });

  it("never decreases anywhere", () => {
    expect(soft.nondecreasingViolations).toBe(0);
  });

  it("is strictly increasing with no dead zone within ten widths of either edge (slope stays above 1e-6)", () => {
    const near = sweep(softBound, LO - 10 * W, HI + 10 * W);
    expect(near.minSlope).toBeGreaterThan(1e-6);
  });

  it("has its derivative bounded above by 1, so the price move per tick is capped", () => {
    expect(soft.maxSlope).toBeLessThanOrEqual(1.000001);
  });

  it("is C1: the slope has no jump at the edges (the largest step in slope is tiny)", () => {
    const edges = [LO, HI].map((e) => sweep(softBound, e - 5 * W, e + 5 * W).maxSlopeJump);
    for (const j of edges) expect(j).toBeLessThan(2e-3);
  });

  it("stays strictly inside (0.09, 0.68) for every input in the sweep", () => {
    for (let i = 0; i <= N; i += 7) {
      const y = softBound(X0 + i * STEP);
      expect(y).toBeGreaterThan(LO - 1e-12);
      expect(y).toBeLessThan(HI + 1e-12);
    }
    expect(softBound(0.3)).toBeGreaterThan(LO);
    expect(softBound(5)).toBeLessThanOrEqual(HI);
  });

  it("tracks the raw estimate closely in the middle of the band (slope near 1)", () => {
    expect(slopeAt(softBound, 0.4)).toBeGreaterThan(0.999);
  });
});

describe("CONTROL: the old hard clamp fails the same obligations (these must fail)", () => {
  const hard = sweep(hardBound);

  it("has a dead zone: the slope is exactly 0 beyond the edge", () => {
    expect(sweep(hardBound, HI + 0.01, HI + 0.2).minSlope).toBe(0);
  });

  it("has a kink: the slope jumps from 1 to 0 at the edge", () => {
    expect(hard.maxSlopeJump).toBeGreaterThanOrEqual(0.5);
  });

  it("is continuous and nondecreasing, so those two properties alone do not separate the two designs", () => {
    expect(hard.continuousViolations).toBe(0);
    expect(hard.nondecreasingViolations).toBe(0);
  });
});

describe("amplification", () => {
  it("the soft version is strictly increasing across the whole band and bounded by 1.544", () => {
    let prev = amplificationSoft(0);
    for (let x = 0.001; x <= 1; x += 0.001) {
      const a = amplificationSoft(x);
      expect(a).toBeGreaterThan(prev);
      expect(a).toBeLessThan(1 + PLATFORM.GARCH_AMP_COEFF * HI + 1e-9);
      prev = a;
    }
  });

  it("the shipped garchAmplification is now the soft map: no dead zone above the ceiling (S24 parity)", () => {
    // Was the control that had to fail: garchAmplification(0.7) === garchAmplification(0.9) under the hard clamp.
    expect(garchAmplification(0.7)).toBeLessThan(garchAmplification(0.9));
    expect(hardBound(0.7)).toBe(hardBound(0.9)); // the hard clamp stays here only as the control
    for (let x = -0.5; x <= 1.5; x += 0.01) expect(garchAmplification(x)).toBe(amplificationSoft(x));
  });
});
