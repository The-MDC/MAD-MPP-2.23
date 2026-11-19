import { describe, expect, it } from "vitest";
import { MARKET_TYPES } from "./market-classifier";
import { FAMILY_TRADE_REASONS, SPREAD_TRADE_REASONS, noInformationalReason } from "./no-trade-reasons";

describe("the no-trade table", () => {
  it("names a reason to trade for every market type the classifier can produce", () => {
    for (const t of MARKET_TYPES) {
      const e = FAMILY_TRADE_REASONS[t];
      expect(e, t).toBeDefined();
      expect(e.reasons.length, t).toBeGreaterThan(0);
      expect(e.statement.length, t).toBeGreaterThan(10);
    }
    expect(Object.keys(FAMILY_TRADE_REASONS).sort()).toEqual([...MARKET_TYPES].sort());
  });

  it("marks every entry untested: nothing here has been checked against real trading", () => {
    for (const e of [...Object.values(FAMILY_TRADE_REASONS), ...Object.values(SPREAD_TRADE_REASONS)]) expect(e.tested).toBe(false);
  });

  it("flags the types that have no outside resolution, so they are not described as information", () => {
    expect(noInformationalReason().sort()).toEqual(["epiphany", "faces", "gossipcop", "perp"]);
    for (const t of ["gossipcop", "faces", "epiphany"] as const) expect(FAMILY_TRADE_REASONS[t].reasons).toContain("entertainment");
  });

  it("covers the three spread instantiations", () => {
    expect(Object.keys(SPREAD_TRADE_REASONS).sort()).toEqual(["cohort-dispersion", "perceived-vs-actual", "versus"]);
  });
});
