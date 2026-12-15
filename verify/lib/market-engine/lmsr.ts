/**
 * S1–S3. State, cost function, marginal price.
 *
 * The book is q ∈ ℝⁿ (shares sold into each outcome), a depth b > 0 and a live outcome count n = q.length. q is the
 * only mutable market state. Every function here is a pure function of (q, b, n): no wall clock, no volume, no account.
 *
 *   p_i(q) = e^(q_i/b) / Σ_j e^(q_j/b)                                       (S1)
 *   S(q)   = b · ln( (e^(q/b) + n − 1) / n ),  S(0) = 0                       (S2, one outcome moved from uniform)
 *   ∂S/∂q  = p_i(q),   ∂p_i/∂q_i = p_i(1 − p_i)/b                              (S3)
 *
 * S2 is the single-outcome form of the LMSR cost difference C(q) − C(0) with C(q) = b·ln Σ e^(q_j/b). `premium(q, b)`
 * is the same object for a general vector, and the two agree exactly when only one outcome is non-zero (tested).
 *
 * Every exponential is taken in max-subtraction form. The naive e^(q/b) overflows to Infinity past q/b ≈ 709, so the
 * subtraction is load-bearing, not defensive (S2).
 *
 * SPEC NOTE (S3): the spec says "p_i is monotone decreasing in q_i". That is wrong: ∂p_i/∂q_i = p_i(1 − p_i)/b > 0,
 * so p_i is strictly INCREASING in q_i (buying an outcome raises its price). The formulas are implemented as written;
 * only that sentence is wrong, and it matters for S9 (see gate.ts).
 */

export interface Book {
  /** Shares sold into each outcome. n = q.length. */
  readonly q: readonly number[];
  /** Depth b > 0. */
  readonly b: number;
}

/** True when the book is well formed: n ≥ 2, b finite and > 0, every q_i finite. */
export function isWellFormed(book: Book): boolean {
  return (
    Array.isArray(book.q) &&
    book.q.length >= 2 &&
    Number.isFinite(book.b) &&
    book.b > 0 &&
    book.q.every((x) => Number.isFinite(x))
  );
}

/** Throws unless the book is well formed. Fail closed: a malformed book prices nothing. */
export function assertWellFormed(book: Book): void {
  if (!isWellFormed(book)) throw new RangeError("malformed book: need n ≥ 2, finite b > 0 and finite q");
}

/** ln Σ e^(x_j), max-subtraction form. Exact past x = 709. */
export function logSumExp(xs: readonly number[]): number {
  let m = -Infinity;
  for (let i = 0; i < xs.length; i++) if (xs[i] > m) m = xs[i];
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += Math.exp(xs[i] - m);
  return m + Math.log(s);
}

/** p(q) — the softmax price vector (S1), max-subtraction form. Sums to 1. */
export function prices(book: Book): number[] {
  assertWellFormed(book);
  const x = book.q.map((qi) => qi / book.b);
  let m = -Infinity;
  for (let i = 0; i < x.length; i++) if (x[i] > m) m = x[i];
  const e = x.map((xi) => Math.exp(xi - m));
  let s = 0;
  for (let i = 0; i < e.length; i++) s += e[i];
  return e.map((ei) => ei / s);
}

/** p_i(q) (S1). */
export function price(book: Book, i: number): number {
  const p = prices(book);
  if (!Number.isInteger(i) || i < 0 || i >= p.length) throw new RangeError(`outcome index ${i} out of range`);
  return p[i];
}

/**
 * S(q) = b · ln( (e^(q/b) + n − 1) / n ) — S2, exactly as written, in max-subtraction form:
 *   with x = q/b and m = max(x, 0):  S = b · ( m + ln( e^(x−m) + (n − 1)·e^(−m) ) − ln n ).
 * S(0) = 0 exactly.
 */
export function S(q: number, b: number, n: number): number {
  if (!Number.isFinite(q) || !(b > 0) || !Number.isFinite(b) || !Number.isInteger(n) || n < 2) {
    throw new RangeError("S(q): need finite q, finite b > 0 and integer n ≥ 2");
  }
  if (q === 0) return 0;
  const x = q / b;
  const m = Math.max(x, 0);
  return b * (m + Math.log(Math.exp(x - m) + (n - 1) * Math.exp(-m)) - Math.log(n));
}

/** C(q) = b · ln Σ e^(q_j/b) — the LMSR potential, max-subtraction form. */
export function C(book: Book): number {
  assertWellFormed(book);
  return book.b * logSumExp(book.q.map((qi) => qi / book.b));
}

/**
 * premium(q) = C(q) − C(0) = b·(ln Σ e^(q_j/b) − ln n): what takers have paid into the book at cost, before rake,
 * to move it from uniform to q. For a book with one non-zero outcome this equals S(q_i) (S2).
 */
export function premium(book: Book): number {
  assertWellFormed(book);
  return book.b * (logSumExp(book.q.map((qi) => qi / book.b)) - Math.log(book.q.length));
}

/** ∂p_i/∂q_i = p_i(1 − p_i)/b (S3). */
export function priceSlope(p: number, b: number): number {
  return (p * (1 - p)) / b;
}
