/**
 * The bug bounty programme against Postgres (sql/0031). Server only.
 *
 * Profiles opt in; only opted-in profiles can report. Every status change is an append-only `bounty_events` row.
 * A reward moves GamBits from the reserve vault to the reporter's wallet through the GamBits journal, in the same
 * transaction as the status change, so a report can never be marked rewarded without the GamBits, or paid twice.
 */
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { postBountyReward } from "@/lib/gambits-store";
import {
  BOUNTY_POLICY_VERSION,
  canTransition,
  cleanReport,
  rewardProblem,
  type BountyStatus,
  type CleanReport,
  type ReportInput,
  type Severity,
} from "@/lib/gambits/bounty";

export const REPORTS_PER_DAY = 5;

export interface BountyProfile {
  optedIn: boolean;
  hallOfFame: boolean;
  policyVersion: string | null;
  optedInAt: string | null;
}

export async function getBountyProfile(pool: Pool, wallet: string): Promise<BountyProfile> {
  const { rows } = await pool.query(`SELECT * FROM bounty_profiles WHERE wallet = $1`, [wallet.toLowerCase()]);
  const r = rows[0];
  return {
    optedIn: !!r?.opted_in,
    hallOfFame: !!r?.hall_of_fame,
    policyVersion: r?.policy_version ?? null,
    optedInAt: r?.opted_in_at ? new Date(r.opted_in_at).toISOString() : null,
  };
}

/** Opting in records acceptance of the current policy version. */
export async function setBountyProfile(pool: Pool, wallet: string, p: { optedIn: boolean; hallOfFame?: boolean }): Promise<BountyProfile> {
  await pool.query(
    `INSERT INTO bounty_profiles (wallet, opted_in, hall_of_fame, policy_version, opted_in_at, updated_at)
     VALUES ($1, $2, coalesce($3, false), CASE WHEN $2 THEN $4 ELSE NULL END, CASE WHEN $2 THEN now() ELSE NULL END, now())
     ON CONFLICT (wallet) DO UPDATE SET
       opted_in = $2,
       hall_of_fame = coalesce($3, bounty_profiles.hall_of_fame),
       policy_version = CASE WHEN $2 THEN $4 ELSE bounty_profiles.policy_version END,
       opted_in_at = CASE WHEN $2 AND NOT bounty_profiles.opted_in THEN now() WHEN $2 THEN bounty_profiles.opted_in_at ELSE NULL END,
       updated_at = now()`,
    [wallet.toLowerCase(), p.optedIn, p.hallOfFame ?? null, BOUNTY_POLICY_VERSION],
  );
  return getBountyProfile(pool, wallet);
}

export type SubmitResult = { status: "submitted"; reportId: string } | { status: "refused"; reason: string };

export async function submitReport(pool: Pool, reporter: string, input: ReportInput): Promise<SubmitResult> {
  const wallet = reporter.toLowerCase();
  const profile = await getBountyProfile(pool, wallet);
  if (!profile.optedIn) return { status: "refused", reason: "opt in to the bug bounty on your profile first" };
  const clean = cleanReport(input);
  if (typeof clean === "string") return { status: "refused", reason: clean };
  const today = await pool.query<{ n: string }>(
    `SELECT count(*) AS n FROM bounty_reports WHERE reporter = $1 AND created_at > now() - interval '24 hours'`,
    [wallet],
  );
  if (Number(today.rows[0]?.n ?? 0) >= REPORTS_PER_DAY) return { status: "refused", reason: `at most ${REPORTS_PER_DAY} reports a day` };
  const id = randomUUID();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query(
      `INSERT INTO bounty_reports (id, reporter, title, component, severity_claimed, description, steps, impact, attachments)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [id, wallet, clean.title, clean.component, clean.severity, clean.description, clean.steps, clean.impact, JSON.stringify(clean.attachments)],
    );
    await c.query(`INSERT INTO bounty_events (report_id, actor, action, to_status) VALUES ($1, $2, 'submit', 'submitted')`, [id, wallet]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return { status: "submitted", reportId: id };
}

export interface ReportRow extends CleanReport {
  id: string;
  reporter: string;
  status: BountyStatus;
  severityFinal: Severity | null;
  rewardGamBits: number;
  duplicateOf: string | null;
  createdAt: string;
  updatedAt: string;
}

function mapReport(r: Record<string, unknown>): ReportRow {
  return {
    id: String(r.id),
    reporter: String(r.reporter),
    title: String(r.title),
    component: r.component as ReportRow["component"],
    severity: r.severity_claimed as Severity,
    description: String(r.description),
    steps: (r.steps as string | null) ?? null,
    impact: (r.impact as string | null) ?? null,
    attachments: Array.isArray(r.attachments) ? (r.attachments as string[]) : [],
    status: r.status as BountyStatus,
    severityFinal: (r.severity_final as Severity | null) ?? null,
    rewardGamBits: Number(r.reward_gambits ?? 0),
    duplicateOf: (r.duplicate_of as string | null) ?? null,
    createdAt: new Date(r.created_at as string).toISOString(),
    updatedAt: new Date(r.updated_at as string).toISOString(),
  };
}

export async function myReports(pool: Pool, reporter: string): Promise<ReportRow[]> {
  const { rows } = await pool.query(`SELECT * FROM bounty_reports WHERE reporter = $1 ORDER BY created_at DESC LIMIT 100`, [reporter.toLowerCase()]);
  return rows.map(mapReport);
}

export async function triageQueue(pool: Pool, status: BountyStatus | "open" = "open"): Promise<ReportRow[]> {
  const { rows } =
    status === "open"
      ? await pool.query(`SELECT * FROM bounty_reports WHERE status IN ('submitted', 'triaged', 'accepted', 'fixed') ORDER BY created_at ASC LIMIT 200`)
      : await pool.query(`SELECT * FROM bounty_reports WHERE status = $1 ORDER BY created_at DESC LIMIT 200`, [status]);
  return rows.map(mapReport);
}

export interface TriageAction {
  to: BountyStatus;
  severityFinal?: Severity;
  rewardGamBits?: number;
  duplicateOf?: string;
  note?: string;
}

export type TriageResult = { status: "ok"; report: ReportRow } | { status: "refused"; reason: string } | { status: "not-found" };

/** Move a report through the state machine. "rewarded" pays GamBits from the vault in the same transaction. */
export async function triage(pool: Pool, reportId: string, actor: string, a: TriageAction): Promise<TriageResult> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const { rows } = await c.query(`SELECT * FROM bounty_reports WHERE id = $1 FOR UPDATE`, [reportId]);
    if (!rows[0]) {
      await c.query("ROLLBACK");
      return { status: "not-found" };
    }
    const r = mapReport(rows[0]);
    if (!canTransition(r.status, a.to)) {
      await c.query("ROLLBACK");
      return { status: "refused", reason: `a ${r.status} report cannot become ${a.to}` };
    }
    const severity = a.severityFinal ?? r.severityFinal ?? null;
    if ((a.to === "accepted" || a.to === "rewarded") && !severity) {
      await c.query("ROLLBACK");
      return { status: "refused", reason: "set the final severity first" };
    }
    if (a.to === "duplicate") {
      if (!a.duplicateOf || a.duplicateOf === reportId) {
        await c.query("ROLLBACK");
        return { status: "refused", reason: "name the original report" };
      }
      const orig = await c.query(`SELECT 1 FROM bounty_reports WHERE id = $1`, [a.duplicateOf]);
      if ((orig.rowCount ?? 0) === 0) {
        await c.query("ROLLBACK");
        return { status: "refused", reason: "the original report does not exist" };
      }
    }
    let entryUid: string | null = null;
    let reward = 0;
    if (a.to === "rewarded") {
      reward = Number(a.rewardGamBits ?? 0);
      const problem = rewardProblem(severity as Severity, reward);
      if (problem) {
        await c.query("ROLLBACK");
        return { status: "refused", reason: problem };
      }
      entryUid = (await postBountyReward(c, { wallet: r.reporter, gamBits: reward, reportId })).entryUid;
    }
    await c.query(
      `UPDATE bounty_reports SET status = $2, severity_final = coalesce($3, severity_final), duplicate_of = coalesce($4, duplicate_of),
              reward_gambits = CASE WHEN $2 = 'rewarded' THEN $5 ELSE reward_gambits END,
              entry_uid = coalesce($6, entry_uid), updated_at = now()
        WHERE id = $1`,
      [reportId, a.to, a.severityFinal ?? null, a.duplicateOf ?? null, reward, entryUid],
    );
    await c.query(
      `INSERT INTO bounty_events (report_id, actor, action, from_status, to_status, note) VALUES ($1, $2, 'triage', $3, $4, $5)`,
      [reportId, actor, r.status, a.to, a.note?.slice(0, 2000) ?? null],
    );
    const after = await c.query(`SELECT * FROM bounty_reports WHERE id = $1`, [reportId]);
    await c.query("COMMIT");
    return { status: "ok", report: mapReport(after.rows[0]) };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** The public hall of fame: opted-in reporters who chose to be listed, with their rewarded count. Wallets shortened. */
export async function hallOfFame(pool: Pool): Promise<Array<{ who: string; rewarded: number }>> {
  const { rows } = await pool.query(
    `SELECT p.wallet, count(r.id) AS n FROM bounty_profiles p JOIN bounty_reports r ON r.reporter = p.wallet AND r.status = 'rewarded'
      WHERE p.hall_of_fame GROUP BY p.wallet ORDER BY n DESC LIMIT 50`,
  );
  return rows.map((r) => ({ who: `${String(r.wallet).slice(0, 6)}…${String(r.wallet).slice(-4)}`, rewarded: Number(r.n) }));
}
