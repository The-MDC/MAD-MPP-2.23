/**
 * Bounded inventory for a book that never resolves (maths file §19, M6). DESIGN as code, library only: no route, cron or
 * database touches it, and a funding rate must not go live before the simulations that exercise it (hard hold 1).
 *
 * A resolving market has a proven worst case for the maker. With C(q) = α·b·ln Σ e^(qᵢ/b), α ≥ 1 held fixed over the leg,
 * revenue collected is R = C(q) − C(0) = α·b·(ln Σ e^(qᵢ/b) − ln n) and the maker owes qᵢ on the winning outcome i, so
 *
 *   exposure(q) = max qᵢ − R  ≤  α·b·ln n            (because α·ln Σ e^(qᵢ/b) ≥ α·max qᵢ/b ≥ max qᵢ/b when max qᵢ ≥ 0)
 *
 * A perpetual has no resolution, so inventory can be walked to any price and left. The design bounds it per LEG:
 *   1. a hard cap on exposure per book: a trade that would push exposure past the cap is refused;
 *   2. a roll at each leg close: mark the book to the anchor, crystallise the P&L against the reserve, carry open positions
 *      forward at the marked price and reset inventory to zero;
 *   3. a named loss cover: legs open at once × the per-leg worst case. A book with no cover does not open.
 *
 * Open question recorded in the maths file: "b rising beyond a knee" would FLATTEN price impact and RAISE the worst case
 * b·ln n; to make impact steepen, the effective depth has to fall past the knee. The cap here does not use b at all: it
 * refuses trades. Which behaviour is wanted is a decision, not made here.
 */
import { calculateVolumeScalingAlpha } from "./gambit-game-math";
import { logSumExp } from "./path-independent-cost";

/** The maker's worst-case loss on one resolving leg: α(V)·b·ln n. */
export function worstCaseLoss(b: number, n: number, volume: number): number {
  if (!(b > 0) || !(n >= 2)) return 0;
  return calculateVolumeScalingAlpha(volume) * b * Math.log(n);
}

/** The cover a book needs: legs open at once × the per-leg worst case. */
export function lossCover(p: { b: number; n: number; volume: number; legsOpen: number }): number {
  return Math.max(0, Math.floor(p.legsOpen)) * worstCaseLoss(p.b, p.n, p.volume);
}

/** Revenue collected for the book state q, at a fixed α for the leg: α·b·(ln Σ e^(qᵢ/b) − ln n). */
export function revenueCollected(q: readonly number[], b: number, alpha: number): number {
  if (q.length === 0 || !(b > 0)) return 0;
  return alpha * b * (logSumExp(q, b) - Math.log(q.length));
}

/** The maker's exposure if the worst outcome wins: max qᵢ − revenue collected. Bounded by α·b·ln n. */
export function makerExposure(q: readonly number[], b: number, alpha: number): number {
  if (q.length === 0) return 0;
  let m = -Infinity;
  for (const x of q) if (x > m) m = x;
  return m - revenueCollected(q, b, alpha);
}

export type TradeVerdict = { ok: true; q: number[] } | { ok: false; reason: string };

/**
 * Apply a trade (shares to add, one per outcome) unless it would push the maker's exposure past `cap`. The state AFTER the
 * trade is what is checked, and a refused trade changes nothing. Shares may not go negative.
 */
export function acceptTrade(p: { q: readonly number[]; trade: readonly number[]; b: number; alpha: number; cap: number }): TradeVerdict {
  if (p.q.length !== p.trade.length) return { ok: false, reason: "trade and book have different outcome counts" };
  const next = p.q.map((x, i) => x + (p.trade[i] ?? 0));
  if (next.some((x) => !Number.isFinite(x) || x < 0)) return { ok: false, reason: "shares would go negative or non-finite" };
  const after = makerExposure(next, p.b, p.alpha);
  // Over the cap already (it was lowered, or a roll left it there)? A trade that does not raise exposure must still be allowed.
  if (after > p.cap && after > makerExposure(p.q, p.b, p.alpha)) return { ok: false, reason: "exposure cap" };
  return { ok: true, q: next };
}

export interface CarriedPosition {
  outcome: number;
  shares: number;
  /** The anchor price the position is carried at into the next leg. */
  entryPrice: number;
}

export interface RollResult {
  /** The maker's P&L marked to the anchor: revenue collected − Σ anchorᵢ·qᵢ. Crystallised against the reserve. */
  pnl: number;
  /** Cash owed to holders at the mark, Σ anchorᵢ·qᵢ. Already inside `pnl`: pnl = revenue collected − paidAtMark. */
  paidAtMark: number;
  /**
   * Cost-basis records, NOT live inventory: holders were paid their marked value and keep a re-entry credit at
   * `entryPrice`. OPEN DECISION (found in the maths audit): if the positions should instead stay live in the next leg,
   * the next leg must be seeded with q = the carried shares and the reserve must fund the gap
   * Φ(q) − Φ(0) − Σ anchorᵢ·qᵢ. Resetting inventory to zero while ALSO leaving holders a live claim would pay out on
   * shares the book's q no longer accounts for. That variant is not built.
   */
  carried: CarriedPosition[];
  /** Inventory for the next leg: all zeros. */
  nextQ: number[];
}

/** Close a leg: mark to the anchor (probabilities summing to 1), crystallise, carry positions at the marked price, reset. */
export function rollLeg(p: { q: readonly number[]; b: number; alpha: number; anchor: readonly number[] }): RollResult {
  const n = p.q.length;
  if (n === 0 || p.anchor.length !== n) return { pnl: 0, paidAtMark: 0, carried: [], nextQ: [] };
  // A zero is a real probability and is kept. Only a negative or non-finite entry, or an all-zero anchor, is invalid;
  // an invalid anchor falls back to uniform rather than guessing which entries to repair.
  const valid = p.anchor.every((x) => Number.isFinite(x) && x >= 0);
  const s = valid ? p.anchor.reduce((acc, x) => acc + x, 0) : 0;
  const a = p.anchor.map((x) => (s > 0 ? x / s : 1 / n));
  let liability = 0;
  const carried: CarriedPosition[] = [];
  for (let i = 0; i < n; i++) {
    const qi = p.q[i] ?? 0;
    liability += (a[i] ?? 0) * qi;
    if (qi > 0) carried.push({ outcome: i, shares: qi, entryPrice: a[i] ?? 0 });
  }
  return { pnl: revenueCollected(p.q, p.b, p.alpha) - liability, paidAtMark: liability, carried, nextQ: new Array<number>(n).fill(0) };
}

/** A book with no cover does not open. */
export function canOpenBook(p: { reserve: number; required: number }): { ok: boolean; reason?: string } {
  if (!Number.isFinite(p.required) || p.required <= 0) return { ok: false, reason: "no loss cover has been sized for this book" };
  if (!Number.isFinite(p.reserve) || p.reserve < p.required) return { ok: false, reason: "the reserve is below the required cover" };
  return { ok: true };
}
