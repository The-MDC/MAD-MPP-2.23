/**
 * S12, S13, S25. Settlement under Convention A, as a single guarded transition, with disputed resolution as a state.
 *
 * Convention A (canon, S12): the maker keeps α·S(q) and pays c·q_i to the winning outcome, funded by the losing side's
 * stakes plus the premium; refunds happen only on VOID (void or resolution failure). L_max was derived for exactly this.
 * Convention B (refund every loser in full and pay the winner face value from the premium alone) has no b-linear bound
 * and is not implemented anywhere here; `market-engine.settlement.test.ts` asserts Convention A.
 *
 * Idempotence (S13): a stake moves OPEN → SETTLED_WIN | SETTLED_LOSS | VOID exactly once and pays on that transition.
 * `transitionStake` requires OPEN and throws otherwise. `settleMarket` only touches OPEN stakes, so a second call finds
 * none and is a no-op: it pays nothing and changes nothing (S27).
 *
 * Solvency (S13, S25): Σ payouts ≤ Σ stakes + reserve is asserted before and after every settlement, including any
 * provisional payout while a market is DISPUTED. A settlement that would break it throws and writes nothing.
 */
import { STAKE_ONLY, cOf, type RakePlacement } from "./bounds";
import { withinBound } from "./gate";

export type StakeStatus = "OPEN" | "SETTLED_WIN" | "SETTLED_LOSS" | "VOID";

export interface Stake {
  readonly id: string;
  readonly account: string;
  /** Outcome index the stake bought. */
  readonly outcome: number;
  /** Shares held. */
  readonly shares: number;
  /** What the taker paid in (premium plus rake). */
  readonly paid: number;
  readonly status: StakeStatus;
  /** Paid out on the terminal transition. 0 while OPEN. */
  readonly payout: number;
}

/** Market-level resolution state (S25). An optimistic oracle that can pay both sides is modelled, not footnoted. */
export type MarketState = "OPEN" | "DISPUTED" | "RESOLVED" | "VOID";

const MARKET_TRANSITIONS: Readonly<Record<MarketState, readonly MarketState[]>> = {
  OPEN: ["DISPUTED", "RESOLVED", "VOID"],
  DISPUTED: ["VOID", "RESOLVED"], // S25: DISPUTED → VOID | RESOLVED
  RESOLVED: [],
  VOID: [],
};

export class SettlementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettlementError";
  }
}

/** Throws unless `from → to` is an allowed market transition (S25). */
export function assertMarketTransition(from: MarketState, to: MarketState): void {
  if (!MARKET_TRANSITIONS[from].includes(to)) throw new SettlementError(`illegal market transition ${from} → ${to}`);
}

/** Σ payouts ≤ Σ stakes + reserve (S13, S25). Throws on violation. */
export function assertSolvent(totalPayouts: number, totalStakes: number, reserve: number): void {
  if (!(reserve >= 0) || !Number.isFinite(reserve)) throw new SettlementError("reserve must be finite and ≥ 0");
  if (!withinBound(totalPayouts, totalStakes + reserve)) {
    throw new SettlementError(`Σ payouts (${totalPayouts}) exceeds Σ stakes + reserve (${totalStakes + reserve})`);
  }
}

/**
 * One stake's terminal transition (S13). Requires status OPEN; writes the terminal status once and pays on the
 * transition. Convention A: a winner is paid c·shares, a loser 0, a void stake its `paid` back.
 */
export function transitionStake(
  stake: Stake,
  result: { kind: "RESOLVED"; winner: number } | { kind: "VOID" },
  rp: RakePlacement = STAKE_ONLY,
): Stake {
  if (stake.status !== "OPEN") throw new SettlementError(`stake ${stake.id} is ${stake.status}, not OPEN`);
  if (result.kind === "VOID") return { ...stake, status: "VOID", payout: stake.paid };
  return stake.outcome === result.winner
    ? { ...stake, status: "SETTLED_WIN", payout: cOf(rp) * stake.shares }
    : { ...stake, status: "SETTLED_LOSS", payout: 0 };
}

export interface SettlementResult {
  readonly stakes: Stake[];
  /** Paid on THIS call. 0 on a repeat call. */
  readonly paidNow: number;
}

function sum(xs: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += xs[i];
  return s;
}

/**
 * Settle every OPEN stake of a market (S12, S13). Already-settled stakes are left exactly as they are, so a second call
 * is a no-op. Solvency is asserted on the state before and on the state after; if the after-state would break it,
 * nothing is returned and nothing should be written.
 */
export function settleMarket(
  stakes: readonly Stake[],
  result: { kind: "RESOLVED"; winner: number } | { kind: "VOID" },
  reserve: number,
  rp: RakePlacement = STAKE_ONLY,
): SettlementResult {
  const totalStakes = sum(stakes.map((s) => s.paid));
  assertSolvent(sum(stakes.map((s) => s.payout)), totalStakes, reserve); // before
  const next = stakes.map((s) => (s.status === "OPEN" ? transitionStake(s, result, rp) : s));
  const paidBefore = sum(stakes.map((s) => s.payout));
  const paidAfter = sum(next.map((s) => s.payout));
  assertSolvent(paidAfter, totalStakes, reserve); // after
  return { stakes: next, paidNow: paidAfter - paidBefore };
}

/**
 * S25: a provisional payout made while DISPUTED (an optimistic oracle paying both sides) is held to the same bound as
 * S13. `provisional` is what would be paid out under the dispute, per stake id.
 */
export function assertDisputedPayoutBound(
  stakes: readonly Stake[],
  provisional: Readonly<Record<string, number>>,
  reserve: number,
): void {
  const totalStakes = sum(stakes.map((s) => s.paid));
  const already = sum(stakes.map((s) => s.payout));
  let extra = 0;
  for (const id of Object.keys(provisional)) {
    const v = provisional[id];
    if (!(v >= 0) || !Number.isFinite(v)) throw new SettlementError(`provisional payout for ${id} must be finite and ≥ 0`);
    extra += v;
  }
  assertSolvent(already + extra, totalStakes, reserve);
}
