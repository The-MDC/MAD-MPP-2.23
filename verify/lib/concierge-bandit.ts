/**
 * How the concierge learns from its visitors: a Thompson-sampling bandit.
 * ──────────────────────────────────────────────────────────────────────
 * Each reply carries an "arm": the delivery style asked of the model, the banked line quoted, or the knowledge topic
 * quoted. Visitors vote it up or down. Where there is a choice (style, banked line) the next one is drawn by sampling
 * each arm's Beta(1 + up, 1 + down) and taking the highest, so what lands gets used more and every arm still gets
 * tried. Only the last 90 days count, so taste can change.
 *
 * This is reinforcement learning over WHICH reply to give. No model is trained and no message text is stored.
 */
import type { Q } from "@/lib/admin-reports";
import { REPLIES, TONES, replyArm, type Band, type Tone } from "@/lib/concierge-replies";

export const WINDOW_DAYS = 90;

export const STYLES = {
  tight: "Answer in two or three short sentences. Lead with the answer.",
  analogy: "Make it click with one everyday comparison, then give the answer.",
  steps: "Lay it out as up to three short numbered points.",
  askback: "Answer briefly, then ask one short follow-up question.",
} as const;
export type StyleId = keyof typeof STYLES;
const STYLE_IDS = Object.keys(STYLES) as StyleId[];

export const styleArms = (tone: Tone): string[] => STYLE_IDS.map((s) => `style:${tone}:${s}`);
export const styleOf = (arm: string): StyleId => STYLE_IDS.find((s) => arm.endsWith(`:${s}`)) ?? "tight";
export const kbArm = (topic: string): string => `kb:${topic.toLowerCase()}`;

const FIXED_ARMS = new Set<string>(
  TONES.flatMap((t) => [
    ...styleArms(t),
    ...(["low", "high"] as Band[]).flatMap((b) => REPLIES[t][b].map((_, i) => replyArm(t, b, i))),
  ]),
);

/** Only arms this server can have issued may be voted on. */
export function isKnownArm(arm: string, topics: string[]): boolean {
  return FIXED_ARMS.has(arm) || (arm.startsWith("kb:") && topics.some((t) => kbArm(t) === arm));
}

export interface ArmStats { up: number; down: number }
export type Stats = Record<string, ArmStats>;

function gauss(rand: () => number): number {
  return Math.sqrt(-2 * Math.log(rand() || Number.MIN_VALUE)) * Math.cos(2 * Math.PI * rand());
}

/** Marsaglia and Tsang's gamma sampler, for shape >= 1. */
function gamma(shape: number, rand: () => number): number {
  const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = gauss(rand), v = (1 + c * x) ** 3;
    if (v <= 0) continue;
    if (Math.log(rand() || Number.MIN_VALUE) < (x * x) / 2 + d - d * v + d * Math.log(v)) return d * v;
  }
}

export function chooseArm<T extends string>(arms: readonly T[], stats: Stats, rand: () => number = Math.random): T {
  let best = arms[0], bestScore = -1;
  for (const arm of arms) {
    const s = stats[arm];
    const x = gamma(1 + (s?.up ?? 0), rand), y = gamma(1 + (s?.down ?? 0), rand);
    const score = x / (x + y);
    if (score > bestScore) { best = arm; bestScore = score; }
  }
  return best;
}

/** Votes per arm. A missing table just means nothing has been learned yet. */
export async function loadStats(q: Q, days = WINDOW_DAYS): Promise<Stats> {
  try {
    const rows = await q(
      `SELECT arm, count(*) FILTER (WHERE vote = 1)::int AS up, count(*) FILTER (WHERE vote = -1)::int AS down
         FROM concierge_votes WHERE day >= current_date - $1::int GROUP BY arm`,
      [days],
    );
    return Object.fromEntries(rows.map((r) => [String(r.arm), { up: Number(r.up) || 0, down: Number(r.down) || 0 }]));
  } catch {
    return {};
  }
}

/** One vote per person, arm and day; voting again changes it. */
export async function recordVote(q: Q, voter: string, arm: string, vote: 1 | -1): Promise<void> {
  await q(
    `INSERT INTO concierge_votes (voter, arm, vote) VALUES ($1, $2, $3)
     ON CONFLICT (voter, arm, day) DO UPDATE SET vote = EXCLUDED.vote`,
    [voter, arm, vote],
  );
}

export async function pruneVotes(q: Q): Promise<void> {
  await q(`DELETE FROM concierge_votes WHERE day < current_date - $1::int`, [WINDOW_DAYS]);
}

/** Arms visitors keep voting down, worst first: these go in the owner's weekly report. */
export function weakArms(stats: Stats, minVotes = 3, maxApproval = 0.4): ({ arm: string } & ArmStats)[] {
  return Object.entries(stats)
    .filter(([, s]) => s.up + s.down >= minVotes && s.up / (s.up + s.down) <= maxApproval)
    .map(([arm, s]) => ({ arm, ...s }))
    .sort((a, b) => b.down - a.down);
}

export function describeArm(arm: string): string {
  const [kind, ...rest] = arm.split(":");
  if (kind === "kb") return `knowledge topic "${rest.join(":")}"`;
  if (kind === "style") return `delivery style "${rest[1]}" (${rest[0]} tone)`;
  return `banked line ${Number(rest[2]) + 1} (${rest[0]} tone, ${rest[1]} risk)`;
}
