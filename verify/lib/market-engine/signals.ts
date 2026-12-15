/**
 * S15, S21, S23. Volatility calibration, the GDELT gate as measured, and what may touch the displayed price.
 */
import { GARCH_ALPHA, GARCH_BETA, GARCH_OMEGA } from "./constants";
import { prices, type Book } from "./lmsr";

/* ── S15. GARCH calibration ──────────────────────────────────────────────────────────────────────────────── */

/** Throws unless α + β < 1 (covariance stationarity). Asserted before any golden is generated (S15). */
export function assertGarchStationary(alpha: number = GARCH_ALPHA, beta: number = GARCH_BETA): void {
  if (!(alpha >= 0 && beta >= 0 && alpha + beta < 1)) throw new RangeError(`GARCH needs α, β ≥ 0 and α + β < 1 (got ${alpha} + ${beta})`);
}

/** Long-run variance ω/(1 − α − β). At the S15 calibration: 0.00085/0.05 = 0.017. */
export function longRunVariance(omega: number = GARCH_OMEGA, alpha: number = GARCH_ALPHA, beta: number = GARCH_BETA): number {
  assertGarchStationary(alpha, beta);
  return omega / (1 - alpha - beta);
}

/** Long-run σ = √(ω/(1 − α − β)). At the S15 calibration ≈ 0.130 (was ≈ 0.045, pinned under the 0.09 floor). */
export function longRunSigma(omega: number = GARCH_OMEGA, alpha: number = GARCH_ALPHA, beta: number = GARCH_BETA): number {
  return Math.sqrt(longRunVariance(omega, alpha, beta));
}

/* ── S21. The GDELT gate, as measured ────────────────────────────────────────────────────────────────────── */

/**
 * P = 1 − exp(−1.20·1.35·k), k = match count — S21 exactly as printed.
 *
 * SPEC DEFECT (S21): as printed, one match gives 1 − e^(−1.62) = 0.802, not the 0.506 the same paragraph quotes. The
 * quoted 0.506 and 0.756 come from the LIVE formula in lib/gdelt.ts, P = 1 − exp(−0.25·matches·θ·(1 + v)), with
 * θ = 1.20 and v = 1.35: 0.25·1.20·2.35 = 0.705 per match. The printed formula drops the 0.25 and writes v for (1 + v).
 * Separately, the live code clamps θ to [0, 1], so θ = 1.20 cannot occur; at θ = 1, v = 1.35 the exponent is 0.5875
 * per match and two matches still give 0.691 > 0.6. Either way the 0.6 gate trips on two articles.
 *
 * Whether to recalibrate the coefficient or replace the gate with a direct non-termination test is a decision the spec
 * leaves open ("recalibrate … or replace"), so the live gate is unchanged. This function exists so the finding is tested.
 */
export function gdeltGateAsPrinted(matches: number): number {
  if (!(matches >= 0) || !Number.isFinite(matches)) throw new RangeError("match count must be finite and ≥ 0");
  return 1 - Math.exp(-1.2 * 1.35 * matches);
}

/* ── S23. Determinism: the displayed price ───────────────────────────────────────────────────────────────── */

/**
 * The displayed price p_i: a pure function of (q, b, n). It takes no account, no time and no volume, so two accounts
 * looking at one book see one price and no wall-clock or cumulative-volume term can reach it (S23, S27).
 */
export function displayedPrice(book: Book, i: number): number {
  const p = prices(book);
  if (!Number.isInteger(i) || i < 0 || i >= p.length) throw new RangeError(`outcome index ${i} out of range`);
  return p[i];
}

/**
 * userMultiplier^2.23 belongs in the account's PAYOFF, never the price (S23). Applied to a settled payout only.
 * Mirrors lib/mpp-math.ts `accountPayoutFactor`.
 */
export function accountPayoff(payout: number, userMultiplier: number): number {
  if (!Number.isFinite(payout) || !(userMultiplier > 0) || !Number.isFinite(userMultiplier)) {
    throw new RangeError("payout must be finite and the multiplier finite and > 0");
  }
  return payout * Math.pow(userMultiplier, 2.23);
}
