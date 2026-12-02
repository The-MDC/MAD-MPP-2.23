/**
 * Calibration Arena: the second earn game proposed with the pinball design
 * (2026-11-12, Part 2 §5). Library only; no screen, no questions, no route yet.
 *
 * Each day, five real-world yes/no questions. The player states a probability for
 * each; after they resolve, the Brier score (squared error between the probability
 * and the outcome) decides the reward. Because the Brier score is a proper scoring
 * rule, the best strategy is an honest probability: always answering 0% or 100%,
 * or always 50%, cannot win. No stake, so it is play-money skill, not a wager.
 *
 * Before any of this goes live: verifiable questions only, off-chain resolution at
 * first (the oracle is not wired to the market contracts), a daily cap, one account
 * per person and a question-sourcing process (MASTER Workstream P).
 */

export const QUESTIONS_PER_DAY = 5;
export const MAX_EARN_PER_QUESTION = 40;

/** Brier score for one question: 0 is perfect; a constant 50% answer scores 0.25. */
export function brier(p: number, outcome: 0 | 1): number {
  const d = p - outcome;
  return d * d;
}

/** Zero for a coin-flip (or worse) answer, rising to `maxEarn` for a perfect one. */
export function questionEarn(p: number, outcome: 0 | 1, maxEarn = MAX_EARN_PER_QUESTION): number {
  if (!Number.isFinite(p) || p < 0 || p > 1) return 0;
  return Math.round(maxEarn * Math.max(0, 1 - brier(p, outcome) / 0.25));
}

export interface CalibrationAnswer {
  p: number;
  outcome: 0 | 1;
}

/** A day's earnings: only the first five answers count. */
export function dailyCalibrationEarn(answers: CalibrationAnswer[]): number {
  return answers.slice(0, QUESTIONS_PER_DAY).reduce((sum, a) => sum + questionEarn(a.p, a.outcome), 0);
}

/** Mean Brier score over answers, for a public calibration board. NaN for none. */
export function meanBrier(answers: CalibrationAnswer[]): number {
  if (answers.length === 0) return Number.NaN;
  return answers.reduce((s, a) => s + brier(a.p, a.outcome), 0) / answers.length;
}
