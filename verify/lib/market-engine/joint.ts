/**
 * Fix 2 (Boardy F2, 2026-12-16): one cost function per family of linked markets.
 *
 * Markets whose payoffs are linearly related (two legs and the spread between them, or the legs of a compound) are
 * priced from ONE LMSR over the joint outcome space, never from independent books held together by a consistency rule.
 * Every tradable contract in the family is a payoff vector v over the joint states (v_s = what one unit pays if state s
 * happens). Buying `size` units moves the joint book q → q + size·v and costs C(q + size·v) − C(q), C(q) = b·ln Σ e^(q_s/b).
 *
 * Why this ends the Dutch book. Prices are p_s = softmax(q/b), so the marginal price of any contract is Σ p_s·v_s,
 * which is linear in v: price(leg A − leg B) = price(A) − price(B) at every instant, by construction. Cost depends
 * only on the end state, so a bundle whose payoffs add up to a constant K in every state costs exactly K·size however
 * it is split or ordered: no sequence of trades leaves a riskless profit before the rake, and the rake makes every
 * round trip a loss. With independent books the spread's own price can drift from the leg difference, and the gap is
 * a riskless trade (pinned in market-engine.joint.test.ts).
 *
 * The maker's worst case on the joint book is bounded by the gross b·ln N (N = number of joint states) for any mix of
 * contracts with payoffs in [0, 1]. Size the family's reserve on that, at b_sup (see `lifetimeDepth`).
 *
 * STATUS: library only, like the rest of this folder. Which families exist (PARALLAX-style spreads, compound) and the
 * family's b are product decisions; compound over many legs grows N multiplicatively and may belong to 4.0.
 */
import { logSumExp } from "./lmsr";

export interface JointBook {
  /** Shares outstanding per joint state. N = q.length ≥ 2. */
  readonly q: readonly number[];
  /** Depth b > 0. */
  readonly b: number;
}

/** The joint states of a family of markets with the given outcome counts, as index tuples (row-major). */
export function productStates(outcomeCounts: readonly number[]): number[][] {
  if (outcomeCounts.length === 0 || outcomeCounts.some((n) => !Number.isInteger(n) || n < 2)) {
    throw new RangeError("every linked market needs an integer outcome count ≥ 2");
  }
  let states: number[][] = [[]];
  for (const n of outcomeCounts) {
    const next: number[][] = [];
    for (const s of states) for (let k = 0; k < n; k++) next.push([...s, k]);
    states = next;
  }
  return states;
}

/** A contract's payoff vector over the joint states, from a payoff rule on each state's index tuple. */
export function payoffVector(states: readonly number[][], rule: (state: readonly number[]) => number): number[] {
  return states.map((s) => {
    const v = rule(s);
    if (!Number.isFinite(v)) throw new RangeError("payoff must be finite");
    return v;
  });
}

function assertJoint(book: JointBook, v?: readonly number[]): void {
  if (!(book.q.length >= 2) || !(book.b > 0) || !Number.isFinite(book.b) || book.q.some((x) => !Number.isFinite(x))) {
    throw new RangeError("malformed joint book");
  }
  if (v && v.length !== book.q.length) throw new RangeError("payoff vector must have one entry per joint state");
}

/** C(q) = b·ln Σ e^(q_s/b) on the joint book. */
export function jointCost(book: JointBook): number {
  assertJoint(book);
  return book.b * logSumExp(book.q.map((x) => x / book.b));
}

/** Joint-state probabilities p_s = softmax(q/b). */
export function jointPrices(book: JointBook): number[] {
  assertJoint(book);
  const x = book.q.map((qs) => qs / book.b);
  const lse = logSumExp(x);
  return x.map((xs) => Math.exp(xs - lse));
}

/** Marginal price of a contract: Σ p_s·v_s. Linear in v, so linked prices can never disagree. */
export function contractPrice(book: JointBook, v: readonly number[]): number {
  assertJoint(book, v);
  const p = jointPrices(book);
  let s = 0;
  for (let i = 0; i < p.length; i++) s += p[i] * v[i];
  return s;
}

/** Apply `size` units of contract v (negative size sells). Returns the new book and the cost before rake. */
export function tradeContract(book: JointBook, v: readonly number[], size: number): { book: JointBook; cost: number } {
  assertJoint(book, v);
  if (!Number.isFinite(size) || size === 0) throw new RangeError("size must be finite and non-zero");
  const after: JointBook = { q: book.q.map((qs, i) => qs + size * v[i]), b: book.b };
  return { book: after, cost: jointCost(after) - jointCost(book) };
}

/** Gross worst-case loss of the family's maker for contracts with payoffs in [0, 1]: b·ln N. */
export function familyLossBound(b: number, states: number): number {
  if (!(b > 0) || !Number.isInteger(states) || states < 2) throw new RangeError("need b > 0 and N ≥ 2 states");
  return b * Math.log(states);
}
