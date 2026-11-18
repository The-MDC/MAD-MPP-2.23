/**
 * Payout vectors: how a resolved market pays, as numerators over the outcomes, not as a winning index.
 *
 * Why. `ResolutionState.outcome` is `"YES" | "NO" | null` today, so a multi-outcome market, an Over/Under band, a tie, a
 * scalar split and a partial void cannot be represented. The Conditional Tokens standard (Gnosis, the founder's
 * `prediction-market-resolution` skill) pays a numerator vector: `[1,0]` is a win, `[1,1]` a void settled 50/50, `[3,1]` a
 * scalar split, and a FULL SET of outcomes is always redeemable for its collateral, which is what pins the outcome prices
 * to sum to 1. MASTER, coverage audit finding 7 and S19 structure rule 5.
 *
 * This module is pure and is not yet wired into `market-resolution.ts` (that is S8, one change in the kernel).
 */
export type PayoutVector = readonly number[];

/** Fractions that sum to exactly 1 (within float error). Throws on a vector that cannot pay. */
export function normalisePayouts(p: PayoutVector): number[] {
  if (p.length < 2) throw new RangeError("a payout vector needs at least two outcomes");
  let total = 0;
  for (const x of p) {
    if (!Number.isFinite(x) || x < 0) throw new RangeError("payout numerators must be finite and non-negative");
    total += x;
  }
  if (total <= 0) throw new RangeError("payout numerators must not all be zero");
  return p.map((x) => x / total);
}

export function winVector(outcomes: number, winner: number): number[] {
  if (!Number.isInteger(outcomes) || outcomes < 2) throw new RangeError("outcomes must be an integer of at least 2");
  if (!Number.isInteger(winner) || winner < 0 || winner >= outcomes) throw new RangeError("winner out of range");
  return Array.from({ length: outcomes }, (_, i) => (i === winner ? 1 : 0));
}

/** A void: every outcome pays an equal share. Holders of a full set still get their collateral back. */
export function voidVector(outcomes: number): number[] {
  if (!Number.isInteger(outcomes) || outcomes < 2) throw new RangeError("outcomes must be an integer of at least 2");
  return Array.from({ length: outcomes }, () => 1 / outcomes);
}

/** A scalar market on [lower, upper]: the "long" side pays its position along the range, clipped at the ends. */
export function scalarVector(value: number, lower: number, upper: number): [number, number] {
  if (!(upper > lower)) throw new RangeError("upper must exceed lower");
  if (!Number.isFinite(value)) return [0.5, 0.5];
  const t = Math.min(1, Math.max(0, (value - lower) / (upper - lower)));
  return [t, 1 - t];
}

/** The existing three-valued outcome, expressed as a vector over [YES, NO]. CANCEL pays 50/50. */
export function fromBinaryOutcome(o: "YES" | "NO" | "CANCEL"): [number, number] {
  return o === "YES" ? [1, 0] : o === "NO" ? [0, 1] : [0.5, 0.5];
}

/** What a holder of `shares` (one entry per outcome) receives per unit of collateral. */
export function holderPayout(shares: readonly number[], payouts: PayoutVector, collateralPerShare = 1): number {
  const f = normalisePayouts(payouts);
  if (shares.length !== f.length) throw new RangeError("shares and payouts must have the same length");
  let out = 0;
  for (let i = 0; i < f.length; i++) {
    const s = shares[i] ?? 0;
    if (!Number.isFinite(s) || s < 0) throw new RangeError("shares must be finite and non-negative");
    out += s * (f[i] ?? 0) * collateralPerShare;
  }
  return out;
}

/** Collateral paid out minus collateral locked, for the whole market: zero when the books balance. */
export function conservationError(totalSharesPerOutcome: readonly number[], payouts: PayoutVector, collateralPerShare = 1): number {
  const f = normalisePayouts(payouts);
  const fullSets = Math.min(...totalSharesPerOutcome);
  const paid = holderPayout(totalSharesPerOutcome, f, collateralPerShare);
  // A market backed by `fullSets` complete sets locks `fullSets * collateralPerShare`; any surplus shares are unbacked.
  return paid - fullSets * collateralPerShare;
}
