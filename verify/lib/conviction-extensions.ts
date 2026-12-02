/**
 * MAD Gambit — conviction extensions (legacy-maths port, 2026-11-23).
 *
 * Additive. Nothing here changes a canon constant or an existing export; it
 * only reads PLATFORM from gambit-game-math.ts. Pure and deterministic.
 *
 * What is in here, and where it came from:
 *   A. Rake-aware sizing        kellyNetOfRake
 *        Kelly in gambit-game-math.ts is gross of the 1.88% fee. This is the
 *        same sizing on the odds a bettor actually receives (fee on the stake).
 *   B. Calibration              murphyDecomposition, betaBinomialBaseRate, shinDeVig
 *        Brier is already in bayesian-conviction.ts. These say WHY a forecaster
 *        scores as they do, replace the fixed 0.4 prior with a learned base
 *        rate, and de-vig 3+ outcome books (market-view.ts#deVig is proportional).
 *   C. Seeded stochastic decay  stochasticDecayClamped
 *        Port of ConvictionMathEngine.kt#calculateStochasticDecay. The TS
 *        stochasticDecay has no [0,1] clamp and takes the Wiener draw as input.
 *   D. Attention, sentiment and station (Drive "AI Studio" paste, 2026-05-31,
 *      and the MAD HAT Mathematical Handoff, 2026-07-13)
 *        earlyBirdBonus, reputationMultiplier, timeWeightedContribution,
 *        effectiveAttention, aggregateSentiment, engagementVelocity,
 *        meetsMinimums, viralityEulerStep
 *   E. Engine Room §12b, "spec only, not in code yet"
 *        projectedBrandMove, adRevenueLossMillions, projectionConfidence
 *
 * Every default below that came from a legacy document is a PROPOSAL until the
 * founder rules on it. The legacy sources disagree with each other in places
 * (sentiment fatigue mu 0.12 vs 0.15; participant decay lambda 0.12–0.28/h vs
 * the 0.08/h default of attentionDecay). See PART 0 §5 "Legacy maths port".
 * None of this is wired to a route, a contract or a UI.
 */
import { PLATFORM } from "./gambit-game-math";

const finite = (n: number, fallback = 0): number => (Number.isFinite(n) ? n : fallback);
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/* ── A. Rake-aware sizing ─────────────────────────────────────────────── */

/**
 * Fractional Kelly on odds net of the platform fee.
 *
 * `price` is the YES price in (0,1). Gross net-odds on a held-to-resolution
 * position are (1 − price) / price.
 *
 * feeBase "stake" (default) is how the platform charges: splitFee(spend) takes
 * the 1.88% off the amount staked, so only (1 − φ) of the stake buys shares and
 * the net odds are (1 − φ − price) / price. At p = 0.60, price = 0.50: 18.4372%
 * full Kelly against 20% gross.
 *
 * feeBase "winnings" takes the fee off the profit instead:
 * ((1 − price) / price) · (1 − φ). Same case: 19.2336%. Kept because an earlier
 * audit used it; the two differ and the choice is logged as an open item.
 *
 * Returns a bankroll fraction in [0,1]; 0 when there is no edge after the fee.
 * Held to resolution only: a sell pays the fee again on proceeds (lmsr-sell.ts).
 */
export function kellyNetOfRake(
  pWin: number,
  price: number,
  scale = 0.5,
  rakeBps: number = PLATFORM.FEE_BPS,
  feeBase: "stake" | "winnings" = "stake",
): number {
  const p = clamp(finite(pWin, 0), 0, 1);
  const px = finite(price, 0);
  if (px <= 0 || px >= 1) return 0;
  const rake = clamp(finite(rakeBps, 0), 0, 10_000) / 10_000;
  const b = feeBase === "winnings" ? ((1 - px) / px) * (1 - rake) : (1 - px - rake) / px;
  if (b <= 0) return 0;
  const full = (p * b - (1 - p)) / b;
  return Math.max(0, full * clamp(finite(scale, 0), 0, 1));
}

/* ── B. Calibration ───────────────────────────────────────────────────── */

export interface MurphyResult {
  brier: number; // mean (f − o)²
  reliability: number; // calibration error, lower is better
  resolution: number; // how far forecasts separate from the base rate, higher is better
  uncertainty: number; // o̅(1 − o̅), the difficulty of the question set
  skill: number; // (resolution − reliability) / uncertainty; > 0 beats always saying the base rate
  residual: number; // brier − (reliability − resolution + uncertainty): within-bin spread, exact identity
  bins: number;
  n: number;
}

/**
 * Murphy (1973) decomposition of the Brier score:
 *   Brier = reliability − resolution + uncertainty (+ a within-bin residual).
 * Forecasts are in [0,1]; outcomes are 0 or 1. Returns zeros for empty or
 * mismatched input rather than NaN.
 */
export function murphyDecomposition(forecasts: number[], outcomes: number[], bins = 10): MurphyResult {
  const n = Math.min(forecasts.length, outcomes.length);
  const k = Math.max(1, Math.floor(bins));
  if (n === 0 || forecasts.length !== outcomes.length) {
    return { brier: 0, reliability: 0, resolution: 0, uncertainty: 0, skill: 0, residual: 0, bins: k, n: 0 };
  }
  const f = forecasts.map((x) => clamp(finite(x, 0.5), 0, 1));
  const o = outcomes.map((x): number => (x >= 0.5 ? 1 : 0));
  const base = o.reduce((a, b) => a + b, 0) / n;
  const nk = new Array<number>(k).fill(0);
  const fs = new Array<number>(k).fill(0);
  const os = new Array<number>(k).fill(0);
  for (let i = 0; i < n; i++) {
    const j = Math.min(k - 1, Math.floor(f[i] * k));
    nk[j] += 1;
    fs[j] += f[i];
    os[j] += o[i];
  }
  let rel = 0;
  let res = 0;
  for (let j = 0; j < k; j++) {
    if (nk[j] === 0) continue;
    const fbar = fs[j] / nk[j];
    const obar = os[j] / nk[j];
    rel += (nk[j] * (fbar - obar) ** 2) / n;
    res += (nk[j] * (obar - base) ** 2) / n;
  }
  const unc = base * (1 - base);
  const brier = f.reduce((a, x, i) => a + (x - o[i]) ** 2, 0) / n;
  return {
    brier,
    reliability: rel,
    resolution: res,
    uncertainty: unc,
    // 1 - Brier/uncertainty: includes within-bin variance (the residual), so a forecaster
    // worse than the base rate never reads as positive skill.
    skill: unc > 0 ? 1 - brier / unc : 0,
    residual: brier - (rel - res + unc),
    bins: k,
    n,
  };
}

export interface BaseRate {
  alpha: number;
  beta: number;
  mean: number;
  variance: number;
  /** alpha + beta: how many observations the estimate is worth. */
  weight: number;
}

/**
 * Beta-Binomial base rate. Default prior is Jeffreys, Beta(½, ½). Use it in place
 * of a fixed prior (the market classifier's conviction prior is a constant 0.4):
 * a category with 3 hits in 4 trials reads 0.70, a category with 300 in 400
 * reads 0.75, and the second is trusted far more.
 */
export function betaBinomialBaseRate(
  successes: number,
  trials: number,
  prior: { alpha: number; beta: number } = { alpha: 0.5, beta: 0.5 },
): BaseRate {
  const t = Math.max(0, Math.floor(finite(trials, 0)));
  const s = clamp(Math.floor(finite(successes, 0)), 0, t);
  const a = Math.max(1e-9, finite(prior.alpha, 0.5)) + s;
  const b = Math.max(1e-9, finite(prior.beta, 0.5)) + (t - s);
  const w = a + b;
  return { alpha: a, beta: b, mean: a / w, variance: (a * b) / (w * w * (w + 1)), weight: w };
}

/**
 * Shin (1993) de-vig for a book of decimal odds with 3 or more outcomes. Solves
 * for the insider-trading share z so the probabilities sum to 1, which moves
 * more of the margin onto long shots than proportional normalisation does.
 * Falls back to proportional when the book has no overround.
 */
export function shinDeVig(odds: number[]): { probs: number[]; z: number } {
  const pi = odds.map((o) => (Number.isFinite(o) && o > 1 ? 1 / o : 0));
  const n = pi.length;
  const booksum = pi.reduce((a, b) => a + b, 0);
  if (n === 0 || booksum <= 0) return { probs: odds.map(() => (n ? 1 / n : 0)), z: 0 };
  const proportional = pi.map((x) => x / booksum);
  if (booksum <= 1 + 1e-12 || n < 3) return { probs: proportional, z: 0 };
  const probsAt = (z: number): number[] =>
    pi.map((x) => (Math.sqrt(z * z + (4 * (1 - z) * x * x) / booksum) - z) / (2 * (1 - z)));
  const gap = (z: number): number => probsAt(z).reduce((a, b) => a + b, 0) - 1;
  let lo = 0;
  let hi = 0.999;
  if (gap(lo) <= 0) return { probs: proportional, z: 0 };
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (gap(mid) > 0) lo = mid;
    else hi = mid;
  }
  const z = (lo + hi) / 2;
  const raw = probsAt(z);
  const sum = raw.reduce((a, b) => a + b, 0);
  return { probs: raw.map((x) => x / sum), z };
}

/* ── C. Seeded stochastic decay ───────────────────────────────────────── */

/** mulberry32: small, fast, deterministic. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * exp(−(α + ½σ²)t + σ·W_t), W_t ~ N(0, t) drawn from a seeded generator, clamped
 * to [0,1]. Same inputs and seed give the same answer. Mirrors the Kotlin client,
 * including its defaults for non-finite input (α 0.1, σ 0.05) and t ≤ 0 → 1.
 */
export function stochasticDecayClamped(alpha: number, sigma: number, t: number, seed: number): number {
  const a = Number.isFinite(alpha) ? Math.max(0, alpha) : 0.1;
  const s = Number.isFinite(sigma) ? Math.max(0, sigma) : 0.05;
  const tt = Number.isFinite(t) ? Math.max(0, t) : 0;
  if (tt <= 0) return 1;
  const rnd = mulberry32(Math.floor(finite(seed, 0)));
  const u1 = Math.max(rnd(), Number.EPSILON);
  const u2 = rnd();
  const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const w = gauss * Math.sqrt(tt);
  return clamp(Math.exp(clamp(-(a + 0.5 * s * s) * tt + s * w, -700, 700)), 0, 1);
}

/* ── D. Attention, sentiment, station ─────────────────────────────────── */

/** Early-bird multiplier 1 + μ·e^(−ν·t). Legacy default μ 0.45, ν 0.06, t in days. */
export function earlyBirdBonus(t: number, mu = 0.45, nu = 0.06): number {
  return 1 + Math.max(0, finite(mu)) * Math.exp(-Math.max(0, finite(nu)) * Math.max(0, finite(t)));
}

/** Station reputation r = 1 + 0.5·ln(1 + d + accuracy + evolution). Natural log assumed. */
export function reputationMultiplier(d: number, accuracy = 0, evolution = 0): number {
  const x = Math.max(0, finite(d)) + Math.max(0, finite(accuracy)) + Math.max(0, finite(evolution));
  return 1 + 0.5 * Math.log(1 + x);
}

/** d_i = Σ impact_k · e^(−δ(T − t_k)): recent contributions weigh more. Events after T are ignored. */
export function timeWeightedContribution(
  events: { impact: number; t: number }[],
  T: number,
  delta = 0.12,
): number {
  const dl = Math.max(0, finite(delta));
  return events.reduce(
    (sum, e) => (e.t > T ? sum : sum + Math.max(0, finite(e.impact)) * Math.exp(-dl * (T - e.t))),
    0,
  );
}

/**
 * t_eff = ∫ a(u)·e^(−λ(T−u)) du, trapezoid over sampled attention. Samples are
 * sorted by time; those after T are dropped. One sample has no duration, so 0.
 * λ is per hour in the legacy text (0.12–0.28 for people, 0.25 for agents).
 */
export function effectiveAttention(samples: { u: number; a: number }[], T: number, lambda = 0.12): number {
  const l = Math.max(0, finite(lambda));
  const pts = samples
    .filter((s) => Number.isFinite(s.u) && Number.isFinite(s.a) && s.u <= T)
    .sort((x, y) => x.u - y.u)
    .map((s) => ({ u: s.u, g: Math.max(0, s.a) * Math.exp(-l * (T - s.u)) }));
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += 0.5 * (pts[i - 1].g + pts[i].g) * (pts[i].u - pts[i - 1].u);
  return total;
}

/**
 * S_agg(T) = S0·e^(−μT) + κ·Σ ψ_i·Conv_i·m_card,i. Fatigue decays the past;
 * collective conviction recharges it. Legacy μ is 0.15 in one paste and 0.12 in
 * another: founder ruling needed.
 */
export function aggregateSentiment(
  s0: number,
  T: number,
  participants: { psi: number; conv: number; cardMultiplier?: number }[],
  mu = 0.15,
  kappa = 0.01,
): number {
  const decayed = Math.max(0, finite(s0)) * Math.exp(-Math.max(0, finite(mu)) * Math.max(0, finite(T)));
  const recharge = participants.reduce(
    (a, p) => a + Math.max(0, finite(p.psi)) * Math.max(0, finite(p.conv)) * Math.max(0, finite(p.cardMultiplier ?? 1, 1)),
    0,
  );
  return decayed + Math.max(0, finite(kappa)) * recharge;
}

/** v(t) ≈ λ·ψ_agg(t)·Conv_total(t): modelled engagement velocity, not a measurement. */
export function engagementVelocity(lambda: number, psiAgg: number, convTotal: number): number {
  return Math.max(0, finite(lambda)) * Math.max(0, finite(psiAgg)) * Math.max(0, finite(convTotal));
}

/** Gate: a participant counts only once t ≥ t_min and d ≥ d_min. */
export function meetsMinimums(t: number, d: number, tMin: number, dMin: number): boolean {
  return finite(t) >= tMin && finite(d) >= dMin;
}

/**
 * One Euler step of dI/dt = β·E_agg·(M − I)·(1 + η·Conv̄). Saturates at M and
 * never goes below 0. The discrete viralityScore/viralityIndex in
 * gambit-game-math.ts stay the shipped approximation.
 */
export function viralityEulerStep(
  I: number,
  dt: number,
  beta: number,
  eAgg: number,
  M: number,
  eta: number,
  convBar: number,
): number {
  const cap = Math.max(0, finite(M));
  const i = clamp(finite(I), 0, cap);
  const rate = Math.max(0, finite(beta)) * Math.max(0, finite(eAgg)) * (cap - i) * (1 + Math.max(0, finite(eta)) * Math.max(0, finite(convBar)));
  return clamp(i + Math.max(0, finite(dt)) * rate, 0, cap);
}

/* ── E. Engine Room §12b projections (spec only until now) ────────────── */

const sigmaBand = (sigma: number): number => clamp(finite(sigma, PLATFORM.SIGMA_MIN), PLATFORM.SIGMA_MIN, PLATFORM.SIGMA_MAX);
const lie = (score: number): number => clamp(finite(score), 0, 100);

/** ProjectedStockMove = LieScore · σ · k_category. k ≈ 0.019 baseline. σ is held inside the canon band. */
export function projectedBrandMove(lieScore: number, sigma: number, k = 0.019): number {
  return lie(lieScore) * sigmaBand(sigma) * Math.max(0, finite(k));
}

/** AdRevenueLoss = LieScore · σ · 0.9, in $ millions. */
export function adRevenueLossMillions(lieScore: number, sigma: number): number {
  return lie(lieScore) * sigmaBand(sigma) * 0.9;
}

/** Confidence interval half-width label from the spec: 58 + LieScore · 0.32. */
export function projectionConfidence(lieScore: number): number {
  return 58 + lie(lieScore) * 0.32;
}
