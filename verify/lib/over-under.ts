/**
 * Over/Under: the one non-binary structure the compliance sheet sanctions besides the continuous DL-LMSR book.
 * A pure mirror of `contracts/src/MADMarketFactory.sol` so the app and the contract cannot drift: a resolved scalar value
 * lands at or above a threshold (OVER) or below it (UNDER); the pools are pari-mutuel; the winning side splits the whole
 * pot minus the platform fee in proportion to stake; if nobody staked the winning side, everyone is refunded and no fee is
 * taken. MASTER S19, step 4: Over/Under is the first non-binary format to wire, and the contract already exists.
 *
 * Not yet wired to a route or a screen: this is the verified core they will call.
 */
import { LIMITS } from "./resolution-spec";
import { PLATFORM } from "./gambit-game-math";
import { voidVector, type PayoutVector } from "./payout-vector";

export type Side = "over" | "under";

/** Legs run 45 to 90 days and are never shorter than 30 (CIRO; MASTER section 12b; PREDICTION_MARKETS section 8). */
export const OVER_UNDER_TENOR_DAYS = { min: LIMITS.MIN_TENOR_DAYS_FLOOR, preferredMin: 45, max: 90 } as const;

/** The contract's creator cut: a flat 40% of the fee on creator-made markets (the ladder is applied off-chain). */
export const CONTRACT_CREATOR_FEE_SHARE = 0.4;

export interface OverUnderSpec {
  readonly threshold: number;
  /** The public series the value is read from, named before the market opens. */
  readonly source: string;
  readonly closeAt: number; // ms since epoch: when the value is read
  readonly openedAt: number; // ms since epoch
}

export interface OverUnderCheck {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

const DAY = 86_400_000;

export function validateOverUnder(spec: OverUnderSpec): OverUnderCheck {
  const reasons: string[] = [];
  if (!Number.isFinite(spec.threshold)) reasons.push("the threshold must be a finite number");
  if (typeof spec.source !== "string" || spec.source.trim().length < 3) reasons.push("a public source must be named before the market opens");
  if (!Number.isFinite(spec.closeAt) || !Number.isFinite(spec.openedAt)) reasons.push("open and close times must be valid");
  else {
    const days = (spec.closeAt - spec.openedAt) / DAY;
    if (days < OVER_UNDER_TENOR_DAYS.min) reasons.push(`the leg must run at least ${OVER_UNDER_TENOR_DAYS.min} days`);
    if (days > OVER_UNDER_TENOR_DAYS.max) reasons.push(`the leg must run at most ${OVER_UNDER_TENOR_DAYS.max} days`);
  }
  return { ok: reasons.length === 0, reasons };
}

/** OVER wins iff the resolved value is at or above the threshold (the contract's rule). A non-finite value is a void. */
export function winningSide(value: number, threshold: number): Side | null {
  if (!Number.isFinite(value) || !Number.isFinite(threshold)) return null;
  return value >= threshold ? "over" : "under";
}

/** The payout vector over [OVER, UNDER]. A void pays 50/50 here; the pari-mutuel refund path is `settle`. */
export function resolveVector(value: number, threshold: number): PayoutVector {
  const w = winningSide(value, threshold);
  return w === "over" ? [1, 0] : w === "under" ? [0, 1] : voidVector(2);
}

export interface Settlement {
  readonly kind: "settled" | "refund";
  readonly winner: Side | null;
  readonly pot: number;
  readonly fee: number;
  readonly creatorCut: number;
  readonly protocolCut: number;
  /** What the winning side shares, pro rata to stake. Equals the pot on a refund. */
  readonly distributable: number;
}

export function settle(overPool: number, underPool: number, value: number, threshold: number, creatorMade: boolean): Settlement {
  if (![overPool, underPool].every((x) => Number.isFinite(x) && x >= 0)) throw new RangeError("pools must be finite and non-negative");
  const pot = overPool + underPool;
  const winner = winningSide(value, threshold);
  const winnerPool = winner === "over" ? overPool : winner === "under" ? underPool : 0;
  if (winner === null || winnerPool === 0) {
    return { kind: "refund", winner, pot, fee: 0, creatorCut: 0, protocolCut: 0, distributable: pot };
  }
  const fee = (pot * PLATFORM.FEE_BPS) / 10_000;
  const creatorCut = creatorMade ? fee * CONTRACT_CREATOR_FEE_SHARE : 0;
  return { kind: "settled", winner, pot, fee, creatorCut, protocolCut: fee - creatorCut, distributable: pot - fee };
}

/** Pro-rata payout for one backer: stake on the winning side times distributable over the winning pool. 0 otherwise. */
export function payoutFor(stake: number, side: Side, overPool: number, underPool: number, s: Settlement): number {
  if (!(stake >= 0) || !Number.isFinite(stake)) throw new RangeError("stake must be finite and non-negative");
  if (s.kind === "refund") return stake;
  if (side !== s.winner) return 0;
  const winnerPool = side === "over" ? overPool : underPool;
  return winnerPool === 0 ? 0 : (stake * s.distributable) / winnerPool;
}
