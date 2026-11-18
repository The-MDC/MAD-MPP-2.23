import { describe, it, expect } from "vitest";
import { SCENARIOS, monteCarlo, project, sensitivity } from "./revenue-model";

/**
 * Performance guard for the revenue model. Run in CI with the rest of the suite, so it does not depend on a benchmark
 * runner (the vitest benchmark API is experimental and changes between majors; `vitest bench` was removed from this repo
 * after it broke the type-check on vitest 5).
 *
 * The budgets are deliberately generous, about two orders of magnitude above a local run (2026-11-18, Windows, Node 24):
 *   project(base)         mean 2.2 microseconds    budget 0.5 ms
 *   all three scenarios   mean 7.4 microseconds    budget 1 ms
 *   sensitivity           mean 23 microseconds     budget 5 ms
 *   monteCarlo(2000)      mean 10.5 milliseconds   budget 1,000 ms
 * A failure here means the model got dramatically slower, not that a runner was busy.
 */
function meanMs(fn: () => void, runs: number): number {
  for (let i = 0; i < Math.min(50, runs); i++) fn(); // warm up
  const t0 = performance.now();
  for (let i = 0; i < runs; i++) fn();
  return (performance.now() - t0) / runs;
}

describe("revenue model performance", () => {
  it("projects one scenario in well under half a millisecond", () => {
    expect(meanMs(() => project(SCENARIOS.base), 2000)).toBeLessThan(0.5);
  });

  it("projects all three scenarios in well under a millisecond", () => {
    expect(meanMs(() => [project(SCENARIOS.low), project(SCENARIOS.base), project(SCENARIOS.high)], 1000)).toBeLessThan(1);
  });

  it("runs a one-factor sensitivity in well under five milliseconds", () => {
    expect(meanMs(() => sensitivity(SCENARIOS.base, 1.2), 200)).toBeLessThan(5);
  });

  it("runs a 2,000-draw Monte Carlo in under a second", () => {
    expect(meanMs(() => monteCarlo(SCENARIOS.base, 2000, 2026), 3)).toBeLessThan(1000);
  });
});
