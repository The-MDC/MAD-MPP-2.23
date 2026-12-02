/**
 * GamBits: what a GAFFE-O-MATIC run earns, and the rules that bound it.
 *
 * NOT LIVE. Nothing is credited unless the server sets PINBALL_GAMBITS_LIVE=true
 * AND a daily budget, and neither should happen before the founder decisions in
 * MASTER PART 0 §3 (Workstream P): where the MADx for payouts come from, the payout
 * model, legal review of the token, the trade-in and the age rules, and the rename
 * (in this repo "gambits" already means the strategy-deck cards).
 *
 * Decided (founder, 2026-11-12): 100,000 GamBits = 10 MADx, so 10,000 GamBits = 1 MADx.
 * Specified (founder, 2026-11-12): about 4.5 paid hours in any rolling 24 hours, a
 * default cap of about $35, higher levels about $55 and a rare $85, plus or minus $5.
 * The caps below are those dollars at an ILLUSTRATIVE $1 per MADx; the MADx price is
 * not established anywhere, and the design's advice is to cap in GamBits, not
 * dollars, so a falling token price cannot force more issuance.
 *
 * Guardrails kept here, in code: one ledger row per run (enforced by the table),
 * rounding always down, a paid clock that stops paying (play continues), a
 * per-player cap, a global budget, and a cooling period before any trade-in.
 */

export const GAMBITS_PER_MADX = 10_000;
export const TRADE_IN_LOT = 100_000;
export const RUN_EARN_CAP = 30_000;
export const WINDOW_SECONDS = 24 * 60 * 60;
export const PAID_SECONDS_PER_WINDOW = 4.5 * 60 * 60;
export const COOLING_DAYS = 7;
/** A run shorter than this is not a human game; it earns nothing. */
export const MIN_RUN_SECONDS = 30;

export type CapLevel = "L1" | "L2" | "L3";

/** Proposed, not decided: the founder's $35 / $55 / $85 at an illustrative $1 per MADx. */
export const PROPOSED_DAILY_CAP: Record<CapLevel, number> = { L1: 350_000, L2: 550_000, L3: 850_000 };

/** The published bands, in dollars, plus or minus $5. A band, never a dice roll. */
export const CAP_BAND_USD: Record<CapLevel, [number, number]> = { L1: [30, 40], L2: [50, 60], L3: [80, 90] };

/**
 * GamBits for one 3-ball game, with diminishing returns so a long, lucky or heavily
 * multiplied game cannot dominate: min(30,000, round(4,500 x log2(1 + score / 5,000))).
 * Server-side only (it uses a logarithm, which is fine here: the engine never calls it).
 */
export function runEarn(score: number): number {
  if (!Number.isFinite(score) || score <= 0) return 0;
  return Math.min(RUN_EARN_CAP, Math.round(4_500 * Math.log2(1 + score / 5_000)));
}

export interface FairPlayRecord {
  /** Consecutive days with no cheating flag. */
  fairPlayDays: number;
  /** Lowest percentile within the player's skill band over that streak, 0 to 100. */
  percentile: number;
  flagged: boolean;
}

/**
 * The cap level. L2: 7 fair-play days in a row in the top quarter of the skill band.
 * L3: 14 in a row in the top 5%. A cheating flag drops to L1 at once. "Rare" is a
 * hard threshold, never a lottery. (The thresholds are the design's illustration.)
 */
export function capLevel(r: FairPlayRecord): CapLevel {
  if (r.flagged) return "L1";
  if (r.fairPlayDays >= 14 && r.percentile >= 95) return "L3";
  if (r.fairPlayDays >= 7 && r.percentile >= 75) return "L2";
  return "L1";
}

export interface CreditInput {
  /** `runEarn` of the server-replayed score. */
  earned: number;
  /** Verified active play in this run, in seconds. */
  runSeconds: number;
  /** GamBits already credited to this player in the rolling 24 hours. */
  creditedInWindow: number;
  /** Paid seconds already used by this player in the rolling 24 hours. */
  paidSecondsInWindow: number;
  level: CapLevel;
  /** What is left of the platform's global daily budget, in GamBits. */
  budgetRemaining: number;
}

export type CreditReason = "ok" | "too-short" | "paid-clock-full" | "cap-reached" | "budget-reached" | "nothing-earned";

export interface CreditResult {
  credit: number;
  paidSeconds: number;
  reason: CreditReason;
}

/**
 * How much of a run's earnings can be credited. Only the part of the run inside the
 * 4.5-hour paid clock pays (pro rata); then the player's cap; then the global budget.
 * Always rounds down.
 */
export function creditable(i: CreditInput): CreditResult {
  if (i.runSeconds < MIN_RUN_SECONDS) return { credit: 0, paidSeconds: 0, reason: "too-short" };
  if (!(i.earned > 0)) return { credit: 0, paidSeconds: 0, reason: "nothing-earned" };
  const paidLeft = Math.max(0, PAID_SECONDS_PER_WINDOW - Math.max(0, i.paidSecondsInWindow));
  const paidSeconds = Math.min(i.runSeconds, paidLeft);
  if (paidSeconds <= 0) return { credit: 0, paidSeconds: 0, reason: "paid-clock-full" };
  const byClock = Math.floor((i.earned * paidSeconds) / i.runSeconds);
  const capLeft = Math.max(0, PROPOSED_DAILY_CAP[i.level] - Math.max(0, i.creditedInWindow));
  if (capLeft <= 0) return { credit: 0, paidSeconds, reason: "cap-reached" };
  const budget = Math.max(0, Math.floor(i.budgetRemaining));
  if (budget <= 0) return { credit: 0, paidSeconds, reason: "budget-reached" };
  return { credit: Math.floor(Math.min(byClock, capLeft, budget)), paidSeconds, reason: "ok" };
}

/** MADx for a GamBits amount, rounded down to the ledger's 6 decimals: never in the player's favour. */
export function gamBitsToMadx(gamBits: number): number {
  if (!Number.isFinite(gamBits) || gamBits <= 0) return 0;
  return Math.floor((gamBits / GAMBITS_PER_MADX) * 1e6) / 1e6;
}

/** Whole trade-in lots of 100,000 GamBits in a settled (past the cooling period) balance. */
export function tradeInLots(settledGamBits: number): number {
  if (!Number.isFinite(settledGamBits) || settledGamBits <= 0) return 0;
  return Math.floor(settledGamBits / TRADE_IN_LOT);
}

/** When GamBits credited at `creditedAt` may be traded in. */
export function settlesAt(creditedAt: Date): Date {
  return new Date(creditedAt.getTime() + COOLING_DAYS * 24 * 60 * 60 * 1000);
}
