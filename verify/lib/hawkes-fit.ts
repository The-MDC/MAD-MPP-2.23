/**
 * Fitted Hawkes estimator with an interval (maths file §19; the upgrade's item 2.5). Library only.
 *
 * Intensity λ(t) = μ + Σ n·β·e^(−β(t − tᵢ)): μ is the background rate, β the speed the excitement fades, and n the
 * branching ratio, the share of events set off by earlier ones. Fitted by maximum likelihood; the 95% interval for n
 * comes from the observed information on the logit scale, so it stays inside (0, 1).
 *
 * It assumes the kernel really is exponential and μ is constant over the window. A burst driven by outside news raises
 * μ(t), and this fit will read that as self-excitation. Validated on synthetic streams only (lib/hawkes-fit.test.ts):
 * nothing here is a result about real flow. Thresholds are calibration and stay server-side, so none are set here.
 *
 * For a first look without fitting, see hawkesBranchingFromCounts in lib/market-diagnostics.ts.
 */

export interface HawkesParams {
  mu: number;
  n: number;
  beta: number;
}

export interface HawkesFit extends HawkesParams {
  logLikelihood: number;
  events: number;
  /** 95% interval for n. Null when the likelihood is too flat to give one: report the fit as unreliable. */
  interval: { low: number; high: number } | null;
}

/** Fewer events than this and the three parameters are not separable. */
export const HAWKES_MIN_EVENTS = 100;

/** Log-likelihood of sorted event times on [0, T], in one pass. */
export function hawkesLogLikelihood(times: readonly number[], T: number, p: HawkesParams): number {
  let excite = 0; // Σ over earlier events of e^(−β (tᵢ − tⱼ))
  let previous = 0;
  let logSum = 0;
  let compensator = p.mu * T;
  for (let i = 0; i < times.length; i++) {
    const t = times[i]!;
    excite = i === 0 ? 0 : Math.exp(-p.beta * (t - previous)) * (1 + excite);
    logSum += Math.log(p.mu + p.n * p.beta * excite);
    compensator += p.n * (1 - Math.exp(-p.beta * (T - t)));
    previous = t;
  }
  return logSum - compensator;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const unpack = (x: readonly number[]): HawkesParams => ({ mu: Math.exp(x[0]!), n: sigmoid(x[1]!), beta: Math.exp(x[2]!) });

/** Nelder-Mead minimiser, enough for three parameters. */
function minimise(f: (x: number[]) => number, start: number[], iterations = 600): number[] {
  const dim = start.length;
  let simplex = [start, ...start.map((_, i) => start.map((v, j) => (i === j ? v + 0.7 : v)))].map((x) => ({ x, y: f(x) }));
  for (let k = 0; k < iterations; k++) {
    simplex.sort((a, b) => a.y - b.y);
    const best = simplex[0]!;
    const worst = simplex[dim]!;
    if (Math.abs(worst.y - best.y) < 1e-10) break;
    const centre = start.map((_, j) => simplex.slice(0, dim).reduce((s, v) => s + v.x[j]!, 0) / dim);
    const along = (t: number) => centre.map((c, j) => c + t * (worst.x[j]! - c));
    const reflected = { x: along(-1), y: f(along(-1)) };
    if (reflected.y < best.y) {
      const expanded = { x: along(-2), y: f(along(-2)) };
      simplex[dim] = expanded.y < reflected.y ? expanded : reflected;
    } else if (reflected.y < simplex[dim - 1]!.y) {
      simplex[dim] = reflected;
    } else {
      const contracted = { x: along(0.5), y: f(along(0.5)) };
      if (contracted.y < worst.y) simplex[dim] = contracted;
      else {
        simplex = simplex.map((v, i) => {
          if (i === 0) return v;
          const x = v.x.map((value, j) => best.x[j]! + 0.5 * (value - best.x[j]!));
          return { x, y: f(x) };
        });
      }
    }
  }
  simplex.sort((a, b) => a.y - b.y);
  return simplex[0]!.x;
}

/** The variance of parameter `index`: that diagonal entry of the inverse Hessian, or null if not positive definite. */
function variance(f: (x: number[]) => number, at: number[], index: number): number | null {
  const h = 1e-3;
  const bump = (i: number, si: number, j: number, sj: number) => {
    const x = at.slice();
    x[i]! += si * h;
    x[j]! += sj * h;
    return f(x);
  };
  const H = at.map((_, i) => at.map((_, j) => (bump(i, 1, j, 1) - bump(i, 1, j, -1) - bump(i, -1, j, 1) + bump(i, -1, j, -1)) / (4 * h * h)));
  const [[a, b, c], [, d, e], [, , g]] = H as [[number, number, number], [number, number, number], [number, number, number]];
  const det = a * (d * g - e * e) - b * (b * g - e * c) + c * (b * e - d * c);
  if (!(a > 0 && a * d - b * b > 0 && det > 0)) return null;
  const diagonal = [d * g - e * e, a * g - c * c, a * d - b * b];
  return diagonal[index]! / det;
}

/** Fit sorted event times on [0, T]. Null when there are too few events or the input is not a sorted window. */
export function fitHawkes(times: readonly number[], T: number): HawkesFit | null {
  if (times.length < HAWKES_MIN_EVENTS || !(T > 0)) return null;
  for (let i = 0; i < times.length; i++) {
    if (!(times[i]! >= 0 && times[i]! <= T) || (i > 0 && times[i]! < times[i - 1]!)) return null;
  }
  const rate = times.length / T;
  const negative = (x: number[]) => {
    const value = -hawkesLogLikelihood(times, T, unpack(x));
    return Number.isFinite(value) ? value : Number.MAX_VALUE;
  };
  // Two restarts from the best point: Nelder-Mead can collapse early on a narrow ridge.
  let x = [Math.log(rate / 2), 0, Math.log(rate)];
  for (let i = 0; i < 3; i++) x = minimise(negative, x);

  const spread = variance(negative, x, 1);
  const interval = spread === null ? null : { low: sigmoid(x[1]! - 1.96 * Math.sqrt(spread)), high: sigmoid(x[1]! + 1.96 * Math.sqrt(spread)) };
  return { ...unpack(x), logLikelihood: -negative(x), events: times.length, interval };
}
