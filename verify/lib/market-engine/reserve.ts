/**
 * S9, as decided by Nick on 2026-12-15: p* is a RESERVE THRESHOLD, not a price bound.
 *
 * p* = c/α (= 1/(1+r) = 0.98155 on stake) is the price at which the premium collected on one unit exactly funds that
 * unit's payout. Above it the maker keeps a surplus on the unit; below it the maker is short. So S9 does not clamp p_i.
 * It computes what the reserve must hold:
 *
 *   shortfall per unit at price p     = max(0, c − α·p)            (= max(0, 1 − p(1+r)) on stake)
 *   required reserve                  = Σ over open positions of units · shortfall(price paid)
 *   invariant                         reserve ≥ required reserve, checked before any fill is written
 *   below p*                          an event (`belowBreakEven`), never a refusal
 *
 * Example, on stake: p = 0.5 gives 1 − 0.5·1.0188 = 0.4906 per unit, so 100 units at 0.5 need 49.06 of reserve.
 *
 * The per-period subsidy is not a fixed published number. It is derived from the book: whatever it costs to top the
 * reserve back up to the required amount (`subsidyDue`).
 *
 * An LMSR fill does not buy every unit at one price: it walks the curve. The price paid for a position is its average
 * price ΔC/Δq, so a position's shortfall is max(0, c·Δq − α·ΔC). That is exact for the fill and needs no sampling.
 *
 * Every bound here assumes b is fixed for the market's life. If σ feeds depth (an open constant, see SIGMA_MAPPING in
 * constants.ts), b moves, and the reserve has to be sized on the supremum of b over the life, with the re-basing of
 * C(q) on each change of b proved separately.
 *
 * The reserve is meant to sit in its own pre-funded contract, separate from every market vault and every user stake.
 * This module computes the number; it holds no money.
 *
 * ─── SPEC NOTE (read before publishing the cap) ──────────────────────────────────────────────────────────────────────
 * The summed rule above is SAFE (it never asks for less than the true worst case) but it is not the true worst case.
 * Outcomes are mutually exclusive: only one wins, and the premium collected on the losing side funds the winning side.
 * The maker's exact worst-case loss on one market is
 *
 *   worstCaseLoss = max over outcomes j of (c · q_j) − cash collected
 *
 * which for an LMSR book that only buys and sells through `fill()` never exceeds L_max (734.99 at b = 1,200, n = 2) and
 * never exceeds the gross b·ln n (831.78), however much volume trades. The summed rule, by contrast, grows with volume:
 * 100 units on each side of a binary at 0.5 need 98.12 under the sum, while the exact worst case is 100 − 101.88 =
 * −1.88 (a surplus, nothing to reserve). The sum is also path-dependent: a position is priced at its own average, so
 * one large buy that ends above p* can net to zero while the same quantity bought in small pieces adds up to L_max.
 * Both are implemented. `requiredReserve` (the sum) is the one the gate enforces,
 * because it is the rule Nick set; `worstCaseLoss` is MEASURE. Choosing between them, or enforcing the max of the two
 * per market, is a decision. `market-engine.reserve.test.ts` pins both and the gap between them.
 */
import { EPSILON } from "./constants";
import { STAKE_ONLY, alphaOf, cOf, pStar, type RakePlacement } from "./bounds";
import { C, assertWellFormed, type Book } from "./lmsr";

/** One open position for reserve purposes: units held and the average price paid per unit (before rake). */
export interface ReservePosition {
  readonly units: number;
  readonly price: number;
}

/** Thrown when the reserve would not cover the required amount. Nothing was written. */
export class ReserveShortfallError extends Error {
  readonly required: number;
  readonly balance: number;
  constructor(required: number, balance: number) {
    super(`reserve ${balance} is below the required ${required} (S9)`);
    this.name = "ReserveShortfallError";
    this.required = required;
    this.balance = balance;
  }
}

function assertFiniteNonNegative(x: number, what: string): void {
  if (!Number.isFinite(x) || x < 0) throw new RangeError(`${what} must be finite and ≥ 0, got ${x}`);
}

/** Shortfall per unit at price p: max(0, c − α·p). On stake, max(0, 1 − p(1+r)). Zero at and above p*. */
export function shortfallPerUnit(p: number, rp: RakePlacement = STAKE_ONLY): number {
  if (!Number.isFinite(p) || p < 0 || p > 1) throw new RangeError(`price must be in [0, 1], got ${p}`);
  return Math.max(0, cOf(rp) - alphaOf(rp) * p);
}

/** True below the break-even price p*. Emitted as an event on a fill; never a refusal. */
export function belowBreakEven(p: number, rp: RakePlacement = STAKE_ONLY): boolean {
  return p < pStar(rp);
}

/** Required reserve = Σ units · shortfall(price) over the open positions (S9, as decided). */
export function requiredReserve(positions: ReadonlyArray<ReservePosition>, rp: RakePlacement = STAKE_ONLY): number {
  let total = 0;
  for (const pos of positions) {
    assertFiniteNonNegative(pos.units, "units");
    total += pos.units * shortfallPerUnit(pos.price, rp);
  }
  return total;
}

/**
 * The reserve one buy adds: max(0, c·Δq − α·ΔC), with ΔC the LMSR cost of the fill. Equal to Δq · shortfall(ΔC/Δq).
 * A sell adds nothing here: the caller releases the shortfall of the position it closes.
 */
export function fillShortfall(before: Book, after: Book, dq: number, rp: RakePlacement = STAKE_ONLY): number {
  assertWellFormed(before);
  assertWellFormed(after);
  if (!Number.isFinite(dq)) throw new RangeError("Δq must be finite");
  if (dq <= 0) return 0;
  return Math.max(0, cOf(rp) * dq - alphaOf(rp) * (C(after) - C(before)));
}

/**
 * The reserve a sell may release: the shortfall of the units it closes, at the average price those units were bought
 * at. `fill()` adds nothing on a sell and releases nothing, because it does not know the position's average price;
 * the caller that keeps positions releases with this. Without it, required reserve only ever grows, and a buy/sell
 * churn loop inflates it (red-team finding RT-3, 2026-12-16: each round trip costs the churner the rake, so it is a
 * priced nuisance, not an insolvency, but it can push a market into RESERVE_SHORTFALL refusals).
 */
export function sellRelease(unitsClosed: number, positionUnits: number, positionAvgPrice: number, rp: RakePlacement = STAKE_ONLY): number {
  assertFiniteNonNegative(unitsClosed, "units closed");
  assertFiniteNonNegative(positionUnits, "position units");
  if (unitsClosed > positionUnits * (1 + EPSILON)) throw new RangeError(`cannot close ${unitsClosed} units of a ${positionUnits}-unit position`);
  return Math.min(unitsClosed, positionUnits) * shortfallPerUnit(positionAvgPrice, rp);
}

/** Average price paid on a buy, ΔC/Δq (before rake). */
export function averagePrice(before: Book, after: Book, dq: number): number {
  if (!(dq > 0) || !Number.isFinite(dq)) throw new RangeError("averagePrice needs a buy (Δq > 0)");
  return (C(after) - C(before)) / dq;
}

/** Refuse unless balance ≥ required (relative tolerance ε). Throws ReserveShortfallError; never clamps. */
export function assertReserveCovers(balance: number, required: number): void {
  assertFiniteNonNegative(balance, "reserve balance");
  assertFiniteNonNegative(required, "required reserve");
  if (balance + EPSILON * Math.max(1, required) < required) throw new ReserveShortfallError(required, balance);
}

/** The subsidy due this period, derived from the book: what it costs to bring the reserve up to the required amount. */
export function subsidyDue(balance: number, required: number): number {
  assertFiniteNonNegative(balance, "reserve balance");
  assertFiniteNonNegative(required, "required reserve");
  return Math.max(0, required - balance);
}

/**
 * MEASURE. The maker's exact worst-case loss on one market: max_j c·q_j − cash collected. Not enforced (see the
 * SPEC NOTE above). Negative means the market is in surplus whichever outcome wins.
 */
export function worstCaseLoss(book: Book, cashCollected: number, rp: RakePlacement = STAKE_ONLY): number {
  assertWellFormed(book);
  if (!Number.isFinite(cashCollected)) throw new RangeError("cash collected must be finite");
  return cOf(rp) * Math.max(...book.q) - cashCollected;
}
