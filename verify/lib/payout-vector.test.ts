import { describe, it, expect } from "vitest";
import {
  conservationError,
  fromBinaryOutcome,
  holderPayout,
  normalisePayouts,
  scalarVector,
  voidVector,
  winVector,
} from "./payout-vector";
import { mulberry32 } from "./revenue-model";

describe("normalisePayouts", () => {
  it("treats [1,0] and [100,0] as the same outcome, and [1,1] as an even split", () => {
    expect(normalisePayouts([1, 0])).toEqual([1, 0]);
    expect(normalisePayouts([100, 0])).toEqual([1, 0]);
    expect(normalisePayouts([1, 1])).toEqual([0.5, 0.5]);
    expect(normalisePayouts([3, 1])).toEqual([0.75, 0.25]);
  });

  it("refuses vectors that cannot pay", () => {
    expect(() => normalisePayouts([1])).toThrow(RangeError);
    expect(() => normalisePayouts([0, 0])).toThrow(RangeError);
    expect(() => normalisePayouts([1, -1])).toThrow(RangeError);
    expect(() => normalisePayouts([1, Number.NaN])).toThrow(RangeError);
  });
});

describe("builders", () => {
  it("winVector marks one winner among n outcomes", () => {
    expect(winVector(4, 2)).toEqual([0, 0, 1, 0]);
    expect(() => winVector(1, 0)).toThrow(RangeError);
    expect(() => winVector(3, 3)).toThrow(RangeError);
  });

  it("voidVector splits evenly and sums to 1", () => {
    for (const n of [2, 3, 5, 10]) expect(voidVector(n).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });

  it("scalarVector pays along the range and clips at the ends", () => {
    expect(scalarVector(50, 0, 100)).toEqual([0.5, 0.5]);
    expect(scalarVector(-10, 0, 100)).toEqual([0, 1]);
    expect(scalarVector(250, 0, 100)).toEqual([1, 0]);
    expect(scalarVector(Number.NaN, 0, 100)).toEqual([0.5, 0.5]);
    expect(() => scalarVector(1, 5, 5)).toThrow(RangeError);
  });

  it("maps the existing outcome to a vector over [YES, NO]", () => {
    expect(fromBinaryOutcome("YES")).toEqual([1, 0]);
    expect(fromBinaryOutcome("NO")).toEqual([0, 1]);
    expect(fromBinaryOutcome("CANCEL")).toEqual([0.5, 0.5]);
  });
});

describe("conservation (the property that pins prices to sum to 1)", () => {
  it("a holder of one full set receives exactly the collateral, whatever the vector", () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 200; i++) {
      const n = 2 + Math.floor(rng() * 5);
      const v = Array.from({ length: n }, () => rng() * 10);
      const fullSet = Array.from({ length: n }, () => 1);
      expect(holderPayout(fullSet, v)).toBeCloseTo(1, 10);
    }
  });

  it("a market backed by equal outcome supply pays out exactly what it locked", () => {
    expect(conservationError([100, 100], [1, 0])).toBeCloseTo(0, 10);
    expect(conservationError([100, 100], [1, 1])).toBeCloseTo(0, 10);
    expect(conservationError([100, 100, 100], [3, 2, 1])).toBeCloseTo(0, 10);
  });

  it("a void returns a binary holder half the collateral on each side", () => {
    expect(holderPayout([10, 0], [1, 1])).toBeCloseTo(5, 10);
    expect(holderPayout([0, 10], [1, 1])).toBeCloseTo(5, 10);
  });

  it("refuses mismatched lengths and negative shares", () => {
    expect(() => holderPayout([1, 2, 3], [1, 0])).toThrow(RangeError);
    expect(() => holderPayout([-1, 2], [1, 0])).toThrow(RangeError);
  });
});
