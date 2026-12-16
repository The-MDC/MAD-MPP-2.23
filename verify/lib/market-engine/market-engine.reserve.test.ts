/**
 * S9 as decided 2026-12-15: the reserve computation, the derived subsidy, and the cross-check between the summed
 * shortfall and the LMSR loss bounds (L_max and b·ln n).
 */
import { describe, expect, it } from "vitest";
import {
  C,
  L,
  Lmax,
  STAKE_ONLY,
  ReserveShortfallError,
  applyUngated,
  assertReserveCovers,
  averagePrice,
  belowBreakEven,
  chargeFor,
  fillShortfall,
  grossExposure,
  pStar,
  qStar,
  requiredReserve,
  shortfallPerUnit,
  subsidyDue,
  worstCaseLoss,
  type Book,
  type ReservePosition,
} from "./index";

const b = 1200;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Buy along a path from an empty book. Returns the book, the cash collected, the positions and the summed shortfall. */
function walk(n: number, fills: ReadonlyArray<{ i: number; dq: number }>) {
  let book: Book = { q: new Array(n).fill(0), b };
  let cash = 0;
  let summed = 0;
  const positions: ReservePosition[] = [];
  for (const f of fills) {
    const next = applyUngated(book, [f]);
    cash += chargeFor(book, next, f.dq, STAKE_ONLY);
    summed += fillShortfall(book, next, f.dq);
    positions.push({ units: f.dq, price: averagePrice(book, next, f.dq) });
    book = next;
  }
  return { book, cash, summed, positions };
}

describe("shortfall per unit = max(0, 1 − p(1+r)) on stake", () => {
  it("is 0.4906 at p = 0.5, so 100 units at 0.5 need 49.06 of reserve", () => {
    expect(shortfallPerUnit(0.5)).toBeCloseTo(0.4906, 12);
    expect(requiredReserve([{ units: 100, price: 0.5 }])).toBeCloseTo(49.06, 10);
  });

  it("is zero at and above p* and positive below it", () => {
    expect(shortfallPerUnit(pStar())).toBeCloseTo(0, 15);
    expect(shortfallPerUnit(0.99)).toBe(0);
    expect(shortfallPerUnit(0.98)).toBeGreaterThan(0);
    expect(belowBreakEven(0.98)).toBe(true);
    expect(belowBreakEven(0.99)).toBe(false);
  });

  it("refuses a price outside [0, 1] or negative units rather than clamping", () => {
    expect(() => shortfallPerUnit(1.2)).toThrow(RangeError);
    expect(() => shortfallPerUnit(NaN)).toThrow(RangeError);
    expect(() => requiredReserve([{ units: -1, price: 0.5 }])).toThrow(RangeError);
  });

  it("a fill's shortfall is units × shortfall at its average price ΔC/Δq", () => {
    const before: Book = { q: [0, 0], b };
    const after = applyUngated(before, [{ i: 0, dq: 400 }]);
    const avg = (C(after) - C(before)) / 400;
    expect(fillShortfall(before, after, 400)).toBeCloseTo(400 * shortfallPerUnit(avg), 9);
  });
});

describe("reserve check and the derived subsidy", () => {
  it("passes at exactly the required amount and refuses one unit short", () => {
    expect(() => assertReserveCovers(49.06, 49.06)).not.toThrow();
    expect(() => assertReserveCovers(48.06, 49.06)).toThrow(ReserveShortfallError);
  });

  it("the subsidy due is what tops the reserve up to the required amount, never a fixed number", () => {
    expect(subsidyDue(30, 49.06)).toBeCloseTo(19.06, 10);
    expect(subsidyDue(60, 49.06)).toBe(0);
    const quiet = walk(2, [{ i: 0, dq: 100 }]);
    const busy = walk(2, Array.from({ length: 40 }, (_, k) => ({ i: k % 2, dq: 100 })));
    expect(subsidyDue(0, busy.summed)).toBeGreaterThan(10 * subsidyDue(0, quiet.summed));
  });
});

describe("cross-check: summed shortfall against L(q), L_max and b·ln n", () => {
  it("one outcome bought below p*: the summed shortfall equals L(q) exactly, however the buy is split", () => {
    const q = 3000;
    expect(q).toBeLessThan(qStar(b, 2));
    for (const pieces of [1, 7, 60]) {
      const w = walk(2, Array.from({ length: pieces }, () => ({ i: 0, dq: q / pieces })));
      expect(w.summed).toBeCloseTo(L(q, b, 2), 8);
      expect(requiredReserve(w.positions)).toBeCloseTo(w.summed, 8);
      expect(worstCaseLoss(w.book, w.cash)).toBeCloseTo(L(q, b, 2), 8);
    }
  });

  it("at q* the summed shortfall reaches L_max = 734.99 (the printed 735.5 is wrong), below b·ln 2 = 831.78", () => {
    const qs = qStar(b, 2);
    const w = walk(2, Array.from({ length: 50 }, () => ({ i: 0, dq: qs / 50 })));
    expect(w.summed).toBeCloseTo(Lmax(b, 2), 6);
    expect(Lmax(b, 2)).toBeCloseTo(734.9921215366114, 9);
    expect(Math.abs(Lmax(b, 2) - 735.5)).toBeGreaterThan(0.5); // 735.5 is wrong; see the RECONCILED note in bounds.ts
    expect(L(qStar(b, 2), b, 2)).toBeCloseTo(Lmax(b, 2), 9); // third independent route to 734.99
    expect(Lmax(b, 2)).toBeLessThan(grossExposure(b, 2));
    expect(grossExposure(b, 2)).toBeCloseTo(831.7766166719343, 9);
  });

  it("past q* the true loss falls but the summed shortfall stays at L_max (clipping keeps it safe)", () => {
    const qs = qStar(b, 2);
    const w = walk(2, [{ i: 0, dq: qs }, { i: 0, dq: 2000 }]);
    expect(w.summed).toBeCloseTo(Lmax(b, 2), 6);
    expect(worstCaseLoss(w.book, w.cash)).toBeLessThan(w.summed);
  });

  it("SPEC NOTE: outcomes are mutually exclusive, so the sum overstates a two-sided book", () => {
    const w = walk(2, [{ i: 0, dq: 100 }, { i: 1, dq: 100 }]);
    expect(w.summed).toBeCloseTo(98.12, 9); // 200 − 1.0188 × 100
    expect(worstCaseLoss(w.book, w.cash)).toBeCloseTo(-1.88, 9); // surplus whichever side wins
  });

  it("random buy paths: worst-case loss ≤ L_max ≤ b·ln n, and the sum is never below the worst case", () => {
    const rand = rng(9);
    let sumAboveGross = 0;
    for (let t = 0; t < 400; t++) {
      const n = 2 + Math.floor(rand() * 4);
      const fills = Array.from({ length: 1 + Math.floor(rand() * 30) }, () => ({ i: Math.floor(rand() * n), dq: rand() * 1500 + 1 }));
      const w = walk(n, fills);
      const worst = worstCaseLoss(w.book, w.cash);
      expect(worst).toBeLessThanOrEqual(Lmax(b, n) + 1e-6);
      expect(Lmax(b, n)).toBeLessThan(grossExposure(b, n));
      expect(w.summed + 1e-6).toBeGreaterThanOrEqual(worst);
      if (w.summed > grossExposure(b, n)) sumAboveGross++;
    }
    // Volume pushes the summed rule past b·ln n on some paths; the exact worst case never gets there.
    expect(sumAboveGross).toBeGreaterThan(0);
  });
});

describe("SPEC NOTE: the summed rule depends on how a buy is split", () => {
  it("one buy to 6,000 nets lower than the same 6,000 bought in 50 pieces, which reaches L_max", () => {
    const one = walk(2, [{ i: 0, dq: 6000 }]);
    const many = walk(2, Array.from({ length: 50 }, () => ({ i: 0, dq: 120 })));
    expect(many.summed).toBeCloseTo(Lmax(b, 2), 0);
    expect(one.summed).toBeLessThan(many.summed);
    expect(worstCaseLoss(one.book, one.cash)).toBeCloseTo(worstCaseLoss(many.book, many.cash), 6);
  });
});
