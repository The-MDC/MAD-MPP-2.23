/**
 * The convex potential behind each market maker: the Bregman family and the regret equivalence (maths file, upgrade
 * items 2.1 to 2.3). Library only; the live book is lib/lmsr-book.ts and this file does not price anything for it.
 *
 * A cost-function maker is one convex potential C over the share vector q. The price is ∇C and a trade costs
 * C(q′) − C(q). Its conjugate R, a regulariser on the probability simplex Δ, is what a follow-the-regularised-leader
 * learner would use with q as its cumulative gains. The maker and the learner are the same object:
 *
 *   price             p(q) = ∇C(q) = argmax over p ∈ Δ of  p·q − R(p)
 *   a trade's cost    C(q′) − C(q) = p(q)·(q′ − q) + D(q′, q),   D ≥ 0 is the Bregman divergence: the slippage
 *   maker's loss      max_i q_i − (C(q) − C(0))  ≤  max over vertices of R − min over Δ of R
 *   regret identity   maker's loss = learner's regret − Σ_t D(q_t, q_{t−1})
 *
 *   log (LMSR)   C = b ln Σ e^(q_i/b)             R = b Σ p ln p   p = softmax(q/b)          loss ≤ b ln n
 *   Brier        C = max over Δ of p·q − b‖p‖²    R = b‖p‖²        p = projection of q/2b    loss ≤ b (1 − 1/n)
 *
 * The subsidy is bounded exactly when R is bounded on Δ and the maker collects at least C(q) − C(0). Scaling the
 * collected cost by α < 1 breaks the second condition and the loss grows without limit with q (lib/bregman.test.ts).
 */
import { logSumExp } from "./path-independent-cost";

export interface Maker {
  name: "log" | "brier";
  cost(q: readonly number[], b: number): number;
  prices(q: readonly number[], b: number): number[];
  regulariser(p: readonly number[], b: number): number;
  /** The most the maker can lose on an n-outcome book that opened at q = 0. */
  worstCaseLoss(n: number, b: number): number;
}

const dot = (x: readonly number[], y: readonly number[]): number => x.reduce((s, v, i) => s + v * (y[i] ?? 0), 0);

export const logMaker: Maker = {
  name: "log",
  cost: (q, b) => b * logSumExp(q, b),
  prices: (q, b) => {
    const lse = logSumExp(q, b);
    return q.map((x) => Math.exp(x / b - lse));
  },
  regulariser: (p, b) => b * p.reduce((s, x) => s + (x > 0 ? x * Math.log(x) : 0), 0),
  worstCaseLoss: (n, b) => b * Math.log(n),
};

/** Euclidean projection of v onto the probability simplex. */
export function projectToSimplex(v: readonly number[]): number[] {
  const sorted = [...v].sort((x, y) => y - x);
  let running = 0;
  let theta = 0;
  for (let k = 0; k < sorted.length; k++) {
    running += sorted[k]!;
    const t = (running - 1) / (k + 1);
    if (sorted[k]! - t > 0) theta = t;
  }
  return v.map((x) => Math.max(x - theta, 0));
}

const brierPrices = (q: readonly number[], b: number): number[] => projectToSimplex(q.map((x) => x / (2 * b)));

export const brierMaker: Maker = {
  name: "brier",
  cost: (q, b) => {
    const p = brierPrices(q, b);
    return dot(p, q) - b * dot(p, p);
  },
  prices: brierPrices,
  regulariser: (p, b) => b * dot(p, p),
  worstCaseLoss: (n, b) => b * (1 - 1 / n),
};

/** D(to, from): what a move from `from` to `to` costs above buying every share at the starting price. */
export function divergence(maker: Maker, to: readonly number[], from: readonly number[], b: number): number {
  const move = to.map((x, i) => x - (from[i] ?? 0));
  return maker.cost(to, b) - maker.cost(from, b) - dot(maker.prices(from, b), move);
}

/** What the maker loses at state q if the best-held outcome wins and each winning share pays 1. */
export function makerLoss(maker: Maker, q: readonly number[], b: number): number {
  const zero = q.map(() => 0);
  return Math.max(...q) - (maker.cost(q, b) - maker.cost(zero, b));
}

/**
 * Walk a path of book states from q = 0 and split the maker's final loss into the learner's regret (best single outcome
 * minus what the learner earned playing the price before each move) and the divergences the traders paid.
 */
export function regretSplit(maker: Maker, path: readonly (readonly number[])[], b: number) {
  const n = path[0]?.length ?? 0;
  let prev: readonly number[] = Array.from({ length: n }, () => 0);
  let earned = 0;
  let divergences = 0;
  for (const next of path) {
    earned += dot(maker.prices(prev, b), next.map((x, i) => x - (prev[i] ?? 0)));
    divergences += divergence(maker, next, prev, b);
    prev = next;
  }
  return { regret: Math.max(...prev) - earned, divergences, loss: makerLoss(maker, prev, b) };
}
