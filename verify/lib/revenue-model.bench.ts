/**
 * Benchmarks for the revenue model. Run with `npm run bench` (not part of CI). The figures are reference numbers read
 * from a local run (2026-11-18, Windows, Node 24, vitest 4.1), not gates: the model is pure arithmetic and should stay far
 * below any request budget.
 *
 *   project(base)         mean 2.2 microseconds   (about 460,000 a second)
 *   all three scenarios   mean 7.4 microseconds
 *   sensitivity           mean 23 microseconds
 *   monteCarlo(2000)      mean 10.5 milliseconds  (about 95 a second)
 */
import { bench, describe } from "vitest";
import { SCENARIOS, monteCarlo, project, sensitivity } from "./revenue-model";

describe("revenue model", () => {
  bench("project, base scenario", () => {
    project(SCENARIOS.base);
  });
  bench("project, all three scenarios", () => {
    project(SCENARIOS.low);
    project(SCENARIOS.base);
    project(SCENARIOS.high);
  });
  bench("sensitivity, one factor", () => {
    sensitivity(SCENARIOS.base, 1.2);
  });
  bench("monteCarlo, 2000 draws", () => {
    monteCarlo(SCENARIOS.base, 2000, 2026);
  });
});
