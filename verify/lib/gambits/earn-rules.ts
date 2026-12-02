/**
 * Every way to earn GamBits, mapped in one registry (founder, 2026-12-01: "all functions for earning gambits through
 * activity ... as well as playing the pinball game primarily ... mapped, coded, and ready").
 *
 * Rules the whole registry keeps (from the pinball design's guardrails and the 2025-10-04 Dev Scope's quest notes):
 *   - Only SERVER-OBSERVED events earn. A browser can never claim an amount; it can only cause an event the server
 *     checks itself (a replayed pinball run, a heartbeat the server times, a market the server created).
 *   - Each credit has an idempotency key, so a retry never pays twice.
 *   - Per-rule daily caps, one-off rules paid once per profile, and one daily cap over all of activity together.
 *   - Earning is OFF until the admin switches it on, and stops when the platform's daily budget is spent.
 *   - No paid boosts, no streak that punishes a missed day, no random payout sizes.
 *
 * Amounts are proposed (the founder may tune them in this file); they are sized so pinball is the main source,
 * at the scale the founder set: about 4.5 paid hours of pinball fills the L1 day.
 */
import { runEarn } from "@/lib/pinball/earn";

export type EarnRuleId =
  | "pinball_run"
  | "pinball_mastery"
  | "presence_minute"
  | "daily_login"
  | "profile_complete"
  | "email_verified"
  | "market_created"
  | "market_trade"
  | "referral_qualified"
  | "calibration_answer";

export interface EarnRule {
  id: EarnRuleId;
  label: string;
  /** The server event that pays it. */
  source: string;
  /** Fixed GamBits per event, or null when computed from the event (see `amountFor`). */
  amount: number | null;
  /** At most this many credits a UTC day (null: no per-rule count limit). */
  perDay: number | null;
  /** Paid once per profile, ever (per idempotency key family). */
  once: boolean;
  /** Counts toward the all-activity daily cap. */
  capped: boolean;
  /** Wired to a live server event in this build. */
  wired: boolean;
}

export const EARN_RULES: Record<EarnRuleId, EarnRule> = {
  pinball_run: {
    id: "pinball_run",
    label: "A finished GAFFE-O-MATIC game",
    source: "POST /api/v1/pinball/runs/[id]/finish, after the server's replay",
    amount: null,
    perDay: null,
    once: false,
    capped: true,
    wired: true,
  },
  pinball_mastery: {
    id: "pinball_mastery",
    label: "A pinball first: multiball, sequence, x8, escaping the rug",
    source: "the replayed run's stats, once per kind per profile",
    amount: 5_000,
    perDay: null,
    once: true,
    capped: true,
    wired: true,
  },
  presence_minute: {
    id: "presence_minute",
    label: "Time on the platform: a verified active minute",
    source: "POST /api/v1/gambits/presence, at most one paying beat a minute, tab visible",
    amount: 100,
    perDay: 60,
    once: false,
    capped: true,
    wired: true,
  },
  daily_login: {
    id: "daily_login",
    label: "Showing up today (no streak to lose)",
    source: "the first verified presence beat of a UTC day",
    amount: 500,
    perDay: 1,
    once: false,
    capped: true,
    wired: true,
  },
  profile_complete: {
    id: "profile_complete",
    label: "A complete profile: name, picture and bio",
    source: "POST /api/v1/profile, when all three are set",
    amount: 5_000,
    perDay: null,
    once: true,
    capped: true,
    wired: true,
  },
  email_verified: {
    id: "email_verified",
    label: "A verified email",
    source: "POST /api/v1/profile/email/verify",
    amount: 2_500,
    perDay: null,
    once: true,
    capped: true,
    wired: true,
  },
  market_created: {
    id: "market_created",
    label: "Opening a market (social)",
    source: "POST /api/v1/markets, after the market row is written",
    amount: 2_000,
    perDay: 3,
    once: false,
    capped: true,
    wired: true,
  },
  market_trade: {
    id: "market_trade",
    label: "A filled trade",
    source: "POST /api/v1/markets/[id]/swap, after the fill commits",
    amount: 200,
    perDay: 20,
    once: false,
    capped: true,
    wired: true,
  },
  referral_qualified: {
    id: "referral_qualified",
    label: "A referred friend who has played an hour (a fixed bonus, never a share of their earnings)",
    source: "the referee's presence beats, once their verified active time reaches 60 minutes",
    amount: 25_000,
    perDay: 5,
    once: false,
    capped: true,
    wired: true,
  },
  calibration_answer: {
    id: "calibration_answer",
    label: "A Calibration Arena answer, scored by Brier",
    source: "Calibration Arena (library only until questions and resolution exist)",
    amount: null,
    perDay: 5,
    once: false,
    capped: true,
    wired: false,
  },
};

/** The all-activity daily cap per profile (L1: the founder's $35 a day at $0.0001 a GamBit). */
export const DAILY_ACTIVITY_CAP = 350_000;

/** The pinball firsts that pay `pinball_mastery`, keyed by the replayed run's stats. */
export const MASTERY_KEYS = ["firstMultiball", "firstSequence", "firstX8", "firstEscape"] as const;

/** Rescale for Calibration Arena: the design's 40-per-question curve times the same 75 as pinball. */
export const CALIBRATION_SCALE = 75;

export function amountFor(rule: EarnRuleId, input: { score?: number; calibrationEarn?: number } = {}): number {
  const r = EARN_RULES[rule];
  if (r.amount !== null) return r.amount;
  if (rule === "pinball_run") return runEarn(input.score ?? 0);
  if (rule === "calibration_answer") return Math.max(0, Math.round((input.calibrationEarn ?? 0) * CALIBRATION_SCALE));
  return 0;
}

export interface EarnWindow {
  /** Credits of this rule today (UTC). */
  ruleCountToday: number;
  /** All capped activity credited today (UTC). */
  cappedToday: number;
  /** What is left of the platform's daily budget. */
  budgetLeft: number;
  earningEnabled: boolean;
}

export type EarnRefusal = "earning-off" | "rule-not-wired" | "rule-daily-limit" | "daily-cap-reached" | "budget-spent" | "nothing";

/** How much of `wanted` may be credited now, or why none can be. Always rounds down. */
export function earnable(rule: EarnRuleId, wanted: number, w: EarnWindow): { credit: number } | { refused: EarnRefusal } {
  const r = EARN_RULES[rule];
  if (!w.earningEnabled) return { refused: "earning-off" };
  if (!r.wired) return { refused: "rule-not-wired" };
  if (!(wanted > 0)) return { refused: "nothing" };
  if (r.perDay !== null && w.ruleCountToday >= r.perDay) return { refused: "rule-daily-limit" };
  let credit = Math.floor(wanted);
  if (r.capped) {
    const left = DAILY_ACTIVITY_CAP - w.cappedToday;
    if (left <= 0) return { refused: "daily-cap-reached" };
    credit = Math.min(credit, left);
  }
  if (w.budgetLeft <= 0) return { refused: "budget-spent" };
  credit = Math.min(credit, Math.floor(w.budgetLeft));
  return credit > 0 ? { credit } : { refused: "nothing" };
}
