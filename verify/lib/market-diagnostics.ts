/**
 * Diagnostics for the spread family and the loss cover (maths file §19 and §20; the upgrade's items 2.4, 2.5, 2.6, 2.8).
 * Library only: computed per cohort, to be exposed as a diagnostic and wired to a gate later. None of it is a result
 * until it has been run on real flow. Thresholds are calibration and stay server-side, so none are set here.
 *
 *   Kyle's λ        price impact per unit of signed order flow: Δp = λ·x + ε. High λ with low volume is probably informed;
 *                   low λ with high volume is noise, a bot swarm or both.
 *   Hawkes n        the branching ratio: the fraction of events triggered by earlier events. Below 1 stationary, near 1
 *                   critical. Estimated here from the Fano factor of window counts (see the caveat on the function).
 *   Hill α̂          the tail index of a loss distribution; the variance is finite only when α̂ > 2.
 *   tail dependence the chance two series are extreme together: invisible to Pearson correlation.
 */
import { mulberry32 } from "./revenue-model";
import { ols } from "./spread-machinery";

export interface KyleResult {
  lambda: number;
  /** Standard error of λ̂. Infinity when it cannot be estimated. */
  se: number;
  n: number;
}

/** Kyle's λ: the slope of price change on signed order flow, with an intercept. */
export function kyleLambda(priceChange: readonly number[], flow: readonly number[]): KyleResult {
  const n = Math.min(priceChange.length, flow.length);
  if (n < 3) return { lambda: 0, se: Infinity, n };
  const fit = ols(priceChange.slice(0, n), flow.slice(0, n));
  let mx = 0;
  for (let i = 0; i < n; i++) mx += flow[i] ?? 0;
  mx /= n;
  let sxx = 0;
  for (let i = 0; i < n; i++) sxx += ((flow[i] ?? 0) - mx) ** 2;
  if (!(sxx > 0)) return { lambda: 0, se: Infinity, n };
  let rss = 0;
  for (const r of fit.residuals) rss += r * r;
  return { lambda: fit.slope, se: Math.sqrt(rss / (n - 2) / sxx), n };
}

/** Sum a series over non-overlapping windows of `w` points (a trailing partial window is dropped). */
export function aggregate(xs: readonly number[], w: number): number[] {
  const k = Math.max(1, Math.floor(w));
  const out: number[] = [];
  for (let i = 0; i + k <= xs.length; i += k) {
    let s = 0;
    for (let j = 0; j < k; j++) s += xs[i + j] ?? 0;
    out.push(s);
  }
  return out;
}

/**
 * How much λ̂ moves with the aggregation window. A diagnostic whose estimate swings by a factor of two when the window
 * changes is noise wearing a label, so report this next to λ̂.
 */
export function lambdaWindowSensitivity(
  priceChange: readonly number[],
  flow: readonly number[],
  windows: readonly number[],
): { lambdas: number[]; ratio: number } {
  const lambdas = windows.map((w) => kyleLambda(aggregate(priceChange, w), aggregate(flow, w)).lambda);
  const finite = lambdas.filter((l) => Number.isFinite(l) && l !== 0);
  if (finite.length === 0) return { lambdas, ratio: Infinity };
  const abs = finite.map(Math.abs);
  return { lambdas, ratio: Math.max(...abs) / Math.min(...abs) };
}

/** Hill estimator of the tail index from the k largest of a positive sample. Needs 1 <= k < n. NaN otherwise. */
export function hillEstimator(sample: readonly number[], k: number): number {
  const xs = sample.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => b - a);
  const kk = Math.floor(k);
  if (kk < 1 || kk >= xs.length) return Number.NaN;
  const ref = xs[kk]!;
  let s = 0;
  for (let i = 0; i < kk; i++) s += Math.log(xs[i]! / ref);
  return s > 0 ? kk / s : Number.NaN;
}

/** The Hill estimate across a range of thresholds, to read its stability. A flat run is credible; a drifting one is not. */
export function hillStability(sample: readonly number[], ks: readonly number[]): { k: number; alpha: number }[] {
  return ks.map((k) => ({ k, alpha: hillEstimator(sample, k) }));
}

/** The variance of a distribution with tail index α exists only when α > 2. */
export function varianceFinite(alpha: number): boolean {
  return Number.isFinite(alpha) && alpha > 2;
}

/** Pearson correlation. 0 when either series is constant. */
export function pearson(x: readonly number[], y: readonly number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 2) return 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += x[i] ?? 0;
    my += y[i] ?? 0;
  }
  mx /= n;
  my /= n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (x[i] ?? 0) - mx;
    const dy = (y[i] ?? 0) - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

/** Empirical tail dependence at quantile u: P(Y beyond its u-quantile | X beyond its u-quantile), upper and lower. */
export function tailDependence(x: readonly number[], y: readonly number[], u = 0.95): { upper: number; lower: number } {
  const n = Math.min(x.length, y.length);
  if (n < 20 || !(u > 0.5 && u < 1)) return { upper: Number.NaN, lower: Number.NaN };
  const rank = (v: readonly number[]): number[] => {
    const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => (v[a] ?? 0) - (v[b] ?? 0));
    const r = new Array<number>(n).fill(0);
    // Tied values share the average rank: ranking them by their order in the series would invent dependence.
    for (let s = 0; s < n; ) {
      let e = s;
      while (e + 1 < n && (v[idx[e + 1]!] ?? 0) === (v[idx[s]!] ?? 0)) e++;
      const mid = (s + e + 2) / 2 / (n + 1); // mean of positions s+1 .. e+1
      for (let k = s; k <= e; k++) r[idx[k]!] = mid;
      s = e + 1;
    }
    return r;
  };
  const rx = rank(x);
  const ry = rank(y);
  let upX = 0;
  let upBoth = 0;
  let loX = 0;
  let loBoth = 0;
  for (let i = 0; i < n; i++) {
    if (rx[i]! > u) {
      upX++;
      if (ry[i]! > u) upBoth++;
    }
    if (rx[i]! < 1 - u) {
      loX++;
      if (ry[i]! < 1 - u) loBoth++;
    }
  }
  return { upper: upX > 0 ? upBoth / upX : Number.NaN, lower: loX > 0 ? loBoth / loX : Number.NaN };
}

/**
 * Branching ratio from the Fano factor of window counts. For a stationary Hawkes process with branching ratio n, the
 * count over a long window has variance/mean → 1/(1 − n)², so n̂ = 1 − 1/√F (clamped to [0, 0.999]).
 * CAVEAT: this is a moment estimate, biased low when windows are short against the kernel's memory and unreliable with
 * fewer than about 100 windows; it carries no confidence interval. The maths file asks for a fitted estimator with an
 * interval, validated on synthetic streams: this is the cheap first diagnostic, not that.
 */
export function hawkesBranchingFromCounts(counts: readonly number[]): number {
  const m = counts.length;
  if (m < 10) return Number.NaN;
  let mean = 0;
  for (const c of counts) mean += c;
  mean /= m;
  if (!(mean > 0)) return 0;
  let v = 0;
  for (const c of counts) v += (c - mean) ** 2;
  v /= m - 1;
  const fano = v / mean;
  if (!(fano > 1)) return 0;
  return Math.min(0.999, 1 - 1 / Math.sqrt(fano));
}

/**
 * Simulate a Hawkes process with an exponential kernel φ(t) = n·β·e^(−βt) (so the branching ratio is exactly n) by
 * Ogata's thinning, and return the event times on [0, T]. For validating the estimator; seeded and deterministic.
 */
export function simulateHawkes(p: { mu: number; n: number; beta: number; T: number; seed: number }): number[] {
  if (!(p.mu > 0) || !(p.beta > 0) || !(p.n >= 0 && p.n < 1) || !(p.T >= 0)) {
    throw new RangeError("simulateHawkes needs mu > 0, beta > 0, 0 <= n < 1 (a branching ratio of 1 or more never settles) and T >= 0");
  }
  const rnd = mulberry32(p.seed);
  const times: number[] = [];
  let t = 0;
  let excite = 0; // Σ n·β·e^(−β(t − tᵢ)) at the current t
  while (t < p.T) {
    const bound = p.mu + excite; // intensity only decays between events, so this bounds it until the next event
    const w = -Math.log(Math.max(rnd(), 1e-12)) / bound;
    const next = t + w;
    if (next > p.T) break;
    excite *= Math.exp(-p.beta * w);
    t = next;
    if (rnd() * bound <= p.mu + excite) {
      times.push(t);
      excite += p.n * p.beta;
    }
  }
  return times;
}

/** Count events in non-overlapping windows of length w over [0, T]. */
export function countWindows(times: readonly number[], T: number, w: number): number[] {
  const k = Math.floor(T / w);
  const out = new Array<number>(k).fill(0);
  for (const t of times) {
    const i = Math.floor(t / w);
    if (i >= 0 && i < k) out[i]! += 1;
  }
  return out;
}
