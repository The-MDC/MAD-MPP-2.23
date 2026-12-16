/**
 * S4–S9 and S14. Break-even price, exposure, the bound, rake placement, and the impact bound.
 *
 * Rake placement (S8): α = 1 + r_a multiplies the premium the maker keeps; c = 1 − r_b multiplies what the maker pays.
 * The canonical placement is rake on stake (S4, S6, S12): r_a = r, r_b = 0, so α = 1 + r and c = 1.
 *
 *   p*    = c/α                                                   (S8; = 1/(1+r) = 0.98155 on stake, S4)
 *   L(q)  = c·q − α·S(q)                                          (S8; = q − (1+r)·S(q) on stake, S5)
 *   L'(q) = c − α·p_i(q),   L''(q) = −α·p(1−p)/b < 0              (S5)
 *   q*    = b · ln( (n−1)·p* / (1−p*) )                          (S8; = b·ln((n−1)/r) on stake, S6)
 *   L_max = α·b·[ p*·ln((n−1)p* / (1−p*)) − ln( (n−1)/(n·(1−p*)) ) ] (S8)
 *         = b · [ ln((n−1)/r) − (1+r)·ln( (n−1)(1+r)/(r·n) ) ]    (S6, on stake — the same number, tested)
 *
 * SPEC NOTE (S8): the printed q* and L_max use an unsubscripted `p` ("(1−p)", "p·ln"). Read as p* — the derivation only
 * closes that way — and implemented as p*.
 *
 * RECONCILED (S6 table, 2026-12-15): L_max at b = 1,200, n = 2, r = 0.0188 is 734.99 (734.9921215…). The spec's
 * printed 735.5 is WRONG. Three independent computations agree on 734.99: the S6 closed form, the S8 general form with
 * p* = c/α, and L(q*) = q* − (1+r)·S(q*) evaluated directly at q* = b·ln(1/r) = 4,768.68. 735.5 is what the S6 formula
 * gives at r ≈ 0.01867, so it was most likely computed with a different rake. Quote 734.99 everywhere; never 735.5.
 * The other rows match (1,215.06; 1,823.94; 2,385.92).
 * The S8 family likewise recomputes to 719.78 (winnings only, spec 719.9) and 727.38 (even split, spec 727.7), and
 * p*(1−p*) = 0.018113 (spec 0.018109). The formulas are implemented exactly; the tests pin the recomputed values and
 * name the printed ones, so the copy can be corrected.
 */
import { r as RAKE, SIGMA_MAX, SIGMA_MIN } from "./constants";
import { S } from "./lmsr";

export interface RakePlacement {
  /** r_a — rake on the premium the maker keeps. α = 1 + r_a. */
  readonly r_a: number;
  /** r_b — rake on what the maker pays. c = 1 − r_b. */
  readonly r_b: number;
}

/** The canonical placement: all rake on stake (S4, S6, S12). */
export const STAKE_ONLY: RakePlacement = { r_a: RAKE, r_b: 0 };
/** Rake on winnings only (S8 comparison case). */
export const WINNINGS_ONLY: RakePlacement = { r_a: 0, r_b: RAKE };
/** Even split (S8 comparison case): r_a = r_b = 0.0094. */
export const EVEN_SPLIT: RakePlacement = { r_a: RAKE / 2, r_b: RAKE / 2 };

/** α = 1 + r_a. */
export function alphaOf(rp: RakePlacement): number {
  return 1 + rp.r_a;
}
/** c = 1 − r_b. */
export function cOf(rp: RakePlacement): number {
  return 1 - rp.r_b;
}

/** p* = c/α (S8). On stake this is 1/(1+r) (S4). */
export function pStar(rp: RakePlacement = STAKE_ONLY): number {
  return cOf(rp) / alphaOf(rp);
}

/** Per-fill margin m(q) = α·p_i(q) − c; on stake (1+r)·p_i − 1 (S4). Negative below p*. */
export function margin(p: number, rp: RakePlacement = STAKE_ONLY): number {
  return alphaOf(rp) * p - cOf(rp);
}

/** L(q) = c·q − α·S(q): the maker's loss if outcome i wins, one outcome moved from uniform (S5, S8). */
export function L(q: number, b: number, n: number, rp: RakePlacement = STAKE_ONLY): number {
  return cOf(rp) * q - alphaOf(rp) * S(q, b, n);
}

/** L'(q) = c − α·p_i(q), with p_i for one outcome at q and the rest at 0 (S5). */
export function Lprime(q: number, b: number, n: number, rp: RakePlacement = STAKE_ONLY): number {
  return cOf(rp) - alphaOf(rp) * singleOutcomePrice(q, b, n);
}

/** L''(q) = −α·p(1−p)/b, strictly negative for every finite q (S5). */
export function Lsecond(q: number, b: number, n: number, rp: RakePlacement = STAKE_ONLY): number {
  const p = singleOutcomePrice(q, b, n);
  return (-alphaOf(rp) * p * (1 - p)) / b;
}

/** p_i when outcome i holds q and the other n−1 hold 0: e^(q/b)/(e^(q/b) + n − 1), stable for large |q|. */
export function singleOutcomePrice(q: number, b: number, n: number): number {
  const x = q / b;
  if (x >= 0) return 1 / (1 + (n - 1) * Math.exp(-x));
  const e = Math.exp(x);
  return e / (e + n - 1);
}

function assertBN(b: number, n: number): void {
  if (!(b > 0) || !Number.isFinite(b) || !Number.isInteger(n) || n < 2) {
    throw new RangeError("need finite b > 0 and integer n ≥ 2");
  }
}

function assertPlacement(rp: RakePlacement): void {
  const ps = pStar(rp);
  if (!(ps > 0 && ps < 1)) throw new RangeError("rake placement must give 0 < p* < 1");
}

/** q* = b · ln( (n−1)·p* / (1−p*) ) — the unique maximiser of L (S6, S8). */
export function qStar(b: number, n: number, rp: RakePlacement = STAKE_ONLY): number {
  assertBN(b, n);
  assertPlacement(rp);
  const ps = pStar(rp);
  return b * Math.log(((n - 1) * ps) / (1 - ps));
}

/** L_max = α·b·[ p*·ln((n−1)p* / (1−p*)) − ln( (n−1)/(n·(1−p*)) ) ] (S8). Linear in b. */
export function Lmax(b: number, n: number, rp: RakePlacement = STAKE_ONLY): number {
  assertBN(b, n);
  assertPlacement(rp);
  const ps = pStar(rp);
  const a = alphaOf(rp);
  return a * b * (ps * Math.log(((n - 1) * ps) / (1 - ps)) - Math.log((n - 1) / (n * (1 - ps))));
}

/** S6 form, rake on stake: L_max = b · [ ln((n−1)/r) − (1+r)·ln( (n−1)(1+r)/(r·n) ) ]. */
export function LmaxStake(b: number, n: number, rake: number = RAKE): number {
  assertBN(b, n);
  return b * (Math.log((n - 1) / rake) - (1 + rake) * Math.log(((n - 1) * (1 + rake)) / (rake * n)));
}

/** Gross exposure = b · ln n. PUBLISH: the subsidy cap per market (S7). The reserve is sized against this. */
export function grossExposure(b: number, n: number): number {
  assertBN(b, n);
  return b * Math.log(n);
}

/** Net exposure = L_max(b, n, r). PUBLISH: the worst case the rules permit (S7). */
export function netExposure(b: number, n: number, rp: RakePlacement = STAKE_ONLY): number {
  return Lmax(b, n, rp);
}

/** The quadratic flatness of L near q* (S9): L ≈ L_max − ½·α·(p*(1−p*)/b)·(q − q*)². Returns the drop below L_max. */
export function lossDropNearPeak(dq: number, b: number, rp: RakePlacement = STAKE_ONLY): number {
  const ps = pStar(rp);
  return 0.5 * alphaOf(rp) * ((ps * (1 - ps)) / b) * dq * dq;
}

/* ── S14. Depth map and bounded price impact ─────────────────────────────────────────────────────────────── */

/** b = k/σ (S14). Requires k > 0 and σ > 0. */
export function depthFromSigma(k: number, sigma: number): number {
  if (!(k > 0) || !Number.isFinite(k) || !(sigma > 0) || !Number.isFinite(sigma)) {
    throw new RangeError("b = k/σ needs finite k > 0 and σ > 0");
  }
  return k / sigma;
}

/** |∂p/∂q| ≤ σ_max/(4k) = 0.17/k. PUBLISH: the fifth guarantee (S14). */
export function impactBound(k: number): number {
  if (!(k > 0) || !Number.isFinite(k)) throw new RangeError("impact bound needs finite k > 0");
  return SIGMA_MAX / (4 * k);
}

/** Q_max = 4·Δ·k/σ_max: the largest fill whose price move is guaranteed ≤ Δ (S14). */
export function qMaxForMove(delta: number, k: number): number {
  if (!(delta > 0) || !(k > 0)) throw new RangeError("Q_max needs Δ > 0 and k > 0");
  return (4 * delta * k) / SIGMA_MAX;
}

/**
 * R1 (priced manipulation, 2026-12-16). Manipulation of an LMSR book is not prevented, it is PRICED. On a binary book,
 * buying outcome i from price p0 to p1 > p0 costs (before rake)
 *
 *   ΔC = b · ln((1 − p0)/(1 − p1))       and needs   Δq = b · [logit(p1) − logit(p0)]   shares.
 *
 * Both are known before the trade. The maker's worst case on the resulting book stays inside L_max(b, n) because every
 * such fill still passes the S11 loss check and the S9 reserve check, and a single fill is further capped by the S14
 * impact bound. Selling back unwinds at the same curve, so a round trip costs the manipulator at least the rake.
 * Exact for n = 2; for n > 2 it is the cost when the other outcomes keep their relative weights (moving one outcome
 * against the rest), which is how a single-outcome fill moves an LMSR book.
 */
export function costToMove(b: number, p0: number, p1: number): number {
  assertPriceMove(b, p0, p1);
  return b * Math.log((1 - p0) / (1 - p1));
}

/** Shares of one outcome needed to move its price from p0 to p1 on a binary LMSR book: b·(logit p1 − logit p0). */
export function sharesToMove(b: number, p0: number, p1: number): number {
  assertPriceMove(b, p0, p1);
  const logit = (p: number) => Math.log(p / (1 - p));
  return b * (logit(p1) - logit(p0));
}

function assertPriceMove(b: number, p0: number, p1: number): void {
  if (!(b > 0) || !Number.isFinite(b)) throw new RangeError("b must be finite and > 0");
  for (const p of [p0, p1]) if (!(p > 0 && p < 1)) throw new RangeError(`price must be in (0, 1), got ${p}`);
}

/* ── Fix 1 (Boardy F1, 2026-12-16): reserve on the widest b a market can reach, not the b in force now ───────── */

/**
 * The widest depth a market can reach over its life when b = k/σ and σ is clamped to [σ_min, σ_max]: b_sup = k/σ_min.
 * Liability written while b was wide is not recovered when b narrows later, so every lifetime bound uses b_sup.
 */
export function lifetimeDepth(k: number): number {
  return depthFromSigma(k, SIGMA_MIN);
}

/**
 * Per-market reserve floor over the whole life: L_max(b_sup, n). Proof sketch (single-outcome buys from q ≥ 0): each
 * unit bought at depth b_t ≤ b_sup costs α·p_{b_t}(q) ≥ α·p_{b_sup}(q), so its loss c − α·p is at most the loss it
 * would have at b_sup; integrating the positive part up to q*(b_sup) gives L_max(b_sup) and nothing past it adds
 * loss. Sells refund ΔC at the current depth and so add no loss. Fuzzed in market-engine.redteam.test.ts (RT-2).
 * This is tighter than the gross b_sup·ln n because the rake funds part of the curve.
 */
export function reserveFloor(bSup: number, n: number, rp: RakePlacement = STAKE_ONLY): number {
  return Lmax(bSup, n, rp);
}

/** Σ over open markets of L_max(b_sup, n): what the separate reserve contract must hold at minimum. */
export function portfolioReserveFloor(markets: ReadonlyArray<{ bSup: number; n: number }>, rp: RakePlacement = STAKE_ONLY): number {
  let total = 0;
  for (const m of markets) total += reserveFloor(m.bSup, m.n, rp);
  return total;
}
