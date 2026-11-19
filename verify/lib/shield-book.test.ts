import { describe, expect, it } from "vitest";
import {
  bandPremiumRate,
  bookPremiumRate,
  breakEvenLossProbability,
  expectedPayoutRate,
  pLossFromBook,
  simulateShield,
} from "./shield-book";

const R = 0.288;
const N = 60_000;

describe("pricing", () => {
  it("P(loss) is one minus the price of the side held, and stays in [0, 1]", () => {
    expect(pLossFromBook(0.6)).toBeCloseTo(0.4, 12);
    expect(pLossFromBook(2)).toBe(0);
    expect(pLossFromBook(-1)).toBe(1);
    expect(pLossFromBook(Number.NaN)).toBe(1);
  });

  it("the proposed premium is the expected payout times one plus the margin", () => {
    expect(bookPremiumRate(0.4, R, 0.15)).toBeCloseTo(0.4 * R * 1.15, 12);
    expect(bookPremiumRate(0.4, R, -0.5)).toBeCloseTo(0.4 * R, 12); // never priced under cost
  });

  it("the shipped band premium is clamped into 2%-4%", () => {
    expect(bandPremiumRate(0.01, 0.1)).toBe(0.02);
    expect(bandPremiumRate(0.95, 0.68)).toBe(0.04);
    expect(bandPremiumRate(0.6, 0.18)).toBeCloseTo(0.0378, 6);
  });

  it("break-even P(loss) is 10.4% at a 3% premium and 13.9% at 4% (recovery 28.8%)", () => {
    expect(breakEvenLossProbability(0.03, R)).toBeCloseTo(0.1042, 4);
    expect(breakEvenLossProbability(0.04, R)).toBeCloseTo(0.1389, 4);
  });
});

describe("adverse selection (the exit test)", () => {
  it("CONTROL: a flat 3% band loses money, because the people who opt in are the ones likely to lose", () => {
    const r = simulateShield({ n: N, seed: 11, recovery: R, riskAversion: 0.1, policy: { kind: "band", rate: 0.03 } });
    expect(r.net).toBeLessThan(0);
    expect(r.payouts).toBeGreaterThan(3 * r.revenue);
    expect(r.meanPLossOptedIn).toBeGreaterThan(0.45); // the opted-in book is skewed toward likely losers
  });

  it("the book-priced premium is solvent: net is positive and the margin on revenue is margin / (1 + margin)", () => {
    const m = 0.15;
    const r = simulateShield({ n: N, seed: 11, recovery: R, riskAversion: 0.2, policy: { kind: "book", margin: m } });
    expect(r.optIns).toBe(N); // everyone's premium is under what protection is worth to them
    expect(r.net).toBeGreaterThan(0);
    expect(r.marginOnRevenue).toBeGreaterThan(m / (1 + m) - 0.02);
    expect(r.marginOnRevenue).toBeLessThan(m / (1 + m) + 0.02);
  });

  it("expected net per unit of stake equals margin times the expected payout, in closed form", () => {
    const m = 0.15;
    const r = simulateShield({ n: 200_000, seed: 5, recovery: R, riskAversion: 0.2, policy: { kind: "book", margin: m } });
    const expectedPerTrader = m * R * 0.5; // E[p] = 0.5 for p ~ U(0.05, 0.95)
    expect(r.net / r.optIns).toBeGreaterThan(expectedPerTrader * 0.97);
    expect(r.net / r.optIns).toBeLessThan(expectedPerTrader * 1.03);
  });

  it("a margin above what protection is worth sells nothing: the premium has to be one people accept", () => {
    const r = simulateShield({ n: 5000, seed: 3, recovery: R, riskAversion: 0.05, policy: { kind: "book", margin: 0.15 } });
    expect(r.optIns).toBe(0);
    expect(r.revenue).toBe(0);
  });

  it("a mis-calibrated book (it underestimates P(loss) by 0.3) loses money: the book price has to be right", () => {
    const r = simulateShield({ n: N, seed: 11, recovery: R, riskAversion: 0.2, policy: { kind: "book", margin: 0.15, bias: -0.3 } });
    expect(r.net).toBeLessThan(0);
  });

  it("AUDIT FINDING: a correct book is still adversely selected by an information edge (traders who know more than the book)", () => {
    const m = 0.15;
    const base = { n: N, seed: 11, recovery: R, policy: { kind: "book", margin: m } } as const;
    const clean = simulateShield({ ...base, riskAversion: m });
    const informed = simulateShield({ ...base, riskAversion: m, informationNoise: 0.2 });
    expect(clean.net).toBeGreaterThan(0);
    expect(informed.optIns).toBeLessThan(clean.optIns); // only those who know the book underestimates their loss find it cheap
    expect(informed.marginOnRevenue).toBeLessThan(clean.marginOnRevenue);
    expect(informed.net).toBeLessThan(0); // at an information edge of 0.2 and willingness equal to the margin, it loses money
  });

  it("the information edge is paid for by people who value protection more than the margin", () => {
    const base = { n: N, seed: 11, recovery: R, informationNoise: 0.1, policy: { kind: "book", margin: 0.15 } } as const;
    const tight = simulateShield({ ...base, riskAversion: 0.15 });
    const keen = simulateShield({ ...base, riskAversion: 0.3 });
    expect(keen.marginOnRevenue).toBeGreaterThan(tight.marginOnRevenue);
  });

  it("is deterministic for a seed", () => {
    const a = simulateShield({ n: 1000, seed: 9, recovery: R, riskAversion: 0.1, policy: { kind: "band", rate: 0.03 } });
    const b = simulateShield({ n: 1000, seed: 9, recovery: R, riskAversion: 0.1, policy: { kind: "band", rate: 0.03 } });
    expect(a).toEqual(b);
  });

  it("expected payout rate is zero for a sure win and recovery for a sure loss", () => {
    expect(expectedPayoutRate(0, R)).toBe(0);
    expect(expectedPayoutRate(1, R)).toBeCloseTo(R, 12);
  });
});
