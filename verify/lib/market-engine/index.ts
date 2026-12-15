/**
 * MΛĐ Gambit market engine (spec S1–S28). Pure, isomorphic TypeScript: no I/O, no clock, no volume, no account.
 *
 * Written in the spec's order: state and cost (lmsr), price and bounds (bounds), the fill gate (gate), settlement
 * (settlement), risk accounting (risk), measurement and determinism (signals).
 *
 * STATUS: library only. No route, cron or database calls it yet. It cannot be wired live until the OPEN constants in
 * constants.ts are chosen and the S9 defect noted in gate.ts is resolved: until then `fill()` refuses by design.
 */
export * from "./constants";
export * from "./lmsr";
export * from "./bounds";
export * from "./gate";
export * from "./settlement";
export * from "./risk";
export * from "./signals";
