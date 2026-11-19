import { describe, expect, it } from "vitest";
import { legacyPathCost, logSumExp, marginalCost, openInterest, pathCost, potential, tradeCost } from "./path-independent-cost";
import { mulberry32 } from "./revenue-model";

const B = 1200;

/** Cumulative states reached by applying `trades` (each a share vector to add) in `order`. */
function statesFor(trades: number[][], order: number[]): number[][] {
  const out: number[][] = [];
  let q = [0, 0];
  for (const i of order) {
    const t = trades[i]!;
    q = [q[0]! + t[0]!, q[1]! + t[1]!];
    out.push(q);
  }
  return out;
}

function shuffle(n: number, rnd: () => number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

describe("path independence (the invariant, then the control)", () => {
  it("any order of the same trades costs the same, within 1e-9, over 300 random trade sets", () => {
    const rnd = mulberry32(2026);
    for (let k = 0; k < 300; k++) {
      const trades = Array.from({ length: 7 }, () => [Math.floor(rnd() * 800) + 1, Math.floor(rnd() * 800) + 1]);
      const base = pathCost([0, 0], statesFor(trades, [0, 1, 2, 3, 4, 5, 6]), B);
      const other = pathCost([0, 0], statesFor(trades, shuffle(7, rnd)), B);
      expect(Math.abs(base - other)).toBeLessThan(1e-9);
    }
  });

  it("the total is exactly the potential difference, whatever the route", () => {
    const trades = [[300, 0], [0, 500], [700, 200]];
    const total = pathCost([0, 0], statesFor(trades, [2, 0, 1]), B);
    expect(total).toBeCloseTo(potential([1000, 700], B) - potential([0, 0], B), 9);
  });

  it("CONTROL: the rule in use today is path dependent on the same trades (this must differ)", () => {
    const rnd = mulberry32(7);
    let worst = 0;
    for (let k = 0; k < 100; k++) {
      const trades = Array.from({ length: 6 }, () => [Math.floor(rnd() * 800) + 10, Math.floor(rnd() * 800) + 10]);
      const a = legacyPathCost([0, 0], statesFor(trades, [0, 1, 2, 3, 4, 5]), B, 5000);
      const b = legacyPathCost([0, 0], statesFor(trades, [5, 3, 1, 0, 4, 2]), B, 5000);
      worst = Math.max(worst, Math.abs(a - b));
    }
    expect(worst).toBeGreaterThan(1e-3);
  });

  it("buying never costs less than nothing, and a round trip returns exactly to zero", () => {
    expect(tradeCost([0, 0], [400, 0], B)).toBeGreaterThan(0);
    expect(tradeCost([400, 0], [0, 0], B)).toBeLessThan(0);
    expect(tradeCost([400, 0], [900, 100], B) + tradeCost([900, 100], [400, 0], B)).toBeCloseTo(0, 9);
  });

  it("returns 0 for an empty book or a non-positive b rather than NaN", () => {
    expect(potential([], B)).toBe(0);
    expect(potential([1, 2], 0)).toBe(0);
    expect(Number.isFinite(logSumExp([1e6, 0], B))).toBe(true); // the shift keeps it finite where the naive form overflows
  });
});

describe("the maker's loss under the proposal (found in the maths audit)", () => {
  it("is bounded by b·ln n, not alpha·b·ln n: the potential starts at alpha(0) = 1 and alpha(N) >= 1 only adds revenue", () => {
    const rnd = mulberry32(17);
    for (let k = 0; k < 5000; k++) {
      const q = [rnd() * 9000, rnd() * 9000];
      const revenue = potential(q, B) - potential([0, 0], B);
      expect(Math.max(...q) - revenue).toBeLessThanOrEqual(B * Math.log(2) + 1e-9);
    }
  });
});

describe("the price of the fix", () => {
  it("the marginal cost matches a finite difference of the potential", () => {
    const q = [3000, 500];
    const h = 1e-4;
    const num = (potential([q[0]! + h, q[1]!], B) - potential([q[0]! - h, q[1]!], B)) / (2 * h);
    expect(marginalCost(q, B, 0).total).toBeCloseTo(num, 6);
  });

  it("the extra α′ term is about 1.9% of the softmax part at q = (3000, 500), and shrinks as the book grows", () => {
    const small = marginalCost([3000, 500], B, 0);
    expect(small.alphaPart / small.softmaxPart).toBeGreaterThan(0.017);
    expect(small.alphaPart / small.softmaxPart).toBeLessThan(0.021);
    const large = marginalCost([300000, 50000], B, 0);
    expect(large.alphaPart / large.softmaxPart).toBeLessThan(small.alphaPart / small.softmaxPart);
  });

  it("open interest counts shares outstanding and ignores negatives and non-finite values", () => {
    expect(openInterest([100, -50, 25])).toBe(125);
    expect(openInterest([Number.NaN, 10, Infinity])).toBe(10);
  });
});
