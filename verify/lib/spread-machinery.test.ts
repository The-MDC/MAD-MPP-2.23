import { describe, expect, it } from "vitest";
import {
  dickeyFullerStat,
  engleGranger,
  engleGrangerCritical,
  engleGrangerOnProbabilities,
  ewmaSeries,
  ewmaStep,
  fundingTerm,
  ols,
  pairingGate,
} from "./spread-machinery";
import { mulberry32 } from "./revenue-model";

/** Standard normal draws from a seeded uniform source (Box–Muller). */
function normal(rnd: () => number): () => number {
  return () => {
    const u = Math.max(rnd(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
  };
}

function randomWalk(T: number, z: () => number): number[] {
  const out: number[] = [];
  let x = 0;
  for (let t = 0; t < T; t++) out.push((x += z()));
  return out;
}

function ar1(T: number, phi: number, z: () => number): number[] {
  const out: number[] = [];
  let x = 0;
  for (let t = 0; t < T; t++) out.push((x = phi * x + z()));
  return out;
}

describe("anchor and funding", () => {
  it("EWMA moves a fraction λ toward the new value, and ignores a bad λ or a non-finite input", () => {
    expect(ewmaStep(10, 20, 0.25)).toBeCloseTo(12.5, 12);
    expect(ewmaStep(10, 20, 0)).toBe(10);
    expect(ewmaStep(10, 20, 1.5)).toBe(10);
    expect(ewmaStep(10, Number.NaN, 0.5)).toBe(10);
  });

  it("the EWMA series starts at the first value and converges to a constant input", () => {
    const s = ewmaSeries([5, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9], 0.5);
    expect(s[0]).toBe(5);
    expect(s[s.length - 1]).toBeCloseTo(9, 4);
  });

  it("funding is zero at the anchor, linear in the drift, and positive when the spread is above it", () => {
    expect(fundingTerm(0.4, 0.4, 0.15)).toBe(0);
    expect(fundingTerm(0.9, 0.4, 0.2)).toBeCloseTo(0.1, 12);
    expect(fundingTerm(-0.2, 0.4, 0.2)).toBeLessThan(0);
    expect(fundingTerm(Number.NaN, 0, 1)).toBe(0);
  });

  it("funding pulls a drifting spread back toward its anchor", () => {
    let s = 2;
    const anchor = 0;
    for (let i = 0; i < 100; i++) s -= fundingTerm(s, anchor, 0.1);
    expect(Math.abs(s)).toBeLessThan(0.001);
  });
});

describe("regression and the unit-root statistic", () => {
  it("OLS recovers an exact line", () => {
    const x = [1, 2, 3, 4, 5];
    const y = x.map((v) => 3 + 2 * v);
    const f = ols(y, x);
    expect(f.slope).toBeCloseTo(2, 12);
    expect(f.intercept).toBeCloseTo(3, 12);
    expect(Math.max(...f.residuals.map(Math.abs))).toBeLessThan(1e-12);
  });

  it("a stationary AR(1) gives a very negative statistic; a random walk does not", () => {
    const z = normal(mulberry32(1));
    expect(dickeyFullerStat(ar1(400, 0.5, z))).toBeLessThan(-8);
    const rw = [] as number[];
    for (let k = 0; k < 40; k++) rw.push(dickeyFullerStat(randomWalk(400, z)));
    rw.sort((a, b) => a - b);
    expect(rw[Math.floor(rw.length / 2)]!).toBeGreaterThan(-2.5); // median well above any 5% critical value
  });

  it("returns NaN, not a number, when there is too little data", () => {
    expect(Number.isNaN(dickeyFullerStat([1, 2, 3]))).toBe(true);
  });
});

describe("critical values (MacKinnon 2010, N = 2, constant)", () => {
  it("the asymptotic values are -3.9001, -3.3377 and -3.0462", () => {
    expect(engleGrangerCritical(1e9, 0.01)).toBeCloseTo(-3.9001, 4);
    expect(engleGrangerCritical(1e9, 0.05)).toBeCloseTo(-3.3377, 4);
    expect(engleGrangerCritical(1e9, 0.1)).toBeCloseTo(-3.0462, 4);
  });

  it("finite-sample values are stricter (more negative) than the asymptote: -3.3617 at T = 250", () => {
    expect(engleGrangerCritical(250, 0.05)).toBeCloseTo(-3.3617, 3);
    expect(engleGrangerCritical(50, 0.05)).toBeLessThan(engleGrangerCritical(250, 0.05));
  });
});

describe("the Engle–Granger refusal (the exit test for M7)", () => {
  const T = 250;
  const OPTS = { minTicks: 60 } as const;

  it("SIZE: a pair of independent random walks is accepted at most about 5% of the time (<= 10% over 400 pairs)", () => {
    const z = normal(mulberry32(31));
    let accepted = 0;
    for (let k = 0; k < 400; k++) if (engleGranger(randomWalk(T, z), randomWalk(T, z), OPTS).accepted) accepted++;
    expect(accepted / 400).toBeLessThanOrEqual(0.1);
  });

  it("POWER: a genuinely cointegrated pair is accepted at least 90% of the time over 300 pairs", () => {
    const z = normal(mulberry32(32));
    let accepted = 0;
    for (let k = 0; k < 300; k++) {
      const x = randomWalk(T, z);
      const u = ar1(T, 0.5, z);
      const y = x.map((v, t) => 0.5 + 0.8 * v + u[t]!);
      const r = engleGranger(y, x, OPTS);
      if (r.accepted) accepted++;
    }
    expect(accepted / 300).toBeGreaterThanOrEqual(0.9);
  });

  it("recovers the cointegrating coefficient of an accepted pair", () => {
    const z = normal(mulberry32(33));
    const x = randomWalk(T, z);
    const u = ar1(T, 0.3, z);
    const y = x.map((v, t) => 1 + 0.8 * v + u[t]!);
    const r = engleGranger(y, x, OPTS);
    expect(r.accepted).toBe(true);
    expect(r.beta).toBeGreaterThan(0.75);
    expect(r.beta).toBeLessThan(0.85);
  });

  it("refuses tapes that are too short, with the reason", () => {
    const r = engleGranger([1, 2, 3], [1, 2, 3], OPTS);
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/too short/);
  });

  it("refuses tapes of different length rather than pairing different timestamps", () => {
    const z = normal(mulberry32(2));
    const r = engleGranger(randomWalk(300, z), randomWalk(250, z), OPTS);
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/differ in length/);
  });

  it("refuses a non-finite tape", () => {
    const z = normal(mulberry32(1));
    const a = randomWalk(100, z);
    a[10] = Number.NaN;
    expect(engleGranger(a, randomWalk(100, z), OPTS).accepted).toBe(false);
  });

  it("refuses a probability tape with NaN, Infinity or a value outside [0, 1] instead of reading it as 50%", () => {
    const z = normal(mulberry32(3));
    const x = randomWalk(T, z).map((v) => 1 / (1 + Math.exp(-v * 0.1)));
    for (const badTick of [Number.NaN, Infinity, -0.2, 1.5]) {
      const y = x.slice();
      y[40] = badTick;
      const r = engleGrangerOnProbabilities(y, x, OPTS);
      expect(r.accepted).toBe(false);
      expect(r.reason).toMatch(/non-finite|outside/);
    }
  });

  it("works on probability tapes through the logit, and never produces a non-finite logit at 0 or 1", () => {
    const z = normal(mulberry32(34));
    const x = randomWalk(T, z).map((v) => 1 / (1 + Math.exp(-v * 0.1)));
    const y = x.map((p) => Math.min(1, Math.max(0, p + 0.001 * z())));
    const r = engleGrangerOnProbabilities(y.map((v, i) => (i === 3 ? 0 : v)), x.map((v, i) => (i === 3 ? 1 : v)), OPTS);
    expect(Number.isFinite(r.stat)).toBe(true);
  });
});

describe("the pairing gate", () => {
  const z = normal(mulberry32(35));
  const x = randomWalk(250, z).map((v) => 1 / (1 + Math.exp(-v * 0.08)));
  const y = x.map((p) => Math.min(0.999, Math.max(0.001, p + 0.002 * z())));

  it("opens only when every condition holds, and lists every reason when it does not", () => {
    expect(pairingGate({ tapeA: y, tapeB: x, evidenceIndependent: true, exposureGateLive: true, minTicks: 60 }).ok).toBe(true);
    const bad = pairingGate({ tapeA: y, tapeB: x, evidenceIndependent: false, exposureGateLive: false, minTicks: 60 });
    expect(bad.ok).toBe(false);
    expect(bad.reasons).toHaveLength(2);
  });

  it("refuses a pair of unrelated random walks even with both flags set", () => {
    let refused = 0;
    for (let k = 0; k < 40; k++) {
      const a = randomWalk(250, z).map((v) => 1 / (1 + Math.exp(-v * 0.08)));
      const b = randomWalk(250, z).map((v) => 1 / (1 + Math.exp(-v * 0.08)));
      if (!pairingGate({ tapeA: a, tapeB: b, evidenceIndependent: true, exposureGateLive: true, minTicks: 60 }).ok) refused++;
    }
    expect(refused).toBeGreaterThanOrEqual(34);
  });
});
