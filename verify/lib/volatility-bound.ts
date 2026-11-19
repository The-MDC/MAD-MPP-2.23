/**
 * The σ bound and the amplification it feeds (maths file §16, M3). Library only; garchAmplification is untouched.
 *
 * The decision recorded: bound σ SOFTLY AT THE INPUT, and do not hard-clamp the price response. A hard bound makes the
 * response flat beyond the edge, and a flat response is a tradeable kink: anyone who can estimate where the edge is
 * gets a free directional read. `garchSigma` already bounds the input softly (#224). The amplification's own input
 * is still hard in `garchAmplification` (it clamps with Math.min(SIGMA_MAX, …)). `amplificationSoft` is the soft
 * version, so the whole path from raw estimate to price multiplier has no edge.
 *
 * The proof obligations (continuous and C¹ at both edges, strictly increasing, derivative bounded below and above, a
 * 100,000-point sweep with the old hard clamp as the control that must fail) are tests in
 * lib/volatility-bound.test.ts. Until a sweep has run against the shipped function, the soft bound is unproven.
 */
import { PLATFORM, SIGMA_SOFT_WIDTH, softClamp } from "./gambit-game-math";

/** The old behaviour, kept ONLY as the control in tests: flat beyond the edges. */
export function hardBound(sigma: number): number {
  return Math.min(PLATFORM.SIGMA_MAX, Math.max(PLATFORM.SIGMA_MIN, sigma));
}

/** The soft bound at the shipped width: continuous, strictly increasing, never reaching 0.09 or 0.68. */
export function softBound(sigma: number): number {
  return softClamp(sigma, PLATFORM.SIGMA_MIN, PLATFORM.SIGMA_MAX, SIGMA_SOFT_WIDTH);
}

/** garch_amp = 1 + 0.8·σ with the soft bound applied to its input: no edge to trade. */
export function amplificationSoft(sigma: number): number {
  return 1 + PLATFORM.GARCH_AMP_COEFF * softBound(sigma);
}

/** Central finite-difference slope of f at x. */
export function slopeAt(f: (x: number) => number, x: number, h = 1e-5): number {
  return (f(x + h) - f(x - h)) / (2 * h);
}
