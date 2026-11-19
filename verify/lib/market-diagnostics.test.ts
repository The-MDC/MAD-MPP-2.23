import { describe, expect, it } from "vitest";
import {
  aggregate,
  countWindows,
  hawkesBranchingFromCounts,
  hillEstimator,
  hillStability,
  kyleLambda,
  lambdaWindowSensitivity,
  pearson,
  simulateHawkes,
  tailDependence,
  varianceFinite,
} from "./market-diagnostics";
import { mulberry32 } from "./revenue-model";

function normal(rnd: () => number): () => number {
  return () => Math.sqrt(-2 * Math.log(Math.max(rnd(), 1e-12))) * Math.cos(2 * Math.PI * rnd());
}

describe("Kyle's lambda", () => {
  const z = normal(mulberry32(5));
  const T = 4000;
  const flow = Array.from({ length: T }, () => z());
  const TRUE = 0.37;
  const dp = flow.map((x) => TRUE * x + 0.5 * z());

  it("recovers the true price impact from simulated flow, within three standard errors", () => {
    const r = kyleLambda(dp, flow);
    expect(Math.abs(r.lambda - TRUE)).toBeLessThan(3 * r.se);
    expect(Math.abs(r.lambda - TRUE)).toBeLessThan(0.03);
  });

  it("tells informed flow (high lambda) from noise flow (lambda near zero)", () => {
    const noise = flow.map(() => 0.5 * z());
    expect(kyleLambda(noise, flow).lambda).toBeLessThan(0.05);
    expect(kyleLambda(dp, flow).lambda).toBeGreaterThan(0.3);
  });

  it("is stable across aggregation windows when the model is right (sensitivity ratio under 1.3)", () => {
    const s = lambdaWindowSensitivity(dp, flow, [1, 2, 5, 10]);
    expect(s.ratio).toBeLessThan(1.3);
  });

  it("cannot be estimated from constant flow or from fewer than three points, and says so", () => {
    expect(kyleLambda([1, 2, 3, 4], [1, 1, 1, 1]).se).toBe(Infinity);
    expect(kyleLambda([1, 2], [1, 2]).n).toBe(2);
    expect(kyleLambda([1, 2], [1, 2]).se).toBe(Infinity);
  });

  it("aggregate drops a trailing partial window", () => {
    expect(aggregate([1, 2, 3, 4, 5], 2)).toEqual([3, 7]);
  });
});

describe("Hill estimator and the finite-variance test", () => {
  const pareto = (alpha: number, n: number, seed: number): number[] => {
    const rnd = mulberry32(seed);
    return Array.from({ length: n }, () => Math.pow(1 - rnd(), -1 / alpha));
  };

  it("recovers a tail index of 3 from a Pareto sample, and the variance is finite", () => {
    const a = hillEstimator(pareto(3, 20000, 1), 800);
    expect(a).toBeGreaterThan(2.7);
    expect(a).toBeLessThan(3.3);
    expect(varianceFinite(a)).toBe(true);
  });

  it("recovers a tail index of 1.5, and says the variance does not exist", () => {
    const a = hillEstimator(pareto(1.5, 20000, 2), 800);
    expect(a).toBeGreaterThan(1.3);
    expect(a).toBeLessThan(1.7);
    expect(varianceFinite(a)).toBe(false);
  });

  it("reads as flat across thresholds for a true power law (stability)", () => {
    const st = hillStability(pareto(3, 40000, 3), [400, 800, 1600]);
    const vals = st.map((s) => s.alpha);
    expect(Math.max(...vals) - Math.min(...vals)).toBeLessThan(0.5);
  });

  it("returns NaN for an impossible k or a sample with no positive values", () => {
    expect(Number.isNaN(hillEstimator([1, 2, 3], 3))).toBe(true);
    expect(Number.isNaN(hillEstimator([-1, -2, 0], 1))).toBe(true);
    expect(varianceFinite(Number.NaN)).toBe(false);
  });
});

describe("tail dependence against Pearson correlation", () => {
  const z = normal(mulberry32(8));
  const n = 20000;
  const x = Array.from({ length: n }, () => z());

  it("comonotone series are fully tail dependent", () => {
    const t = tailDependence(x, x, 0.95);
    expect(t.upper).toBeCloseTo(1, 6);
    expect(t.lower).toBeCloseTo(1, 6);
  });

  it("independent series sit near 1 − u", () => {
    const y = Array.from({ length: n }, () => z());
    const t = tailDependence(x, y, 0.95);
    expect(t.upper).toBeLessThan(0.1);
  });

  it("A pair with zero correlation can still fail together: Y = ±X has Pearson near 0 and upper tail dependence near 0.5", () => {
    const rnd = mulberry32(9);
    const y = x.map((v) => (rnd() < 0.5 ? v : -v));
    expect(Math.abs(pearson(x, y))).toBeLessThan(0.03);
    const t = tailDependence(x, y, 0.95);
    expect(t.upper).toBeGreaterThan(0.4);
    expect(t.upper).toBeLessThan(0.6);
  });

  it("tied values share a rank: a constant series has no tail, so it cannot look dependent on anything", () => {
    const flat = new Array<number>(500).fill(7);
    const rising = Array.from({ length: 500 }, (_, i) => i);
    expect(Number.isNaN(tailDependence(flat, rising, 0.95).upper)).toBe(true);
    expect(Number.isNaN(tailDependence(rising, flat, 0.95).upper)).toBe(false); // Y is flat: no one beyond its tail
    expect(tailDependence(rising, flat, 0.95).upper).toBe(0);
  });

  it("returns NaN for too little data or a silly quantile", () => {
    expect(Number.isNaN(tailDependence([1, 2, 3], [1, 2, 3]).upper)).toBe(true);
    expect(Number.isNaN(tailDependence(x, x, 0.2).upper)).toBe(true);
  });
});

describe("Hawkes branching ratio (moment estimate, validated on synthetic streams with a known ratio)", () => {
  const T = 30000;
  const W = 100;

  it("a Poisson stream (n = 0) reads near 0", () => {
    const counts = countWindows(simulateHawkes({ mu: 1, n: 0, beta: 1, T, seed: 1 }), T, W);
    expect(hawkesBranchingFromCounts(counts)).toBeLessThan(0.1);
  });

  it("recovers a true ratio of 0.5 within 0.12", () => {
    const counts = countWindows(simulateHawkes({ mu: 0.5, n: 0.5, beta: 1, T, seed: 2 }), T, W);
    const est = hawkesBranchingFromCounts(counts);
    expect(Math.abs(est - 0.5)).toBeLessThan(0.12);
  });

  it("recovers a true ratio of 0.8 within 0.12, and orders 0.5 below 0.8", () => {
    const e8 = hawkesBranchingFromCounts(countWindows(simulateHawkes({ mu: 0.2, n: 0.8, beta: 1, T, seed: 3 }), T, W));
    const e5 = hawkesBranchingFromCounts(countWindows(simulateHawkes({ mu: 0.5, n: 0.5, beta: 1, T, seed: 2 }), T, W));
    expect(Math.abs(e8 - 0.8)).toBeLessThan(0.12);
    expect(e5).toBeLessThan(e8);
  });

  it("the simulated stream has the expected event rate μ/(1 − n)", () => {
    const times = simulateHawkes({ mu: 0.5, n: 0.5, beta: 1, T, seed: 2 });
    expect(times.length / T).toBeGreaterThan(0.9);
    expect(times.length / T).toBeLessThan(1.1);
  });

  it("refuses a supercritical or invalid process instead of running without end", () => {
    expect(() => simulateHawkes({ mu: 1, n: 1.2, beta: 1, T: 100, seed: 1 })).toThrow(RangeError);
    expect(() => simulateHawkes({ mu: 0, n: 0.5, beta: 1, T: 100, seed: 1 })).toThrow(RangeError);
  });

  it("returns NaN with too few windows and 0 for an empty stream", () => {
    expect(Number.isNaN(hawkesBranchingFromCounts([1, 2, 3]))).toBe(true);
    expect(hawkesBranchingFromCounts(new Array<number>(20).fill(0))).toBe(0);
  });
});
