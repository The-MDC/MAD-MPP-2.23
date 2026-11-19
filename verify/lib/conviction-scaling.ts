/**
 * Scale behaviour of MADConv (maths file §15, M2). Library only; calculateConviction is untouched and no canonical
 * exponent is changed. The exponents are canon, so choosing between the two options below is the founder's decision.
 *
 * calculateConviction multiplies t^1.35 · c^0.75 · d^1.45 · ψ^1.15 (then M_nft and L_θ, which are not power terms).
 * The four exponents sum to 4.70, so scaling every input by λ scales the score by λ^4.70: increasing returns to scale.
 * Doubling gives ×25.99, a tenfold position ×50,119.
 *
 *   Option A: normalise the exponent vector to sum to 1. Doubling every input doubles the score (degree 1).
 *   Option B: keep 4.70 on purpose, publish what it means (concentration wins) and let the position cap carry the load.
 *
 * This module gives both, with the homogeneity degree as a number you can test, so whichever is chosen has a failing
 * test to turn green first.
 */
import { calculateConviction } from "./gambit-game-math";

export interface ConvictionExponents {
  readonly t: number;
  readonly c: number;
  readonly d: number;
  readonly p: number;
}

/** The canonical exponents as shipped in calculateConviction. */
export const CANONICAL_EXPONENTS: ConvictionExponents = { t: 1.35, c: 0.75, d: 1.45, p: 1.15 };

/** Homogeneity degree: f(λx) = λ^degree · f(x). For a Cobb-Douglas form it is the sum of the exponents. */
export function homogeneityDegree(e: ConvictionExponents): number {
  return e.t + e.c + e.d + e.p;
}

/** Option A: the exponents divided by their sum, so the degree is exactly 1. */
export function normalisedExponents(e: ConvictionExponents = CANONICAL_EXPONENTS): ConvictionExponents {
  const s = homogeneityDegree(e);
  if (!(s > 0)) return e;
  return { t: e.t / s, c: e.c / s, d: e.d / s, p: e.p / s };
}

/** The power-law core with arbitrary exponents. Negative inputs are treated as 0, as calculateConviction does. */
export function convictionCore(t: number, c: number, d: number, p: number, e: ConvictionExponents): number {
  const r =
    Math.pow(Math.max(t, 0), e.t) * Math.pow(Math.max(c, 0), e.c) * Math.pow(Math.max(d, 0), e.d) * Math.pow(Math.max(p, 0), e.p);
  return Number.isFinite(r) ? r : 0;
}

/** Option A as a full score: the normalised core times the same M_nft and L_θ terms calculateConviction applies. */
export function convictionNormalised(t: number, c: number, d: number, p: number, nftMult = 1, lunarMultiplier = 1): number {
  const m = Number.isFinite(nftMult) ? nftMult : 1;
  const l = Number.isFinite(lunarMultiplier) ? lunarMultiplier : 1;
  const r = convictionCore(t, c, d, p, normalisedExponents()) * m * l;
  return Number.isFinite(r) ? r : 0;
}

/** What scaling every input by λ does to a score of the given degree. */
export function scaleFactor(lambda: number, degree: number): number {
  return Math.pow(Math.max(lambda, 0), degree);
}

/**
 * Measured, not assumed: the ratio calculateConviction(λ·x) / calculateConviction(x). Equals λ^4.70 for the shipped
 * function, and is the number a homogeneity test at the chosen degree compares against.
 */
export function measuredScale(lambda: number, t: number, c: number, d: number, p: number): number {
  const base = calculateConviction(t, c, d, p, 1, 1);
  if (!(base > 0)) return 0;
  return calculateConviction(lambda * t, lambda * c, lambda * d, lambda * p, 1, 1) / base;
}
