/**
 * Runs for GAFFE-O-MATIC (sql/0030_pinball.sql). Server only.
 *
 * The browser sends its input log; this module replays it (lib/pinball/replay.ts) and writes the score the SERVER
 * computed. GamBits for a run go through the GamBits economy (lib/gambits-store.ts): once per run, inside the
 * 4.5-hour paid clock, under every cap, and only while the admin has earning switched on. No $MADx moves here.
 */
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { DT, ENGINE_VERSION, type RunStats, type Verdict } from "@/lib/pinball/engine";
import { replayRun, type InputLog } from "@/lib/pinball/replay";
import { creditable, runEarn, type CreditReason } from "@/lib/pinball/earn";
import { earn, readSettings, type EarnResult } from "@/lib/gambits-store";
import { MASTERY_KEYS } from "@/lib/gambits/earn-rules";
import type { TableId } from "@/lib/pinball/tables";

/** A started run must be finished within this many seconds. */
export const RUN_TTL_SECONDS = 2 * 60 * 60;
/** A run cannot be finished faster than it could be played: wall time must cover this share of game time. */
export const REAL_TIME_FLOOR = 0.9;

/** Whether GamBits earning is switched on (the admin's switch in gambits_settings). */
export async function earningOn(pool: Pool): Promise<boolean> {
  return (await readSettings(pool)).earningEnabled;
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
  gamBits: {
    /** runEarn of the replayed score. */
    earned: number;
    /** The share inside the 4.5-hour paid clock. */
    payable: number;
    /** What the GamBits economy actually credited (0 while earning is switched off, or capped). */
    credited: number;
    reason: CreditReason | EarnRefusalReason | "credited" | "duplicate";
    /** One-off pinball firsts credited by this run. */
    mastery: number;
  };
  stats: RunStats | null;
}

type EarnRefusalReason = Extract<EarnResult, { status: "refused" }>["reason"];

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

function storedResult(r: RunRow): FinishResult {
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
      payable: r.gambits_earned,
      credited: r.gambits_credited,
      reason: (r.credit_reason as FinishedRun["gamBits"]["reason"] | null) ?? "nothing-earned",
      mastery: 0,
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
export async function finishRun(pool: Pool, input: FinishInput): Promise<FinishResult> {
  const wallet = input.wallet.toLowerCase();
  const now = input.now ?? new Date();

  // Read first and replay OUTSIDE the transaction: a long replay must not hold a row lock.
  const pre = await pool.query<RunRow>(`SELECT * FROM pinball_runs WHERE id = $1`, [input.runId]);
  const row = pre.rows[0];
  if (!row || row.wallet !== wallet) return { kind: "not-found" };
  if (row.status !== "started") return storedResult(row);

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
      return storedResult(r);
    }
    if (!replay) return await reject(c, r.id, "engine-changed");
    if (elapsed > RUN_TTL_SECONDS) return await reject(c, r.id, "expired");
    if (!replay.gameOver) return await reject(c, r.id, "not-finished");
    const gameSeconds = replay.ticks * DT;
    if (elapsed < gameSeconds * REAL_TIME_FLOOR) return await reject(c, r.id, "faster-than-real-time");

    const earned = runEarn(replay.score);
    // The 4.5-hour paid clock: only the part of this run inside it pays. Caps and the budget are the GamBits
    // economy's job (lib/gambits-store.ts), so they are left open here.
    const clock = await c.query<{ s: string }>(
      `SELECT COALESCE(SUM(paid_seconds), 0) AS s FROM pinball_runs WHERE wallet = $1 AND finished_at > now() - interval '24 hours'`,
      [wallet],
    );
    const share = creditable({
      earned,
      runSeconds: replay.stats.activeSeconds,
      creditedInWindow: 0,
      paidSecondsInWindow: Number(clock.rows[0]?.s ?? 0),
      level: "L1",
      budgetRemaining: Number.MAX_SAFE_INTEGER,
    });

    await c.query(
      `UPDATE pinball_runs
          SET status = 'finished', finished_at = now(), ticks = $2, active_seconds = $3, paid_seconds = $4,
              score = $5, claimed_score = $6, verdict = $7, gambits_earned = $8, credit_reason = $9, stats = $10::jsonb
        WHERE id = $1`,
      [
        r.id,
        replay.ticks,
        replay.stats.activeSeconds.toFixed(3),
        share.paidSeconds.toFixed(3),
        replay.score,
        input.claimedScore,
        replay.verdict,
        earned,
        share.reason,
        JSON.stringify(replay.stats),
      ],
    );
    await c.query("COMMIT");

    // Credit through the GamBits economy, after the run is safely recorded: once per run (idempotent on its id),
    // under every cap, and only while the admin has earning switched on.
    let credited = 0;
    let reason: FinishedRun["gamBits"]["reason"] = share.reason;
    if (share.credit > 0) {
      const res = await earn(pool, { wallet, rule: "pinball_run", idemKey: r.id, amount: share.credit, memo: `GAFFE-O-MATIC ${r.table_id} run ${r.id}` });
      if (res.status === "credited") {
        credited = res.credit;
        reason = "credited";
      } else reason = res.status === "duplicate" ? "duplicate" : res.reason;
    }
    let mastery = 0;
    for (const k of MASTERY_KEYS) {
      if (!replay.stats[k]) continue;
      const res = await earn(pool, { wallet, rule: "pinball_mastery", idemKey: k, memo: `Pinball first: ${k}` });
      if (res.status === "credited") mastery += res.credit;
    }
    await pool.query(`UPDATE pinball_runs SET gambits_credited = $2, credit_reason = $3 WHERE id = $1`, [r.id, credited + mastery, reason]);
    return {
      kind: "finished",
      runId: r.id,
      score: replay.score,
      verdict: replay.verdict,
      claimedScoreMatches: input.claimedScore === null ? null : input.claimedScore === replay.score,
      activeSeconds: replay.stats.activeSeconds,
      gamBits: { earned, payable: share.credit, credited, reason, mastery },
      stats: replay.stats,
    };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
