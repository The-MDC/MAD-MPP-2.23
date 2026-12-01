/**
 * Server-authoritative scoring for GAFFE-O-MATIC.
 *
 * The browser never reports a score that counts. It records its inputs, one entry
 * per change, and the server replays them through the same deterministic engine
 * (`engine.ts`) to get the score itself. This is the design's answer to the
 * Compass-Pinball pattern of a browser posting its own score, which anyone can
 * forge.
 *
 * Log format: `[tick, mask]` pairs, ticks strictly increasing. The mask holds the
 * buttons from that tick on (1 left, 2 right, 4 launch) plus a nudge on that tick
 * only (8 up, 16 left, 32 right).
 */
import { createGame, drainEvents, fingerprint, step, DT, type GameState, type RunStats, type TickInput, type Verdict } from "./engine";
import type { TableId } from "./tables";

export const MASK = { left: 1, right: 2, launch: 4, nudgeUp: 8, nudgeLeft: 16, nudgeRight: 32 } as const;
const NUDGE_BITS = MASK.nudgeUp | MASK.nudgeLeft | MASK.nudgeRight;

/** The longest run the server will replay: 30 minutes of game time. */
export const MAX_REPLAY_TICKS = Math.round((30 * 60) / DT);
/** More entries than this is not a human pressing buttons. */
export const MAX_LOG_ENTRIES = 60_000;

export type InputLog = Array<[number, number]>;

export function maskOf(input: TickInput): number {
  let m = 0;
  if (input.left) m |= MASK.left;
  if (input.right) m |= MASK.right;
  if (input.launch) m |= MASK.launch;
  if (input.nudge === 0) m |= MASK.nudgeUp;
  if (input.nudge === -1) m |= MASK.nudgeLeft;
  if (input.nudge === 1) m |= MASK.nudgeRight;
  return m;
}

export function inputOf(mask: number): TickInput {
  const nudge = mask & MASK.nudgeLeft ? -1 : mask & MASK.nudgeRight ? 1 : mask & MASK.nudgeUp ? 0 : null;
  return { left: (mask & MASK.left) !== 0, right: (mask & MASK.right) !== 0, launch: (mask & MASK.launch) !== 0, nudge };
}

/** Records the inputs of a live game in the log format. */
export class InputRecorder {
  private log: InputLog = [];
  private last = 0;

  record(tick: number, input: TickInput): void {
    const m = maskOf(input);
    if (m !== this.last || (m & NUDGE_BITS) !== 0) {
      this.log.push([tick, m]);
      this.last = m;
    }
  }

  toLog(): InputLog {
    return this.log.slice();
  }
}

export type LogProblem = "not-an-array" | "too-long" | "bad-entry" | "not-increasing" | "beyond-end" | "bad-length";

/** Shape checks only: the replay decides what the inputs are worth. */
export function validateLog(log: unknown, totalTicks: unknown): LogProblem | null {
  if (typeof totalTicks !== "number" || !Number.isInteger(totalTicks) || totalTicks <= 0 || totalTicks > MAX_REPLAY_TICKS) return "bad-length";
  if (!Array.isArray(log)) return "not-an-array";
  if (log.length > MAX_LOG_ENTRIES) return "too-long";
  let prev = -1;
  for (const e of log) {
    if (!Array.isArray(e) || e.length !== 2) return "bad-entry";
    const [tick, mask] = e as unknown[];
    if (typeof tick !== "number" || !Number.isInteger(tick) || tick < 0) return "bad-entry";
    if (typeof mask !== "number" || !Number.isInteger(mask) || mask < 0 || mask > 63) return "bad-entry";
    if (tick <= prev) return "not-increasing";
    if (tick >= totalTicks) return "beyond-end";
    prev = tick;
  }
  return null;
}

export interface ReplayResult {
  score: number;
  verdict: Verdict | null;
  gameOver: boolean;
  ticks: number;
  stats: RunStats;
  fingerprint: string;
}

/** Replay a validated log through the engine. Stops at game over or at `totalTicks`. */
export function replayRun(tableId: TableId, log: InputLog, totalTicks: number): ReplayResult {
  const s: GameState = createGame(tableId);
  let idx = 0;
  let mask = 0;
  for (let tick = 0; tick < totalTicks && s.phase !== "gameOver"; tick++) {
    while (idx < log.length && log[idx][0] === tick) {
      mask = log[idx][1];
      idx++;
    }
    step(s, inputOf(mask));
    drainEvents(s);
    mask &= ~NUDGE_BITS; // a nudge lasts one tick
  }
  return {
    score: s.score,
    verdict: s.verdict,
    gameOver: s.phase === "gameOver",
    ticks: s.tick,
    stats: { ...s.stats },
    fingerprint: fingerprint(s),
  };
}
