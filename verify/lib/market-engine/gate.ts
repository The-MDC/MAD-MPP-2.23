/**
 * S9–S11 and S14 at fill time: the gate every fill passes before any state is written.
 *
 * `fill()` is pure. It takes a book and returns a new one, or throws `EngineRejection`. It never mutates its input, so a
 * rejected fill leaves q, the ledger and the reserve untouched by construction: the caller writes nothing unless
 * `fill()` returned. Every check runs on the state AFTER the fill and BEFORE the write. Nothing is clamped, floored or
 * continued past: a violated bound throws (RULES: fail closed).
 *
 * Order: validate → empty-book sell (S11) → negative q (open) → skew (S10) → loss bound (S11) → impact bound (S14) →
 * reserve (S9) → charge.
 *
 * ─── S9, DECIDED 2026-12-15 (Nick) ──────────────────────────────────────────────────────────────────────────────────
 * The spec printed S9 as a price floor, "reject if p_i(q + Δq) < c/α", plus a hard cap q_i ≤ q*. As written that
 * refused every fill on a fresh book (p = 1/n < p* = 0.98155), and the cap at q* is the same thing as a ceiling
 * p_i ≤ p*, which would allow only the trades the maker subsidises. Nick's answer: p* is not a price bound at all. It
 * is the break-even point of the reserve. So neither the floor nor the cap is applied here. Instead every buy computes
 * the reserve it adds, max(0, c·Δq − α·ΔC) (reserve.ts), and the fill is refused if the reserve would no longer cover
 * the required total. A fill that lands below p* sets `belowBreakEven` for the caller to emit as an event; it is never
 * refused for that.
 *
 * ─── SPEC AMBIGUITY, S11 sell proceeds ──────────────────────────────────────────────────────────────────────────────
 * "Ssell(q) = −S(−q) // exact, rake included" does not say whether a seller gets the cost difference ΔC, α·ΔC (rake
 * refunded) or ΔC less a further rake. This engine pays ΔC = C(q) − C(q − s·e_i): the reading most conservative for
 * solvency (the maker keeps the rake taken on the buy). Cash then stays ≥ α·(C(q) − C(0)), which is what L_max assumes.
 * Changing it is one line in `chargeFor` and needs your word.
 */
import { ALLOW_NEGATIVE_Q, ETA, EPSILON, K, Q_BAR, requireOpen } from "./constants";
import { STAKE_ONLY, alphaOf, cOf, impactBound, Lmax, type RakePlacement } from "./bounds";
import { assertWellFormed, C, logSumExp, premium, prices, type Book } from "./lmsr";
import { ReserveShortfallError, assertReserveCovers, belowBreakEven, fillShortfall } from "./reserve";

export type RejectionCode =
  | "MALFORMED"
  | "EMPTY_BOOK_SELL"
  | "NEGATIVE_Q"
  | "SKEW_DEPTH"
  | "LOSS_BOUND"
  | "IMPACT_BOUND"
  | "RESERVE_SHORTFALL"
  | "DEPTH_ABOVE_SUP";

/** A refused fill. Nothing was written. */
export class EngineRejection extends Error {
  readonly code: RejectionCode;
  constructor(code: RejectionCode, message: string) {
    super(`${code}: ${message}`);
    this.name = "EngineRejection";
    this.code = code;
  }
}

/**
 * Per-call engine settings. Any OPEN value left undefined here falls back to the module constant, which is itself
 * undefined until chosen, so the fill throws OpenConstantError rather than running on a guess.
 */
export interface EngineConfig {
  /** Rake placement. Default: rake on stake (canonical). */
  readonly rake?: RakePlacement;
  /** k in b = k/σ and the S14 bound. OPEN. */
  readonly k?: number;
  /** η in the S10 skew. OPEN. */
  readonly eta?: number;
  /** q̄ in the S10 skew. OPEN (undefined in the spec). */
  readonly qBar?: number;
  /** Whether q_i < 0 is permitted. OPEN. */
  readonly allowNegativeQ?: boolean;
  /**
   * Fix 1: b_sup, the widest depth this market may ever trade at (k/σ_min when σ feeds depth). When set, a book with
   * b above it is refused and the S11 loss check is held to L_max(b_sup) for the market's whole life. When unset the
   * engine assumes b is fixed for the market's life, which is the only case where the S11 check is exact (RT-2).
   */
  readonly bSup?: number;
}

/**
 * The reserve the caller holds against this market's open positions, read under the same lock as the book. Required:
 * a fill cannot be checked against S9 without it, so there is no default.
 */
export interface ReserveState {
  /** Funds in the separate reserve contract available to this book. */
  readonly balance: number;
  /** Σ shortfall over the positions already open (reserve.ts#requiredReserve). */
  readonly required: number;
}

export interface FillResult {
  /** The book after the fill. The input book is untouched. */
  readonly book: Book;
  /** Cash to the maker: positive on a buy (α·ΔC, premium plus rake), negative on a sell (−ΔC paid out). */
  readonly cashToMaker: number;
  /** The displayed price of the filled outcome after the fill: p_i(q', b, n), unskewed (S23). */
  readonly priceAfter: number;
  /** The same outcome's price on the S10-skewed book after the fill. */
  readonly skewedPriceAfter: number;
  /** Reserve this fill adds: max(0, c·Δq − α·ΔC) on a buy, 0 on a sell (the caller releases the closed position). */
  readonly reserveAdded: number;
  /** Required reserve after the fill (before any release the caller does for a sell). */
  readonly reserveRequiredAfter: number;
  /** p_i after the fill is below p*. An event for the caller to emit, never a refusal (S9). */
  readonly belowBreakEven: boolean;
}

function rakeOf(cfg: EngineConfig): RakePlacement {
  return cfg.rake ?? STAKE_ONLY;
}

/** Relative-tolerance comparison: x ≤ bound + ε·max(1, |bound|). */
export function withinBound(x: number, bound: number): boolean {
  return x <= bound + EPSILON * Math.max(1, Math.abs(bound));
}

/** S10: b_i = b·(1 − η·q_i/q̄) for every outcome. Throws EngineRejection if any b_i is not finite and positive. */
export function skewedDepths(q: readonly number[], b: number, cfg: EngineConfig = {}): number[] {
  const eta = requireOpen("ETA", cfg.eta ?? ETA, "η open: TODO constant (S10)");
  const qBar = requireOpen("Q_BAR", cfg.qBar ?? Q_BAR, "q̄ in b_i = b·(1 − η·q_i/q̄) is not defined by the spec (S10)");
  if (!(qBar > 0) || !Number.isFinite(qBar)) throw new RangeError("q̄ must be finite and > 0");
  const bi = q.map((qi) => b * (1 - (eta * qi) / qBar));
  if (bi.some((x) => !Number.isFinite(x) || x <= 0)) {
    throw new EngineRejection("SKEW_DEPTH", "the skewed depth b_i would be zero or negative");
  }
  return bi;
}

/** Prices on a skewed book: p_i = e^(q_i/b_i) / Σ_j e^(q_j/b_j), max-subtraction form. */
export function skewedPrices(q: readonly number[], bi: readonly number[]): number[] {
  const x = q.map((qi, j) => qi / bi[j]);
  const lse = logSumExp(x);
  return x.map((xi) => Math.exp(xi - lse));
}

/**
 * S11: assert c·q_j − α·premium(q') ≤ L_max(b, n) + ε for every outcome j of the post-fill book. On stake, with one
 * outcome moved, this is exactly the spec's  q_i − (1+r)·S(q_i) ≤ L_max(b, n, r) + ε.
 */
export function checkLossBound(book: Book, rp: RakePlacement, bSup?: number): void {
  const prem = premium(book);
  const bound = Lmax(bSup ?? book.b, book.q.length, rp);
  const a = alphaOf(rp);
  const c = cOf(rp);
  for (let j = 0; j < book.q.length; j++) {
    const loss = c * book.q[j] - a * prem;
    if (!withinBound(loss, bound)) {
      throw new EngineRejection("LOSS_BOUND", `loss if outcome ${j} wins (${loss}) exceeds L_max (${bound})`);
    }
  }
}

/**
 * S14: the steepest |∂p_i/∂q_i| = p(1−p)/b_i reached along the fill must stay ≤ σ_max/(4k) = 0.17/k.
 * p moves monotonically over a single-outcome fill, so p(1−p) peaks at ¼ if the path crosses ½, otherwise at the end
 * nearer ½. b_i is linear in q_i, so its minimum over the path is at one end.
 */
export function checkImpact(p0: number, p1: number, b0: number, b1: number, cfg: EngineConfig): number {
  const k = requireOpen("K", cfg.k ?? K, "k is open and it sets the scale of every other number here (S14)");
  const lo = Math.min(p0, p1);
  const hi = Math.max(p0, p1);
  const pq = lo <= 0.5 && hi >= 0.5 ? 0.25 : Math.max(lo * (1 - lo), hi * (1 - hi));
  const slope = pq / Math.min(b0, b1);
  const bound = impactBound(k);
  if (!withinBound(slope, bound)) {
    throw new EngineRejection("IMPACT_BOUND", `|∂p/∂q| reaches ${slope}, above 0.17/k = ${bound}`);
  }
  return slope;
}

/** Cash to the maker for a move q → q'. Buy: α·ΔC. Sell: −ΔC (see the S11 note above). */
export function chargeFor(before: Book, after: Book, dq: number, rp: RakePlacement): number {
  const dC = C(after) - C(before);
  return dq > 0 ? alphaOf(rp) * dC : dC;
}

/**
 * Apply one fill of Δq shares to outcome i (Δq > 0 buys, Δq < 0 sells). Returns the new book or throws.
 * The input book is never modified.
 */
export function fill(book: Book, i: number, dq: number, cfg: EngineConfig, reserve: ReserveState): FillResult {
  try {
    assertWellFormed(book);
  } catch (e) {
    throw new EngineRejection("MALFORMED", (e as Error).message);
  }
  const n = book.q.length;
  if (!Number.isInteger(i) || i < 0 || i >= n) throw new EngineRejection("MALFORMED", `outcome index ${i} out of range`);
  if (!Number.isFinite(dq) || dq === 0) throw new EngineRejection("MALFORMED", "Δq must be finite and non-zero");
  const rp = rakeOf(cfg);
  for (const [name, v] of [["reserve balance", reserve?.balance], ["required reserve", reserve?.required]] as const) {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) {
      throw new EngineRejection("MALFORMED", `${name} must be finite and ≥ 0 (S9 cannot be checked without it)`);
    }
  }

  // S11: a sell on an empty book is refused outright.
  if (dq < 0 && book.q.every((x) => x === 0)) {
    throw new EngineRejection("EMPTY_BOOK_SELL", "sells on an empty book are refused outright (S11)");
  }

  const qAfter = book.q.slice();
  qAfter[i] = qAfter[i] + dq;

  // OPEN: whether q_i < 0 is permitted.
  if (qAfter[i] < 0) {
    const allow = requireOpen(
      "ALLOW_NEGATIVE_Q",
      cfg.allowNegativeQ ?? ALLOW_NEGATIVE_Q,
      "whether q_i < 0 is permitted, with what normalisation",
    );
    if (!allow) throw new EngineRejection("NEGATIVE_Q", "q_i would go below zero and negative inventory is not permitted");
  }

  const after: Book = { q: qAfter, b: book.b };

  // S10: skewed depths, used by the impact bound.
  const biBefore = skewedDepths(book.q, book.b, cfg);
  const biAfter = skewedDepths(qAfter, book.b, cfg);

  const pAfter = prices(after)[i];
  const pSkewBefore = skewedPrices(book.q, biBefore)[i];
  const pSkewAfter = skewedPrices(qAfter, biAfter)[i];

  // Fix 1: the market may never trade wider than the b_sup its reserve was sized on.
  if (cfg.bSup !== undefined) {
    if (!(cfg.bSup > 0) || !Number.isFinite(cfg.bSup)) throw new EngineRejection("MALFORMED", "b_sup must be finite and > 0");
    if (!withinBound(book.b, cfg.bSup)) {
      throw new EngineRejection("DEPTH_ABOVE_SUP", `b = ${book.b} is wider than the b_sup = ${cfg.bSup} the reserve was sized on`);
    }
  }

  // S11 assertion, against L_max(b_sup) when the depth can move.
  checkLossBound(after, rp, cfg.bSup);

  // S14 impact bound, on the skewed depths.
  checkImpact(pSkewBefore, pSkewAfter, biBefore[i], biAfter[i], cfg);

  // S9: the reserve must cover every open position's shortfall, this fill included.
  const added = fillShortfall(book, after, dq, rp);
  const requiredAfter = reserve.required + added;
  try {
    // A fill that adds nothing (any sell, or a buy averaging at or above p*) cannot make a shortfall worse, so it is
    // never refused here: holders can always exit a market whose reserve is short (review finding, 2026-12-16).
    if (added > 0) assertReserveCovers(reserve.balance, requiredAfter);
  } catch (e) {
    if (e instanceof ReserveShortfallError) throw new EngineRejection("RESERVE_SHORTFALL", e.message);
    throw new EngineRejection("MALFORMED", (e as Error).message);
  }

  return {
    book: after,
    cashToMaker: chargeFor(book, after, dq, rp),
    priceAfter: pAfter,
    skewedPriceAfter: pSkewAfter,
    reserveAdded: added,
    reserveRequiredAfter: requiredAfter,
    belowBreakEven: belowBreakEven(pAfter, rp),
  };
}

/**
 * The pure state transition with no gate: q' = q + Δq·e_i. Used to state S27's path-reordering invariant (terminal q
 * and terminal price depend only on the multiset of fills) independently of which fills a gate would admit.
 */
export function applyUngated(book: Book, fills: ReadonlyArray<{ i: number; dq: number }>): Book {
  assertWellFormed(book);
  const q = book.q.slice();
  for (let f = 0; f < fills.length; f++) q[fills[f].i] += fills[f].dq;
  return { q, b: book.b };
}
