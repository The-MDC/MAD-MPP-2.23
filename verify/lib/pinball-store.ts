/**
 * Runs and GamBits for GAFFE-O-MATIC (sql/0030_pinball.sql). Server only.
 *
 * The browser sends its input log; this module replays it (lib/pinball/replay.ts)
 * and writes the score the SERVER computed. Credits are off unless the deployment
 * sets PINBALL_GAMBITS_LIVE=true and PINBALL_DAILY_BUDGET_GAMBITS, which waits on
 * the founder decisions in MASTER PART 0 §3 (Workstream P). This module never
 * touches $MADx: there is no trade-in path yet.
 */
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { DT, ENGINE_VERSION, type RunStats, type Verdict } from "@/lib/pinball/engine";
import { replayRun, type InputLog } from "@/lib/pinball/replay";
import { creditable, runEarn, settlesAt, type CreditReason } from "@/lib/pinball/earn";
import type { TableId } from "@/lib/pinball/tables";

/** A started run must be finished within this many seconds. */
export const RUN_TTL_SECONDS = 2 * 60 * 60;
/** A run cannot be finished faster than it could be played: wall time must cover this share of game time. */
export const REAL_TIME_FLOOR = 0.9;

export function gamBitsLive(env: Record<string, string | undefined> = process.env): boolean {
  return env.PINBALL_GAMBITS_LIVE === "true";
}

/** The platform's global GamBits budget per rolling 24 hours. Zero (the default) credits nothing. */
export function dailyBudget(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.PINBALL_DAILY_BUDGET_GAMBITS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export async function startRun(pool: Pool, wallet: string, tableId: TableId, dailyKey: string | null): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO pinball_runs (id, wallet, table_id, daily_key, engine_version) VALUES ($1, $2, $3, $4, $5)`,
    [id, wallet.toLowerCase(), tableId, dailyKey, ENGINE_VERSION],
  );
  return id;
}

export interface FinishInput {
  runId: string;
  wallet: string;
  log: InputLog;
  totalTicks: number;
  claimedScore: number | null;
  now?: Date;
}

export interface FinishedRun {
  kind: "finished";
  runId: string;
  score: number;
  verdict: Verdict | null;
  claimedScoreMatches: boolean | null;
  activeSeconds: number;
  gamBits: { earned: number; credited: number; reason: CreditReason | "not-live"; live: boolean };
  stats: RunStats | null;
}

export type FinishResult =
  | FinishedRun
  | { kind: "rejected"; runId: string; reason: string }
  | { kind: "not-found" };

interface RunRow {
  id: string;
  wallet: string;
  table_id: TableId;
  engine_version: number;
  status: "started" | "finished" | "rejected";
  started_at: Date;
  score: string | number | null;
  claimed_score: string | number | null;
  verdict: Verdict | null;
  active_seconds: string | number | null;
  gambits_earned: number;
  gambits_credited: number;
  credit_reason: string | null;
  reject_reason: string | null;
  stats: RunStats | null;
}

function storedResult(r: RunRow, live: boolean): FinishResult {
  if (r.status === "rejected") return { kind: "rejected", runId: r.id, reason: r.reject_reason ?? "rejected" };
  const score = Number(r.score ?? 0);
  const claimed = r.claimed_score === null ? null : Number(r.claimed_score);
  return {
    kind: "finished",
    runId: r.id,
    score,
    verdict: r.verdict,
    claimedScoreMatches: claimed === null ? null : claimed === score,
    activeSeconds: Number(r.active_seconds ?? 0),
    gamBits: {
      earned: r.gambits_earned,
      credited: r.gambits_credited,
      reason: (r.credit_reason as CreditReason | "not-live" | null) ?? "not-live",
      live,
    },
    stats: r.stats,
  };
}

async function reject(c: PoolClient, runId: string, reason: string): Promise<FinishResult> {
  await c.query(
    `UPDATE pinball_runs SET status = 'rejected', reject_reason = $2, finished_at = now() WHERE id = $1 AND status = 'started'`,
    [runId, reason],
  );
  await c.query("COMMIT");
  return { kind: "rejected", runId, reason };
}

/**
 * Finish a run: replay the log, then write the server's score and any credit in one
 * transaction. Idempotent: finishing an already finished run returns what was stored.
 */
export async function finishRun(pool: Pool, input: FinishInput, env: Record<string, string | undefined> = process.env): Promise<FinishResult> {
  const live = gamBitsLive(env);
  const wallet = input.wallet.toLowerCase();
  const now = input.now ?? new Date();

  // Read first and replay OUTSIDE the transaction: a long replay must not hold a row lock.
  const pre = await pool.query<RunRow>(`SELECT * FROM pinball_runs WHERE id = $1`, [input.runId]);
  const row = pre.rows[0];
  if (!row || row.wallet !== wallet) return { kind: "not-found" };
  if (row.status !== "started") return storedResult(row, live);

  const replay = row.engine_version === ENGINE_VERSION ? replayRun(row.table_id, input.log, input.totalTicks) : null;
  const elapsed = (now.getTime() - new Date(row.started_at).getTime()) / 1000;

  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const locked = await c.query<RunRow>(`SELECT * FROM pinball_runs WHERE id = $1 FOR UPDATE`, [input.runId]);
    const r = locked.rows[0];
    if (!r || r.wallet !== wallet) {
      await c.query("ROLLBACK");
      return { kind: "not-found" };
    }
    if (r.status !== "started") {
      await c.query("ROLLBACK");
      return storedResult(r, live);
    }
    if (!replay) return await reject(c, r.id, "engine-changed");
    if (elapsed > RUN_TTL_SECONDS) return await reject(c, r.id, "expired");
    if (!replay.gameOver) return await reject(c, r.id, "not-finished");
    const gameSeconds = replay.ticks * DT;
    if (elapsed < gameSeconds * REAL_TIME_FLOOR) return await reject(c, r.id, "faster-than-real-time");

    const earned = runEarn(replay.score);
    let credited = 0;
    let paidSeconds = 0;
    let reason: CreditReason | "not-live" = "not-live";
    if (live) {
      const [mine, clock, global] = await Promise.all([
        c.query<{ s: string }>(
          `SELECT COALESCE(SUM(amount), 0) AS s FROM gambits_ledger WHERE wallet = $1 AND created_at > now() - interval '24 hours'`,
          [wallet],
        ),
        c.query<{ s: string }>(
          `SELECT COALESCE(SUM(paid_seconds), 0) AS s FROM pinball_runs WHERE wallet = $1 AND finished_at > now() - interval '24 hours'`,
          [wallet],
        ),
        c.query<{ s: string }>(
          `SELECT COALESCE(SUM(amount), 0) AS s FROM gambits_ledger WHERE kind = 'run' AND created_at > now() - interval '24 hours'`,
        ),
      ]);
      const result = creditable({
        earned,
        runSeconds: replay.stats.activeSeconds,
        creditedInWindow: Number(mine.rows[0]?.s ?? 0),
        paidSecondsInWindow: Number(clock.rows[0]?.s ?? 0),
        // Cap levels need skill bands and fair-play streaks, which are not built: everyone is L1.
        level: "L1",
        budgetRemaining: dailyBudget(env) - Number(global.rows[0]?.s ?? 0),
      });
      credited = result.credit;
      paidSeconds = result.paidSeconds;
      reason = result.reason;
    }

    await c.query(
      `UPDATE pinball_runs
          SET status = 'finished', finished_at = now(), ticks = $2, active_seconds = $3, paid_seconds = $4,
              score = $5, claimed_score = $6, verdict = $7, gambits_earned = $8, gambits_credited = $9,
              credit_reason = $10, stats = $11::jsonb
        WHERE id = $1`,
      [
        r.id,
        replay.ticks,
        replay.stats.activeSeconds.toFixed(3),
        paidSeconds.toFixed(3),
        replay.score,
        input.claimedScore,
        replay.verdict,
        earned,
        credited,
        reason,
        JSON.stringify(replay.stats),
      ],
    );
    if (credited > 0) {
      await c.query(
        `INSERT INTO gambits_ledger (wallet, run_id, kind, amount, settles_at, note)
         VALUES ($1, $2, 'run', $3, $4, $5)
         ON CONFLICT (run_id) WHERE kind = 'run' DO NOTHING`,
        [wallet, r.id, credited, settlesAt(now), `GAFFE-O-MATIC ${r.table_id}`],
      );
    }
    await c.query("COMMIT");
    return {
      kind: "finished",
      runId: r.id,
      score: replay.score,
      verdict: replay.verdict,
      claimedScoreMatches: input.claimedScore === null ? null : input.claimedScore === replay.score,
      activeSeconds: replay.stats.activeSeconds,
      gamBits: { earned, credited, reason, live },
      stats: replay.stats,
    };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
