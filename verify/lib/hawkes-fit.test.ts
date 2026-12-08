import { describe, expect, it } from "vitest";
import { fitHawkes, hawkesLogLikelihood, HAWKES_MIN_EVENTS } from "./hawkes-fit";
import { simulateHawkes } from "./market-diagnostics";

/** THIS FILE MUST STAY UNDER `lib/` — vitest's `include` is `lib/**\/*.test.ts`. */
const T = 1500;
const stream = (n: number, seed: number) => simulateHawkes({ mu: 1, n, beta: 2, T, seed });

describe("fitHawkes on synthetic streams with a known answer", () => {
  it("recovers the branching ratio, the background rate and the decay (mean of 10 streams)", () => {
    const fits = Array.from({ length: 10 }, (_, i) => fitHawkes(stream(0.6, i + 1), T)!);
    const mean = (pick: (f: (typeof fits)[number]) => number) => fits.reduce((s, f) => s + pick(f), 0) / fits.length;
    expect(Math.abs(mean((f) => f.n) - 0.6)).toBeLessThan(0.02);
    expect(Math.abs(mean((f) => f.mu) - 1)).toBeLessThan(0.08);
    expect(Math.abs(mean((f) => f.beta) - 2)).toBeLessThan(0.2);
  });

  it("its 95% interval holds the truth about as often as it says (40 streams)", () => {
    let covered = 0;
    for (let seed = 100; seed < 140; seed++) {
      const fit = fitHawkes(stream(0.5, seed), T)!;
      expect(fit.interval).not.toBeNull();
      if (fit.interval!.low <= 0.5 && 0.5 <= fit.interval!.high) covered++;
    }
    expect(covered).toBeGreaterThanOrEqual(33);
  });

  it("reads a stream with no self-excitation as close to zero", () => {
    expect(fitHawkes(stream(0, 3), T)!.n).toBeLessThan(0.08);
  });

  it("the fit is at least as likely as the truth", () => {
    const times = stream(0.7, 11);
    expect(fitHawkes(times, T)!.logLikelihood).toBeGreaterThanOrEqual(hawkesLogLikelihood(times, T, { mu: 1, n: 0.7, beta: 2 }));
  });

  it("refuses too few events and unsorted or out-of-window times", () => {
    const times = stream(0.5, 5);
    expect(fitHawkes(times.slice(0, HAWKES_MIN_EVENTS - 1), T)).toBeNull();
    expect(fitHawkes([...times].reverse(), T)).toBeNull();
    expect(fitHawkes(times, T / 2)).toBeNull();
  });
});
