import { describe, it, expect } from "vitest";
import {
  BENCHMARKS,
  PEW_MONTHLY,
  SCENARIOS,
  SPEND_PER_TRADER_PER_YEAR,
  impliedShareOfSlice,
  kalshiRealisedTakeOnNotional,
  lmsrBreakEvenVolume,
  lmsrWorstCaseLoss,
  monteCarlo,
  monthTotal,
  mulberry32,
  notional2026Estimate,
  otherShare,
  project,
  sensitivity,
  shieldBreakEvenLossProbability,
  type Assumptions,
} from "./revenue-model";

const close = (a: number, b: number, rel = 1e-6) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));

describe("benchmark data", () => {
  it("holds 19 months, January 2025 to July 2026, in order", () => {
    expect(PEW_MONTHLY).toHaveLength(19);
    expect(PEW_MONTHLY[0]?.month).toBe("2025-01");
    expect(PEW_MONTHLY[18]?.month).toBe("2026-07");
    const months = PEW_MONTHLY.map((m) => m.month);
    expect([...months].sort()).toEqual(months);
  });

  it("reproduces Pew's headline numbers: about $26B in May 2026 and $53B in July 2026", () => {
    const may = PEW_MONTHLY.find((m) => m.month === "2026-05");
    const jul = PEW_MONTHLY.find((m) => m.month === "2026-07");
    expect(monthTotal(may!) / 1000).toBeGreaterThan(25.5);
    expect(monthTotal(may!) / 1000).toBeLessThan(26.5);
    expect(monthTotal(jul!) / 1000).toBeGreaterThan(52.9);
    expect(monthTotal(jul!) / 1000).toBeLessThan(53.1);
  });

  it("the 'other' bucket grew in dollars while shrinking as a share (27% to 5%) as sports boomed", () => {
    expect(otherShare(6, 6)).toBeGreaterThan(0.25); // July 2025
    expect(otherShare(18, 18)).toBeLessThan(0.06); // July 2026
    const other = (i: number) => (PEW_MONTHLY[i]!.kalshi[3] + PEW_MONTHLY[i]!.polymarket[3]);
    expect(other(18) / other(6)).toBeGreaterThan(5);
  });

  it("estimates 2026 notional from reported months only, with the unreported months labelled as held flat", () => {
    const n = notional2026Estimate();
    expect(n.reportedYtd).toBeGreaterThan(211);
    expect(n.reportedYtd).toBeLessThan(213);
    expect(n.estimate).toBeCloseTo(n.reportedYtd + 5 * 47, 6);
  });

  it("derives Kalshi's realised take on notional near 0.83%, under the platform's 1.88% of stake only at an even price", () => {
    expect(kalshiRealisedTakeOnNotional()).toBeGreaterThan(0.0080);
    expect(kalshiRealisedTakeOnNotional()).toBeLessThan(0.0086);
    expect(SPEND_PER_TRADER_PER_YEAR).toBeCloseTo((600 / 42) * 365, 6);
  });

  it("gives every benchmark a source, a date and a status", () => {
    for (const b of BENCHMARKS) {
      expect(b.source.length).toBeGreaterThan(3);
      expect(b.asOf).toMatch(/^\d{4}-\d{2}$/);
      expect(["reported", "derived", "assumed"]).toContain(b.status);
    }
  });
});

describe("risk costs in the platform's own maths", () => {
  it("DL-LMSR worst-case loss on a binary market at $60K volume is about $1,030", () => {
    expect(lmsrWorstCaseLoss(1200, 2, 60_000)).toBeGreaterThan(1025);
    expect(lmsrWorstCaseLoss(1200, 2, 60_000)).toBeLessThan(1035);
  });

  it("a binary market needs about $55K of volume for 1.88% fees to cover that worst case", () => {
    expect(lmsrBreakEvenVolume(1200, 60_000)).toBeGreaterThan(54_000);
    expect(lmsrBreakEvenVolume(1200, 60_000)).toBeLessThan(56_000);
  });

  it("the Shield loses money per opted-in dollar unless P(loss) is under premium / recovery (10.4% at 3% and 28.8%)", () => {
    expect(shieldBreakEvenLossProbability(0.03, 0.288)).toBeCloseTo(0.1042, 3);
    expect(shieldBreakEvenLossProbability(0.03, 0.6)).toBeCloseTo(0.05, 6);
  });
});

describe("project", () => {
  for (const id of ["low", "base", "high"] as const) {
    it(`${id}: the fee waterfall conserves (gross = creators + community + protocol) in every year`, () => {
      for (const y of project(SCENARIOS[id]).years) {
        expect(close(y.grossFeesM, y.creatorsM + y.communityM + y.protocolKeepM, 1e-9)).toBe(true);
        expect(y.protocolKeepM).toBeGreaterThan(0);
        expect(y.creatorsM).toBeGreaterThanOrEqual(0);
      }
    });

    it(`${id}: is deterministic and its years run 1 to 4 from 2027`, () => {
      const a = project(SCENARIOS[id]);
      const b = project(SCENARIOS[id]);
      expect(a).toEqual(b);
      expect(a.years.map((y) => y.year)).toEqual([1, 2, 3, 4]);
      expect(a.years.map((y) => y.calendarYear)).toEqual([2027, 2028, 2029, 2030]);
    });

    it(`${id}: volume does not fall from one year to the next`, () => {
      const v = project(SCENARIOS[id]).years.map((y) => y.volumeM);
      for (let i = 1; i < v.length; i++) expect(v[i]!).toBeGreaterThanOrEqual(v[i - 1]!);
    });

    it(`${id}: shares stay inside 0 to 1`, () => {
      const a = SCENARIOS[id];
      for (const q of [a.capture, a.cultureShare, a.creatorMarketShare]) {
        for (const x of q) {
          expect(x).toBeGreaterThan(0);
          expect(x).toBeLessThan(1);
        }
      }
      expect(a.stakeToNotional).toBeGreaterThan(0);
      expect(a.stakeToNotional).toBeLessThanOrEqual(1);
    });
  }

  it("orders the scenarios low < base < high on Year 4 volume and protocol keep", () => {
    const y4 = (id: "low" | "base" | "high") => project(SCENARIOS[id]).years[3];
    expect(y4("low").volumeM).toBeLessThan(y4("base").volumeM);
    expect(y4("base").volumeM).toBeLessThan(y4("high").volumeM);
    expect(y4("low").protocolKeepM).toBeLessThan(y4("base").protocolKeepM);
    expect(y4("base").protocolKeepM).toBeLessThan(y4("high").protocolKeepM);
  });

  it("base case golden values (a change here is a change of method or inputs, and should be read)", () => {
    const y = project(SCENARIOS.base).years;
    expect(y[0].volumeM).toBeCloseTo(24.2, 0);
    expect(y[2].volumeM).toBeCloseTo(378.5, 0);
    expect(y[3].volumeM).toBeCloseTo(875.6, 0);
    expect(y[3].grossFeesM).toBeCloseTo(16.46, 1);
    expect(y[3].protocolKeepM).toBeCloseTo(9.38, 1);
  });

  it("the Shield as specified costs more than it earns in the base case, and the pool-capped policy bounds it", () => {
    for (const y of project(SCENARIOS.base).years) {
      expect(y.shieldNetAsSpecifiedM).toBeGreaterThan(0);
      expect(y.shieldNetCappedM).toBeLessThanOrEqual(y.shieldNetAsSpecifiedM);
      expect(y.shieldNetCappedM).toBeLessThanOrEqual(y.protocolKeepM * SCENARIOS.base.shieldPoolShareOfKeep + 1e-12);
      expect(y.contributionCappedM).toBeGreaterThan(y.contributionAsSpecifiedM);
    }
    expect(project(SCENARIOS.base).years[3].contributionAsSpecifiedM).toBeLessThan(0);
  });

  it("the Shield nets to zero when P(loss) equals premium / recovery", () => {
    const a: Assumptions = { ...SCENARIOS.base, pLoss: shieldBreakEvenLossProbability(0.03, 0.288) };
    for (const y of project(a).years) expect(Math.abs(y.shieldNetAsSpecifiedM)).toBeLessThan(1e-9);
  });

  it("the deck's Year 3 volume ($3.906B) would need about 31% of the whole base-case culture slice", () => {
    expect(impliedShareOfSlice(3.906e9, SCENARIOS.base, 3)).toBeGreaterThan(0.3);
    expect(impliedShareOfSlice(3.906e9, SCENARIOS.base, 3)).toBeLessThan(0.32);
  });

  it("present value is lower than the undiscounted contribution", () => {
    const p = project(SCENARIOS.base);
    const undiscounted = p.years.reduce((s, y) => s + y.contributionCappedM, 0);
    expect(p.pvContributionCappedM).toBeLessThan(undiscounted);
    expect(p.pvContributionCappedM).toBeGreaterThan(0);
  });
});

describe("sensitivity and Monte Carlo", () => {
  it("more capture raises protocol keep, and a larger creator-made share lowers it", () => {
    const up = sensitivity(SCENARIOS.base, 1.2);
    const down = sensitivity(SCENARIOS.base, 0.8);
    const k = (rows: ReturnType<typeof sensitivity>, d: string) => rows.find((r) => r.driver === d)!.keepM;
    expect(k(up, "capture")).toBeGreaterThan(k(down, "capture"));
    expect(k(up, "creatorMarketShare")).toBeLessThan(k(down, "creatorMarketShare"));
  });

  it("the Shield opt-in rate does not change protocol keep, only what it costs", () => {
    const up = sensitivity(SCENARIOS.base, 1.2).find((r) => r.driver === "shieldOptIn")!;
    const down = sensitivity(SCENARIOS.base, 0.8).find((r) => r.driver === "shieldOptIn")!;
    expect(close(up.keepM, down.keepM, 1e-12)).toBe(true);
  });

  it("mulberry32 is deterministic and stays in [0, 1)", () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it("monteCarlo is deterministic for a seed, ordered, and brackets the base case", () => {
    const a = monteCarlo(SCENARIOS.base, 500, 11);
    const b = monteCarlo(SCENARIOS.base, 500, 11);
    expect(a).toEqual(b);
    expect(a.volumeM.p10).toBeLessThan(a.volumeM.p50);
    expect(a.volumeM.p50).toBeLessThan(a.volumeM.p90);
    const base = project(SCENARIOS.base).years[3].volumeM;
    expect(a.volumeM.p10).toBeLessThan(base * 1.2);
    expect(a.volumeM.p90).toBeGreaterThan(base * 0.8);
  });
});
