import { describe, expect, it } from "vitest";
import { acceptTrade, canOpenBook, lossCover, makerExposure, revenueCollected, rollLeg, worstCaseLoss } from "./inventory-bound";
import { mulberry32 } from "./revenue-model";

describe("the worst case", () => {
  it("is about 1,030 $MADx for a binary book at b = 1,200 and 60,000 of volume, and 1,318 / 1,664 / 1,931 at alpha = 1 for n = 3 / 4 / 5", () => {
    expect(worstCaseLoss(1200, 2, 60_000)).toBeGreaterThan(1025);
    expect(worstCaseLoss(1200, 2, 60_000)).toBeLessThan(1035);
    expect(worstCaseLoss(1200, 3, 0)).toBeCloseTo(1318.3, 0);
    expect(worstCaseLoss(1200, 4, 0)).toBeCloseTo(1663.6, 0);
    expect(worstCaseLoss(1200, 5, 0)).toBeCloseTo(1931.3, 0);
  });

  it("is zero for degenerate inputs rather than NaN", () => {
    expect(worstCaseLoss(0, 2, 10)).toBe(0);
    expect(worstCaseLoss(1200, 1, 10)).toBe(0);
  });

  it("the cover is legs open at once times the per-leg worst case", () => {
    expect(lossCover({ b: 1200, n: 2, volume: 60_000, legsOpen: 3 })).toBeCloseTo(3 * worstCaseLoss(1200, 2, 60_000), 9);
    expect(lossCover({ b: 1200, n: 2, volume: 60_000, legsOpen: -2 })).toBe(0);
  });

  it("INVARIANT: the maker's exposure never exceeds alpha·b·ln n, over 20,000 random states", () => {
    const rnd = mulberry32(99);
    const b = 1200;
    for (let k = 0; k < 20_000; k++) {
      const n = 2 + Math.floor(rnd() * 4);
      const alpha = 1 + rnd() * 0.5;
      const q = Array.from({ length: n }, () => rnd() * 8000);
      expect(makerExposure(q, b, alpha)).toBeLessThanOrEqual(alpha * b * Math.log(n) + 1e-9);
    }
  });

  it("an empty book has no exposure and collects nothing", () => {
    expect(makerExposure([0, 0], 1200, 1.2)).toBeCloseTo(0, 9);
    expect(revenueCollected([0, 0], 1200, 1.2)).toBeCloseTo(0, 9);
  });
});

describe("the cap", () => {
  it("refuses a trade that would push exposure past the cap, and a refused trade changes nothing", () => {
    const q = [0, 0];
    const r = acceptTrade({ q, trade: [900, 0], b: 1200, alpha: 1.2, cap: 200 }); // exposure after this trade is about 260
    expect(r.ok).toBe(false);
    expect(q).toEqual([0, 0]);
  });

  it("still lets a trade through that lowers exposure when the book is already over the cap", () => {
    const q = [900, 0];
    const over = makerExposure(q, 1200, 1.2);
    expect(over).toBeGreaterThan(200);
    // buying the other side lowers the worst case: it must not be refused
    expect(acceptTrade({ q, trade: [0, 300], b: 1200, alpha: 1.2, cap: 200 }).ok).toBe(true);
    // adding to the heavy side raises it: refused
    expect(acceptTrade({ q, trade: [100, 0], b: 1200, alpha: 1.2, cap: 200 }).ok).toBe(false);
  });

  it("refuses negative and mismatched trades", () => {
    expect(acceptTrade({ q: [10, 10], trade: [-50, 0], b: 1200, alpha: 1, cap: 1e9 }).ok).toBe(false);
    expect(acceptTrade({ q: [10, 10], trade: [1], b: 1200, alpha: 1, cap: 1e9 }).ok).toBe(false);
  });

  it("INVARIANT: an adversary walking the book never gets exposure past the cap, over 5,000 attempted trades", () => {
    const rnd = mulberry32(4);
    const cap = 150; // below the theoretical bound (about 395), so the cap is what binds
    let q = [0, 0, 0];
    let accepted = 0;
    let refused = 0;
    for (let i = 0; i < 5000; i++) {
      const trade = q.map(() => (rnd() < 0.5 ? rnd() * 600 : 0));
      const r = acceptTrade({ q, trade, b: 300, alpha: 1.2, cap });
      if (r.ok) {
        q = r.q;
        accepted++;
        expect(makerExposure(q, 300, 1.2)).toBeLessThanOrEqual(cap + 1e-9);
      } else refused++;
    }
    expect(accepted).toBeGreaterThan(0);
    expect(refused).toBeGreaterThan(0); // the cap actually bound
  });
});

describe("the roll", () => {
  it("marks to the anchor, carries positions at the marked price, and resets inventory", () => {
    const q = [1000, 400];
    const r = rollLeg({ q, b: 1200, alpha: 1.2, anchor: [0.7, 0.3] });
    expect(r.nextQ).toEqual([0, 0]);
    expect(r.carried).toEqual([
      { outcome: 0, shares: 1000, entryPrice: 0.7 },
      { outcome: 1, shares: 400, entryPrice: 0.3 },
    ]);
    expect(r.pnl).toBeCloseTo(revenueCollected(q, 1200, 1.2) - (0.7 * 1000 + 0.3 * 400), 9);
  });

  it("conserves cash: revenue collected = P&L + what holders are paid at the mark", () => {
    const q = [1500, 200, 40];
    const r = rollLeg({ q, b: 800, alpha: 1.1, anchor: [0.5, 0.3, 0.2] });
    expect(r.pnl + r.paidAtMark).toBeCloseTo(revenueCollected(q, 800, 1.1), 9);
    expect(r.paidAtMark).toBeCloseTo(0.5 * 1500 + 0.3 * 200 + 0.2 * 40, 9);
  });

  it("normalises an anchor that does not sum to 1, and falls back to uniform on a bad one", () => {
    const a = rollLeg({ q: [100, 100], b: 1200, alpha: 1, anchor: [7, 3] });
    const b = rollLeg({ q: [100, 100], b: 1200, alpha: 1, anchor: [0.7, 0.3] });
    expect(a.pnl).toBeCloseTo(b.pnl, 9);
    expect(rollLeg({ q: [100, 100], b: 1200, alpha: 1, anchor: [Number.NaN, 0] }).carried.map((c) => c.entryPrice)).toEqual([0.5, 0.5]);
  });

  it("keeps a zero in the anchor as a zero probability (it is not repaired to 1/n)", () => {
    const q = [800, 300];
    const r = rollLeg({ q, b: 1200, alpha: 1.2, anchor: [1, 0] });
    expect(r.paidAtMark).toBeCloseTo(800, 9);
    expect(r.carried.find((c) => c.outcome === 1)?.entryPrice).toBe(0);
  });

  it("SIM A: a thin book walked across 300 legs keeps every leg's loss inside the per-leg cover", () => {
    const rnd = mulberry32(2026);
    const b = 200;
    const n = 3;
    const alpha = 1.15;
    const cover = alpha * b * Math.log(n);
    const cap = 0.6 * cover; // below the cover, so the cap is exercised
    let reserve = 5 * cover;
    let worstLeg = -Infinity;
    for (let leg = 0; leg < 300; leg++) {
      let q = new Array<number>(n).fill(0);
      for (let i = 0; i < 400; i++) {
        const trade = q.map(() => (rnd() < 0.4 ? rnd() * 300 : 0));
        const r = acceptTrade({ q, trade, b, alpha, cap });
        if (r.ok) q = r.q;
      }
      worstLeg = Math.max(worstLeg, makerExposure(q, b, alpha));
      const anchorRaw = Array.from({ length: n }, () => 0.1 + rnd());
      reserve += rollLeg({ q, b, alpha, anchor: anchorRaw }).pnl;
    }
    expect(worstLeg).toBeLessThanOrEqual(cap + 1e-9);
    expect(cap).toBeLessThan(cover);
    expect(Number.isFinite(reserve)).toBe(true);
  });
});

describe("opening", () => {
  it("a book with no cover does not open", () => {
    expect(canOpenBook({ reserve: 5000, required: 0 }).ok).toBe(false);
    expect(canOpenBook({ reserve: 100, required: 1030 }).ok).toBe(false);
    expect(canOpenBook({ reserve: 5000, required: Number.NaN }).ok).toBe(false);
    expect(canOpenBook({ reserve: 2000, required: 1030 }).ok).toBe(true);
  });
});
