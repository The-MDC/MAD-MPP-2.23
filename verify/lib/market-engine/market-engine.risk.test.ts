import { describe, expect, it } from "vitest";
import {
  CLAIMS,
  LedgerRefusal,
  Lmax,
  OpenConstantError,
  assertCanOpenLeg,
  expectedShortfall99,
  gdeltGateAsPrinted,
  lambdaEff,
  recordLegLoss,
  reserveRequired,
  reserveSubject,
  viablePerNotional,
  viablePerShare,
  viableReserve,
} from "./index";
import * as risk from "./risk";

describe("S16 reserve sizing", () => {
  it("m_max is open: reserveSubject refuses without it", () => {
    expect(() => reserveSubject(Lmax(1200, 2))).toThrow(OpenConstantError);
  });

  it("R_subject = m_max·L_max; 3 gives ≈ 2,205 at n = 2, b = 1,200 (spec prints 2,206)", () => {
    expect(reserveSubject(Lmax(1200, 2), 3)).toBeCloseTo(3 * 734.992, 2);
  });

  it("R = max(m_max·L_max, ES_99 + buffer)", () => {
    expect(reserveRequired({ Lmax: 735, es99: 100, buffer: 50, mMax: 3 })).toBeCloseTo(2205, 9);
    expect(reserveRequired({ Lmax: 735, es99: 3000, buffer: 50, mMax: 3 })).toBeCloseTo(3050, 9);
  });

  it("ES_99 is the mean of the worst 1% (MEASURE)", () => {
    const pnl = Array.from({ length: 1000 }, (_, i) => i - 10); // worst ten: −10..−1
    expect(expectedShortfall99(pnl)).toBeCloseTo(5.5, 12);
    expect(() => expectedShortfall99([1, 2, 3])).toThrow();
  });
});

describe("S17 per-account loss ledger", () => {
  it("Ā is open: opening a leg refuses without it", () => {
    expect(() => assertCanOpenLeg({ account: "a", epoch: "e1", A: 0 }, 735)).toThrow(OpenConstantError);
  });

  it("refuses a leg that could take A above Ā", () => {
    const aBar = 2 * 735;
    expect(() => assertCanOpenLeg({ account: "a", epoch: "e1", A: 0 }, 735, aBar)).not.toThrow();
    expect(() => assertCanOpenLeg({ account: "a", epoch: "e1", A: 735 }, 735, aBar)).not.toThrow();
    expect(() => assertCanOpenLeg({ account: "a", epoch: "e1", A: 736 }, 735, aBar)).toThrow(LedgerRefusal);
  });

  it("a crystallised loss above the checked worst case is refused; a gain records zero", () => {
    const l = { account: "a", epoch: "e1", A: 100 };
    expect(() => recordLegLoss(l, 800, 735)).toThrow(LedgerRefusal);
    expect(recordLegLoss(l, -50, 735).A).toBe(100);
    expect(recordLegLoss(l, 50, 735).A).toBe(150);
  });
});

describe("S18 viability", () => {
  it("variant 1: φ ≤ r (PUBLISH)", () => {
    expect(viablePerNotional(0.018)).toBe(true);
    expect(viablePerNotional(0.019)).toBe(false);
  });

  it("variant 2: φ ≤ r·p, 0.94c at p = 0.5 (MEASURE)", () => {
    expect(0.0188 * 0.5).toBeCloseTo(0.0094, 15);
    expect(viablePerShare(0.009, 0.5)).toBe(true);
    expect(viablePerShare(0.0095, 0.5)).toBe(false);
  });

  it("variant 3: r·p·N ≥ φ·A_S·Q with N = Q (RESERVE)", () => {
    expect(viableReserve({ phi: 0.005, price: 0.5, A_S: 1.5, Q: 1000 })).toBe(true);
    expect(viableReserve({ phi: 0.01, price: 0.5, A_S: 1.5, Q: 1000 })).toBe(false);
  });

  it("the dimensionally inconsistent φ ≤ r·p/A_S is not exported", () => {
    const names = Object.keys(risk).map((k) => k.toLowerCase());
    expect(names.some((k) => k.includes("pera") || k.includes("rp_over") || k.includes("dividedbyas"))).toBe(false);
  });
});

describe("S19 correlated flow", () => {
  it("λ_eff(κ) = 1.099·(1 − κ)", () => {
    expect(lambdaEff(0)).toBe(1.099);
    expect(lambdaEff(0.3)).toBeCloseTo(0.7693, 12);
    expect(lambdaEff(1)).toBe(0);
    expect(() => lambdaEff(1.1)).toThrow();
    expect(() => lambdaEff(-0.1)).toThrow();
  });
});

describe("S21 GDELT gate", () => {
  it("SPEC DEFECT: the printed formula gives 0.802 for one match, not the quoted 0.506", () => {
    expect(gdeltGateAsPrinted(1)).toBeCloseTo(0.8021, 4);
    // The quoted numbers come from the live form 0.25·θ·(1 + v) with θ = 1.20, v = 1.35: 0.705 per match.
    expect(1 - Math.exp(-0.25 * 1.2 * 2.35)).toBeCloseTo(0.5059, 4);
    expect(1 - Math.exp(-0.25 * 1.2 * 2.35 * 2)).toBeCloseTo(0.7559, 4);
  });
});

describe("S28 claims register", () => {
  it("no MEASURE or DO_NOT_CLAIM item is listed as PUBLISH", () => {
    const ids = new Map<string, string>();
    for (const c of CLAIMS) {
      expect(ids.has(c.id)).toBe(false);
      ids.set(c.id, c.kind);
    }
    for (const id of ["brier-log", "phi-realised", "kappa", "es99", "viability-v2"]) expect(ids.get(id)).toBe("MEASURE");
    for (const id of ["category-depth", "retention", "accuracy", "revenue"]) expect(ids.get(id)).toBe("DO_NOT_CLAIM");
    for (const id of ["lmax", "gross", "impact"]) expect(ids.get(id)).toBe("PUBLISH");
  });
});
