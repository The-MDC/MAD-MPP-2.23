import { describe, it, expect } from "vitest";
import { OVER_UNDER_TENOR_DAYS, payoutFor, resolveVector, settle, validateOverUnder, winningSide } from "./over-under";

const DAY = 86_400_000;
const t0 = Date.UTC(2027, 0, 1);

describe("winningSide: mirrors MADMarketFactory.resolve (OVER wins iff value >= threshold)", () => {
  it("is over at the threshold and above, under below", () => {
    expect(winningSide(100, 100)).toBe("over");
    expect(winningSide(100.01, 100)).toBe("over");
    expect(winningSide(99.99, 100)).toBe("under");
  });
  it("is a void for a value that is not a number", () => {
    expect(winningSide(Number.NaN, 100)).toBeNull();
    expect(winningSide(Number.POSITIVE_INFINITY, 100)).toBeNull();
  });
  it("resolves to [1,0] over, [0,1] under, and an even split on a void", () => {
    expect(resolveVector(5, 3)).toEqual([1, 0]);
    expect(resolveVector(1, 3)).toEqual([0, 1]);
    expect(resolveVector(Number.NaN, 3)).toEqual([0.5, 0.5]);
  });
});

describe("validateOverUnder", () => {
  const good = { threshold: 12.5, source: "https://example.org/series", openedAt: t0, closeAt: t0 + 60 * DAY };
  it("accepts a leg of 45 to 90 days with a named source", () => {
    expect(validateOverUnder(good)).toEqual({ ok: true, reasons: [] });
  });
  it("refuses a leg under the 30-day floor and one over 90 days", () => {
    expect(validateOverUnder({ ...good, closeAt: t0 + 29 * DAY }).ok).toBe(false);
    expect(validateOverUnder({ ...good, closeAt: t0 + 91 * DAY }).ok).toBe(false);
    expect(OVER_UNDER_TENOR_DAYS.min).toBe(30);
  });
  it("refuses a missing source and a non-finite threshold", () => {
    expect(validateOverUnder({ ...good, source: " " }).reasons.join(" ")).toMatch(/source/);
    expect(validateOverUnder({ ...good, threshold: Number.NaN }).reasons.join(" ")).toMatch(/threshold/);
  });
});

describe("settle: pari-mutuel, fee on the whole pot, winners share the rest pro rata", () => {
  it("takes 1.88% of the pot and splits the remainder over the winning pool", () => {
    const s = settle(600, 400, 10, 5, false); // over wins
    expect(s.kind).toBe("settled");
    expect(s.pot).toBe(1000);
    expect(s.fee).toBeCloseTo(18.8, 10);
    expect(s.distributable).toBeCloseTo(981.2, 10);
    expect(payoutFor(300, "over", 600, 400, s)).toBeCloseTo((300 * 981.2) / 600, 10);
    expect(payoutFor(100, "under", 600, 400, s)).toBe(0);
  });

  it("conserves: winners' payouts plus the fee equal the pot", () => {
    const over = [250, 150, 200];
    const overPool = over.reduce((a, b) => a + b, 0);
    const s = settle(overPool, 400, 7, 5, true);
    const paid = over.reduce((a, stake) => a + payoutFor(stake, "over", overPool, 400, s), 0);
    expect(paid + s.fee).toBeCloseTo(s.pot, 9);
  });

  it("gives a creator-made market 40% of the fee, and nothing otherwise", () => {
    expect(settle(500, 500, 9, 5, true).creatorCut).toBeCloseTo(18.8 * 0.4, 10);
    expect(settle(500, 500, 9, 5, false).creatorCut).toBe(0);
    const s = settle(500, 500, 9, 5, true);
    expect(s.creatorCut + s.protocolCut).toBeCloseTo(s.fee, 10);
  });

  it("refunds everyone and takes no fee when nobody staked the winning side", () => {
    const s = settle(0, 800, 10, 5, false); // over wins, over pool empty
    expect(s.kind).toBe("refund");
    expect(s.fee).toBe(0);
    expect(payoutFor(500, "under", 0, 800, s)).toBe(500);
  });

  it("refunds on a void value", () => {
    const s = settle(300, 300, Number.NaN, 5, false);
    expect(s.kind).toBe("refund");
    expect(s.winner).toBeNull();
  });

  it("refuses negative or non-finite pools", () => {
    expect(() => settle(-1, 5, 1, 1, false)).toThrow(RangeError);
    expect(() => settle(Number.NaN, 5, 1, 1, false)).toThrow(RangeError);
  });
});
