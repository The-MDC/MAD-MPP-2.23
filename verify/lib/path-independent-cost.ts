/**
 * Path-independent LMSR cost (maths file §14, M1). A PROPOSAL, library only: nothing imports it, and the live book
 * (lib/lmsr-book.ts) is unchanged. Adopting it changes prices, which needs the founder's sign-off.
 *
 * THE PROBLEM. The book charges C(q₁) − C(q₀) per trade with C(q) = α·b·ln Σ e^(qᵢ/b), but reads α from CUMULATIVE
 * VOLUME at the moment of each trade (α(V) = 1 + 0.05·log₁₀(1+V)). Volume only rises, so the order in which trades
 * arrive changes which α each one sees: two routes to the same net position cost different amounts.
 *
 * THE PROPOSAL. Make α a function of STATE, the open interest N(q) = Σ max(qᵢ, 0), and charge the difference of one
 * potential:
 *
 *   Φ(q)      = α(N(q)) · b · ln Σ e^(qᵢ/b)
 *   cost(q₀ → q₁) = Φ(q₁) − Φ(q₀)
 *
 * INVARIANT: for any sequence of trades from q₀ to q₁, in any order, the total cost is Φ(q₁) − Φ(q₀). It telescopes, so
 * it is exact up to floating point, by construction, not by calibration.
 *
 * THE PRICE OF THE FIX. The marginal cost is ∂Φ/∂qᵢ = α·softmaxᵢ + α′(N)·b·ln Σ e^(qⱼ/b), for qᵢ ≥ 0. The second term
 * is the cost of making α a state variable. At q = (3000, 500), b = 1200 it is 1.9% of the first term (measured in
 * lib/path-independent-cost.test.ts); it vanishes as N grows. It has to be measured on real books before this ships.
 *
 * Pure and dependency-light. Shares are non-negative here (a sell lowers q).
 */
import { calculateVolumeScalingAlpha } from "./gambit-game-math";

/** ln Σ e^(qᵢ/b), computed with the maximum subtracted so it cannot overflow. */
export function logSumExp(q: readonly number[], b: number): number {
  if (q.length === 0 || !(b > 0)) return 0;
  let m = -Infinity;
  for (const x of q) if (x > m) m = x;
  let s = 0;
  for (const x of q) s += Math.exp((x - m) / b);
  return m / b + Math.log(s);
}

/** Open interest: shares outstanding, Σ max(qᵢ, 0). The state variable α reads in the proposal. */
export function openInterest(q: readonly number[]): number {
  let n = 0;
  for (const x of q) if (x > 0 && Number.isFinite(x)) n += x;
  return n;
}

/** α as a function of state: α(V) evaluated at the open interest. */
export function alphaOfState(q: readonly number[]): number {
  return calculateVolumeScalingAlpha(openInterest(q));
}

/** The potential Φ(q) = α(N(q)) · b · ln Σ e^(qᵢ/b). */
export function potential(q: readonly number[], b: number): number {
  if (q.length === 0 || !(b > 0)) return 0;
  return alphaOfState(q) * b * logSumExp(q, b);
}

/** What moving the book from `before` to `after` costs: the difference of one potential. */
export function tradeCost(before: readonly number[], after: readonly number[], b: number): number {
  return potential(after, b) - potential(before, b);
}

/** Total cost along a path of states. Equals tradeCost(start, last) for every path: it telescopes. */
export function pathCost(start: readonly number[], states: readonly (readonly number[])[], b: number): number {
  let prev = start;
  let total = 0;
  for (const next of states) {
    total += tradeCost(prev, next, b);
    prev = next;
  }
  return total;
}

/**
 * The rule the live book uses today, for comparison and as the control in tests: α is held at the CUMULATIVE VOLUME
 * before each trade, and each trade's own cost is then added to the volume. Path dependent.
 */
export function legacyPathCost(
  start: readonly number[],
  states: readonly (readonly number[])[],
  b: number,
  startVolume: number,
): number {
  let prev = start;
  let volume = startVolume;
  let total = 0;
  for (const next of states) {
    const a = calculateVolumeScalingAlpha(volume);
    const c = a * b * (logSumExp(next, b) - logSumExp(prev, b));
    total += c;
    volume += Math.max(c, 0);
    prev = next;
  }
  return total;
}

/**
 * Marginal cost of the next share of outcome i under the proposal, analytically:
 * ∂Φ/∂qᵢ = α·softmaxᵢ + α′(N)·b·ln Σ e^(qⱼ/b), with α′(N) = 0.05 / (ln 10 · (1+N)) while qᵢ ≥ 0.
 * Returned as its two parts so the size of the α′ term can be read directly.
 */
export function marginalCost(q: readonly number[], b: number, i: number): { softmaxPart: number; alphaPart: number; total: number } {
  if (q.length === 0 || !(b > 0) || i < 0 || i >= q.length) return { softmaxPart: 0, alphaPart: 0, total: 0 };
  const lse = logSumExp(q, b);
  const qi = q[i] ?? 0;
  const softmax = Math.exp(qi / b - lse);
  const n = openInterest(q);
  const alpha = calculateVolumeScalingAlpha(n);
  const dAlpha = qi >= 0 ? 0.05 / (Math.LN10 * (1 + n)) : 0;
  const softmaxPart = alpha * softmax;
  const alphaPart = dAlpha * b * lse;
  return { softmaxPart, alphaPart, total: softmaxPart + alphaPart };
}
