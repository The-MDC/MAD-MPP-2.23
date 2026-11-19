/**
 * The machinery around the spread family (maths file §20, M7): the EWMA anchor, the funding term, the Engle–Granger
 * cointegration test that refuses a pair, and the pairing gate. Library only. lib/spread-market.ts already holds the
 * logit spread S = logit(p_A) − logit(p_B) and the spec validator; canOpen there still refuses every market, and this file
 * does not change that. Hard holds stand: nothing opens until Sim E (the pair manipulator) and the refusal below both
 * fire, and the exposure gate is live first.
 *
 * κ (funding strength), the EWMA span and every threshold are CALIBRATION and stay server-side: they are parameters
 * here, with no defaults a caller could mistake for the shipped values (except the statistical constants).
 *
 * THE TEST. Regress one leg's logit on the other over at least `minTicks` ticks (a₀ + β·logit(p_B) + u), then test the
 * residual u for a unit root with a Dickey–Fuller regression Δuₜ = ρ·uₜ₋₁ + Σφⱼ·Δuₜ₋ⱼ + ε (no constant: the residual has
 * mean zero by construction). A pair is accepted only if the t-statistic of ρ is BELOW the critical value (rejecting a
 * unit root in the residual = the legs share a stochastic trend). The critical values are not Dickey–Fuller's: the
 * residual is estimated, so MacKinnon's response surface applies. N = 2 variables, constant in the cointegrating regression:
 *     CV(T) = β∞ + β₁/T + β₂/T²,   5%: −3.3377, −5.967, −8.98   (MacKinnon 2010, QED Working Paper 1227, N = 2;
 *     1%: −3.9001, −10.534, −30.03 · 10%: −3.0462, −4.069, −5.73. Checked against the published table 2026-11-18.)
 */
import { logit } from "./spread-market";

/** One EWMA step: new = (1 − λ)·prev + λ·x. λ in (0, 1]; a bad λ returns prev unchanged. */
export function ewmaStep(prev: number, x: number, lambda: number): number {
  if (!(lambda > 0 && lambda <= 1) || !Number.isFinite(x)) return prev;
  return (1 - lambda) * prev + lambda * x;
}

/** The EWMA of a series, seeded with its first value. */
export function ewmaSeries(xs: readonly number[], lambda: number): number[] {
  const out: number[] = [];
  let m = xs[0] ?? 0;
  for (let i = 0; i < xs.length; i++) {
    m = i === 0 ? (xs[0] ?? 0) : ewmaStep(m, xs[i] ?? m, lambda);
    out.push(m);
  }
  return out;
}

/** Funding per tick on a leg that has drifted from its anchor: κ·(S − S̄). Positive when S is above the anchor. */
export function fundingTerm(spreadNow: number, anchor: number, kappa: number): number {
  if (!Number.isFinite(spreadNow) || !Number.isFinite(anchor) || !Number.isFinite(kappa)) return 0;
  return kappa * (spreadNow - anchor);
}

export interface OlsFit {
  intercept: number;
  slope: number;
  residuals: number[];
  n: number;
}

/** Ordinary least squares of y on x with an intercept. */
export function ols(y: readonly number[], x: readonly number[]): OlsFit {
  const n = Math.min(y.length, x.length);
  if (n < 2) return { intercept: 0, slope: 0, residuals: [], n };
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += x[i] ?? 0;
    sy += y[i] ?? 0;
  }
  const mx = sx / n;
  const my = sy / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (x[i] ?? 0) - mx;
    sxx += dx * dx;
    sxy += dx * ((y[i] ?? 0) - my);
  }
  const slope = sxx > 0 ? sxy / sxx : 0;
  const intercept = my - slope * mx;
  const residuals: number[] = [];
  for (let i = 0; i < n; i++) residuals.push((y[i] ?? 0) - intercept - slope * (x[i] ?? 0));
  return { intercept, slope, residuals, n };
}

/** Solve A·z = c by Gaussian elimination with partial pivoting. Returns null if A is singular. */
function solve(A: number[][], c: number[]): number[] | null {
  const n = c.length;
  const M = A.map((row, i) => [...row, c[i] ?? 0]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r]![col]!) > Math.abs(M[piv]![col]!)) piv = r;
    if (Math.abs(M[piv]![col]!) < 1e-12) return null;
    [M[col], M[piv]] = [M[piv]!, M[col]!];
    for (let r = col + 1; r < n; r++) {
      const f = M[r]![col]! / M[col]![col]!;
      for (let k = col; k <= n; k++) M[r]![k]! -= f * M[col]![k]!;
    }
  }
  const z = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r]![n]!;
    for (let k = r + 1; k < n; k++) s -= M[r]![k]! * z[k]!;
    z[r] = s / M[r]![r]!;
  }
  return z;
}

/**
 * The Dickey–Fuller t-statistic of ρ in Δuₜ = ρ·uₜ₋₁ + Σ_{j=1..lags} φⱼ·Δuₜ₋ⱼ + εₜ, with no constant. More negative means
 * stronger evidence against a unit root. Returns NaN when there are too few points or the regression is singular.
 */
export function dickeyFullerStat(u: readonly number[], lags = 0): number {
  const L = Math.max(0, Math.floor(lags));
  const rows: { y: number; x: number[] }[] = [];
  for (let t = L + 1; t < u.length; t++) {
    const x = [u[t - 1] ?? 0];
    for (let j = 1; j <= L; j++) x.push((u[t - j] ?? 0) - (u[t - j - 1] ?? 0));
    rows.push({ y: (u[t] ?? 0) - (u[t - 1] ?? 0), x });
  }
  const k = L + 1;
  if (rows.length <= k + 1) return Number.NaN;
  const XtX = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const Xty = new Array<number>(k).fill(0);
  for (const r of rows) {
    for (let i = 0; i < k; i++) {
      Xty[i]! += r.x[i]! * r.y;
      for (let j = 0; j < k; j++) XtX[i]![j]! += r.x[i]! * r.x[j]!;
    }
  }
  const beta = solve(XtX, Xty);
  if (!beta) return Number.NaN;
  let rss = 0;
  for (const r of rows) {
    let fit = 0;
    for (let i = 0; i < k; i++) fit += beta[i]! * r.x[i]!;
    rss += (r.y - fit) ** 2;
  }
  const sigma2 = rss / (rows.length - k);
  // (XtX)^-1[0][0] via solving XtX · v = e0
  const e0 = new Array<number>(k).fill(0);
  e0[0] = 1;
  const inv0 = solve(XtX, e0);
  if (!inv0 || !(inv0[0]! > 0)) return Number.NaN;
  const se = Math.sqrt(sigma2 * inv0[0]!);
  return se > 0 ? beta[0]! / se : Number.NaN;
}

export type EgLevel = 0.01 | 0.05 | 0.1;

/** MacKinnon (2010) response-surface coefficients [β∞, β₁, β₂], N = 2 variables, constant in the cointegrating regression. */
export const MACKINNON_N2_CONSTANT: Readonly<Record<EgLevel, readonly [number, number, number]>> = {
  0.01: [-3.9001, -10.534, -30.03],
  0.05: [-3.3377, -5.967, -8.98],
  0.1: [-3.0462, -4.069, -5.73],
};

/** The critical value for a sample of T observations at the given level. */
export function engleGrangerCritical(T: number, level: EgLevel = 0.05): number {
  const [b0, b1, b2] = MACKINNON_N2_CONSTANT[level];
  return b0 + b1 / T + b2 / (T * T);
}

export interface EngleGrangerResult {
  accepted: boolean;
  /** Why a pair was refused; empty when accepted. */
  reason: string;
  stat: number;
  critical: number;
  n: number;
  /** Cointegrating coefficient: logit(A) = intercept + beta·logit(B) + u. */
  beta: number;
  intercept: number;
}

export interface EngleGrangerOptions {
  /** Fewest ticks a tape may have. A parameter, not a default: the shipped value is calibration. */
  minTicks: number;
  level?: EgLevel;
  /** Augmenting lags in the Dickey–Fuller regression. */
  lags?: number;
}

/** Engle–Granger on two series of logits: refuse the pair unless a unit root in the residual is rejected. */
export function engleGranger(a: readonly number[], b: readonly number[], opts: EngleGrangerOptions): EngleGrangerResult {
  const level = opts.level ?? 0.05;
  const n = Math.min(a.length, b.length);
  const refuse = (reason: string, fit?: OlsFit, stat = Number.NaN): EngleGrangerResult => ({
    accepted: false,
    reason,
    stat,
    critical: n > 0 ? engleGrangerCritical(n, level) : Number.NaN,
    n,
    beta: fit?.slope ?? 0,
    intercept: fit?.intercept ?? 0,
  });
  if (a.length !== b.length) return refuse(`tapes differ in length (${a.length} and ${b.length}): align them by timestamp first`);
  if (n < Math.max(opts.minTicks, 10)) return refuse(`tapes too short: ${n} ticks, need ${Math.max(opts.minTicks, 10)}`);
  const A = a.slice(0, n);
  const B = b.slice(0, n);
  if (A.some((x) => !Number.isFinite(x)) || B.some((x) => !Number.isFinite(x))) return refuse("a tape contains a non-finite value");
  const fit = ols(A, B);
  const stat = dickeyFullerStat(fit.residuals, opts.lags ?? 0);
  if (!Number.isFinite(stat)) return refuse("the unit-root regression could not be estimated", fit);
  const critical = engleGrangerCritical(n, level);
  if (stat < critical) return { accepted: true, reason: "", stat, critical, n, beta: fit.slope, intercept: fit.intercept };
  return refuse("not cointegrated: a unit root in the residual is not rejected", fit, stat);
}

/** Engle–Granger on two probability tapes: takes the logit of each first. */
export function engleGrangerOnProbabilities(pA: readonly number[], pB: readonly number[], opts: EngleGrangerOptions): EngleGrangerResult {
  // logit() maps a non-finite probability to 0.5, so a bad tick would pass as a real one: validate first.
  const bad = (t: readonly number[]): boolean => t.some((p) => !Number.isFinite(p) || p < 0 || p > 1);
  if (bad(pA) || bad(pB)) {
    const n = Math.min(pA.length, pB.length);
    return { accepted: false, reason: "a probability tape contains a non-finite value or a value outside [0, 1]", stat: Number.NaN, critical: Number.NaN, n, beta: 0, intercept: 0 };
  }
  return engleGranger(pA.map(logit), pB.map(logit), opts);
}

export interface PairingInput {
  tapeA: readonly number[];
  tapeB: readonly number[];
  /** Whether the two evidence channels are genuinely independent (spread-market's validator decides this). */
  evidenceIndependent: boolean;
  /** Whether the per-subject exposure gate is wired and live. Without it two legs are a donation. */
  exposureGateLive: boolean;
  minTicks: number;
  level?: EgLevel;
}

/** The hard pairing gate before a pair exists: every reason it fails is listed. */
export function pairingGate(p: PairingInput): { ok: boolean; reasons: string[]; test: EngleGrangerResult } {
  const test = engleGrangerOnProbabilities(p.tapeA, p.tapeB, { minTicks: p.minTicks, level: p.level });
  const reasons: string[] = [];
  if (!p.exposureGateLive) reasons.push("the per-subject exposure gate is not live");
  if (!p.evidenceIndependent) reasons.push("the two evidence channels are not independent");
  if (!test.accepted) reasons.push(test.reason);
  return { ok: reasons.length === 0, reasons, test };
}
