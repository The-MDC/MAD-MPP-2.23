/**
 * The GamBits economy against Postgres (sql/0031_gambits_economy.sql). Server only.
 *
 * One rule above all: GamBits move ONLY by `post()`, a double-entry journal entry between the reserve vault and a
 * profile's wallet, inside a transaction, under one advisory lock so the hash chain stays linear. Consequences:
 *   - vault + every wallet = 10,000,000,000 at every commit (the genesis entry is the only one with no debit side);
 *   - no wallet can go below zero (a CHECK, and the debit UPDATE's own predicate);
 *   - no wallet-to-wallet entry can exist (a CHECK): GamBits are not transferable;
 *   - every balance change is an entry with a hash that chains to the one before (vault-crypto.ts).
 * Without GAMBITS_VAULT_KEY nothing here writes (fails closed). GAMBITS_KILL=true stops every write at once.
 */
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { mintSwapWithin } from "@/lib/madx-web2";
import { tierFor } from "@/lib/brand-symbols";
import type { TierId } from "@/lib/brand-symbols";
import {
  ALL_TIERS,
  COOLING_DAYS,
  GAMBITS_RESERVE,
  VAULT_ACCOUNT,
  allowedCountries,
  disclaimerHash,
  monthKey,
  purchaseProblem,
  purchaseQuote,
  swapQuote,
  walletAccount,
  PURCHASE_DISCLAIMER_VERSION,
  type PurchaseProblem,
  type SwapProblem,
} from "@/lib/gambits/economy";
import { EARN_RULES, amountFor, earnable, type EarnRefusal, type EarnRuleId } from "@/lib/gambits/earn-rules";
import { GENESIS_PREV_HASH, chainHash, decryptMemo, encryptMemo, vaultKey } from "@/lib/gambits/vault-crypto";

type Q = Pool | PoolClient;
type Env = Record<string, string | undefined>;

export const killSwitch = (env: Env = process.env) => env.GAMBITS_KILL === "true";

const utcDayStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

async function withTx<T>(pool: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/* ── Settings ──────────────────────────────────────────────────────────────────────────────────────────────── */

export interface GamBitsSettings {
  earningEnabled: boolean;
  purchasesEnabled: boolean;
  purchaseTiers: string[];
  swapsEnabled: boolean;
  madxUsdPrice: number | null;
  madxPriceSetAt: Date | null;
  dailyBudget: number;
  updatedBy: string | null;
  updatedAt: Date | null;
}

export async function readSettings(q: Q): Promise<GamBitsSettings> {
  const { rows } = await q.query(`SELECT * FROM gambits_settings WHERE id = 1`);
  const r = rows[0] ?? {};
  return {
    earningEnabled: !!r.earning_enabled,
    purchasesEnabled: !!r.purchases_enabled,
    purchaseTiers: Array.isArray(r.purchase_tiers) ? r.purchase_tiers : [],
    swapsEnabled: !!r.swaps_enabled,
    madxUsdPrice: r.madx_usd_price === null || r.madx_usd_price === undefined ? null : Number(r.madx_usd_price),
    madxPriceSetAt: r.madx_price_set_at ? new Date(r.madx_price_set_at) : null,
    dailyBudget: Number(r.daily_budget ?? 0),
    updatedBy: r.updated_by ?? null,
    updatedAt: r.updated_at ? new Date(r.updated_at) : null,
  };
}

export interface SettingsPatch {
  earningEnabled?: boolean;
  purchasesEnabled?: boolean;
  purchaseTiers?: string[];
  swapsEnabled?: boolean;
  madxUsdPrice?: number | null;
  dailyBudget?: number;
}

export function settingsPatchProblem(p: SettingsPatch): string | null {
  for (const k of ["earningEnabled", "purchasesEnabled", "swapsEnabled"] as const) {
    if (p[k] !== undefined && typeof p[k] !== "boolean") return `${k} must be true or false`;
  }
  if (p.purchaseTiers !== undefined) {
    if (!Array.isArray(p.purchaseTiers) || p.purchaseTiers.some((t) => !ALL_TIERS.includes(t as TierId))) {
      return `purchaseTiers must be drawn from ${ALL_TIERS.join(", ")}`;
    }
  }
  if (p.madxUsdPrice !== undefined && p.madxUsdPrice !== null && !(typeof p.madxUsdPrice === "number" && p.madxUsdPrice > 0 && p.madxUsdPrice < 1e9)) {
    return "madxUsdPrice must be a positive number of dollars";
  }
  if (p.dailyBudget !== undefined && !(Number.isSafeInteger(p.dailyBudget) && p.dailyBudget >= 0 && p.dailyBudget <= GAMBITS_RESERVE)) {
    return "dailyBudget must be a whole number of GamBits, at most the reserve";
  }
  return null;
}

export async function updateSettings(pool: Pool, patch: SettingsPatch, actor: string): Promise<GamBitsSettings> {
  return withTx(pool, async (c) => {
    await c.query(`SELECT 1 FROM gambits_settings WHERE id = 1 FOR UPDATE`);
    const sets: string[] = [];
    const vals: unknown[] = [];
    const add = (col: string, v: unknown) => {
      vals.push(v);
      sets.push(`${col} = $${vals.length}`);
    };
    if (patch.earningEnabled !== undefined) add("earning_enabled", patch.earningEnabled);
    if (patch.purchasesEnabled !== undefined) add("purchases_enabled", patch.purchasesEnabled);
    if (patch.purchaseTiers !== undefined) add("purchase_tiers", patch.purchaseTiers);
    if (patch.swapsEnabled !== undefined) add("swaps_enabled", patch.swapsEnabled);
    if (patch.madxUsdPrice !== undefined) {
      add("madx_usd_price", patch.madxUsdPrice);
      sets.push(`madx_price_set_at = ${patch.madxUsdPrice === null ? "NULL" : "now()"}`);
    }
    if (patch.dailyBudget !== undefined) add("daily_budget", patch.dailyBudget);
    add("updated_by", actor);
    sets.push("updated_at = now()");
    await c.query(`UPDATE gambits_settings SET ${sets.join(", ")} WHERE id = 1`, vals);
    await c.query(`INSERT INTO gambits_admin_events (actor, action, detail) VALUES ($1, 'settings', $2::jsonb)`, [actor, JSON.stringify(patch)]);
    return readSettings(c);
  });
}

/* ── The journal ──────────────────────────────────────────────────────────────────────────────────────────── */

export class GamBitsError extends Error {
  constructor(public readonly code: "insufficient" | "vault-locked" | "no-genesis") {
    super(code);
  }
}

interface PostInput {
  debit: string;
  credit: string;
  amount: number;
  kind: "genesis" | "earn" | "purchase" | "bounty" | "swap" | "reversal" | "adjust";
  rule?: string | null;
  ref?: string | null;
  settlesAt?: Date | null;
  memo?: string | null;
}

export interface PostedEntry {
  id: number;
  entryUid: string;
  chainHash: string;
}

async function ensureAccount(c: PoolClient, id: string): Promise<void> {
  const kind = id === VAULT_ACCOUNT ? "vault" : "wallet";
  const wallet = kind === "wallet" ? id.slice("wallet:".length) : null;
  await c.query(`INSERT INTO gambits_accounts (id, kind, wallet) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`, [id, kind, wallet]);
}

/** The only way GamBits move. Call inside a transaction. */
async function post(c: PoolClient, key: string, e: PostInput): Promise<PostedEntry> {
  if (!Number.isSafeInteger(e.amount) || e.amount <= 0) throw new Error("journal amount must be a positive whole number");
  await c.query(`SELECT pg_advisory_xact_lock(hashtext('gambits-journal'))`);
  const last = await c.query<{ chain_hash: string }>(`SELECT chain_hash FROM gambits_journal ORDER BY id DESC LIMIT 1`);
  const prev = last.rows[0]?.chain_hash ?? GENESIS_PREV_HASH;

  if (e.debit !== "genesis") {
    const d = await c.query(
      `UPDATE gambits_accounts SET balance = balance - $2, updated_at = now() WHERE id = $1 AND balance >= $2 RETURNING id`,
      [e.debit, e.amount],
    );
    if ((d.rowCount ?? 0) === 0) throw new GamBitsError("insufficient");
  }
  await ensureAccount(c, e.credit);
  await c.query(`UPDATE gambits_accounts SET balance = balance + $2, updated_at = now() WHERE id = $1`, [e.credit, e.amount]);

  const entryUid = randomUUID();
  const createdAt = new Date().toISOString();
  const entry = {
    entryUid,
    debitAccount: e.debit,
    creditAccount: e.credit,
    amount: e.amount,
    kind: e.kind,
    rule: e.rule ?? null,
    ref: e.ref ?? null,
    createdAt,
  };
  const hash = chainHash(key, prev, entry);
  const { rows } = await c.query<{ id: string }>(
    `INSERT INTO gambits_journal (entry_uid, debit_account, credit_account, amount, kind, rule, ref, settles_at, memo_enc, prev_hash, chain_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
    [entryUid, e.debit, e.credit, e.amount, e.kind, entry.rule, entry.ref, e.settlesAt ?? null, e.memo ? encryptMemo(key, e.memo) : null, prev, hash, createdAt],
  );
  return { id: Number(rows[0].id), entryUid, chainHash: hash };
}

/** Fund the vault once: the genesis entry credits it the whole 10,000,000,000. Idempotent. */
export async function ensureGenesis(c: PoolClient, key: string): Promise<void> {
  const done = await c.query(`SELECT 1 FROM gambits_journal WHERE kind = 'genesis' LIMIT 1`);
  if ((done.rowCount ?? 0) > 0) return;
  await c.query(`SELECT pg_advisory_xact_lock(hashtext('gambits-genesis'))`);
  const again = await c.query(`SELECT 1 FROM gambits_journal WHERE kind = 'genesis' LIMIT 1`);
  if ((again.rowCount ?? 0) > 0) return;
  await ensureAccount(c, VAULT_ACCOUNT);
  await post(c, key, { debit: "genesis", credit: VAULT_ACCOUNT, amount: GAMBITS_RESERVE, kind: "genesis", memo: "Reserve funded: 10,000,000,000 GamBits" });
}

/* ── Earning ──────────────────────────────────────────────────────────────────────────────────────────────── */

export type EarnResult =
  | { status: "credited"; credit: number; entryUid: string }
  | { status: "duplicate" }
  | { status: "refused"; reason: EarnRefusal | "vault-locked" | "killed" };

export interface EarnInput {
  wallet: string;
  rule: EarnRuleId;
  /** Unique per credit, e.g. a run id, a day, or "once". */
  idemKey: string;
  /** For computed rules: the inputs (score, calibration earn). Fixed rules ignore it. */
  score?: number;
  calibrationEarn?: number;
  /** For computed rules only: an amount the caller already derived (pinball's paid-clock share). Fixed rules ignore it. */
  amount?: number;
  memo?: string;
  now?: Date;
}

/** Credit an activity from the vault, under every cap. Never throws for a refusal; returns why. */
export async function earn(pool: Pool, i: EarnInput, env: Env = process.env): Promise<EarnResult> {
  if (killSwitch(env)) return { status: "refused", reason: "killed" };
  const key = vaultKey(env);
  if (!key) return { status: "refused", reason: "vault-locked" };
  const wallet = i.wallet.trim().toLowerCase();
  const now = i.now ?? new Date();
  const dayStart = utcDayStart(now);
  return withTx(pool, async (c) => {
    // Serialise this profile's credits so two concurrent events cannot both pass a cap.
    await c.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`gambits-earn:${wallet}`]);
    const seen = await c.query(`SELECT 1 FROM gambits_earn_events WHERE wallet = $1 AND rule = $2 AND idem_key = $3`, [wallet, i.rule, i.idemKey]);
    if ((seen.rowCount ?? 0) > 0) return { status: "duplicate" as const };

    const settings = await readSettings(c);
    const cappedRules = (Object.keys(EARN_RULES) as EarnRuleId[]).filter((r) => EARN_RULES[r].capped);
    const [ruleCount, capped, spent] = await Promise.all([
      c.query<{ n: string }>(
        `SELECT count(*) AS n FROM gambits_earn_events WHERE wallet = $1 AND rule = $2 AND amount > 0 AND created_at >= $3`,
        [wallet, i.rule, dayStart],
      ),
      c.query<{ s: string }>(
        `SELECT coalesce(sum(amount), 0) AS s FROM gambits_earn_events WHERE wallet = $1 AND rule = ANY($2::text[]) AND created_at >= $3`,
        [wallet, cappedRules, dayStart],
      ),
      c.query<{ s: string }>(
        `SELECT coalesce(sum(amount), 0) AS s FROM gambits_journal WHERE debit_account = $1 AND kind = 'earn' AND created_at >= $2`,
        [VAULT_ACCOUNT, dayStart.toISOString()],
      ),
    ]);
    const wanted = EARN_RULES[i.rule].amount === null && i.amount !== undefined ? i.amount : amountFor(i.rule, { score: i.score, calibrationEarn: i.calibrationEarn });
    const decision = earnable(i.rule, wanted, {
      ruleCountToday: Number(ruleCount.rows[0]?.n ?? 0),
      cappedToday: Number(capped.rows[0]?.s ?? 0),
      budgetLeft: settings.dailyBudget - Number(spent.rows[0]?.s ?? 0),
      earningEnabled: settings.earningEnabled,
    });
    if ("refused" in decision) return { status: "refused" as const, reason: decision.refused };

    await ensureGenesis(c, key);
    const posted = await post(c, key, {
      debit: VAULT_ACCOUNT,
      credit: walletAccount(wallet),
      amount: decision.credit,
      kind: "earn",
      rule: i.rule,
      ref: i.idemKey,
      settlesAt: addDays(now, COOLING_DAYS),
      memo: i.memo ?? EARN_RULES[i.rule].label,
    });
    await c.query(`INSERT INTO gambits_earn_events (wallet, rule, idem_key, amount, entry_uid) VALUES ($1, $2, $3, $4, $5)`, [
      wallet,
      i.rule,
      i.idemKey,
      decision.credit,
      posted.entryUid,
    ]);
    return { status: "credited" as const, credit: decision.credit, entryUid: posted.entryUid };
  });
}

/** Fire-and-forget earning for request handlers: an earn problem must never fail the action that caused it. */
export function earnQuietly(pool: Pool, i: EarnInput): void {
  earn(pool, i).catch((e) => console.error(`gambits earn (${i.rule}) failed:`, e));
}

/* ── Wallets: the per-profile counter, traceable entry by entry ───────────────────────────────────────────── */

export interface JournalLine {
  id: number;
  entryUid: string;
  kind: string;
  rule: string | null;
  ref: string | null;
  /** Positive into the wallet, negative out of it. */
  amount: number;
  createdAt: string;
  settlesAt: string | null;
  chainHash: string;
}

export interface WalletSummary {
  wallet: string;
  balance: number;
  pending: number;
  settled: number;
  usdValue: number;
  journal: JournalLine[];
}

export async function walletSummary(q: Q, wallet: string, limit = 50): Promise<WalletSummary> {
  const w = wallet.trim().toLowerCase();
  const acct = walletAccount(w);
  const [bal, pend, lines] = await Promise.all([
    q.query<{ balance: string }>(`SELECT balance FROM gambits_accounts WHERE id = $1`, [acct]),
    q.query<{ s: string }>(`SELECT coalesce(sum(amount), 0) AS s FROM gambits_journal WHERE credit_account = $1 AND settles_at > now()`, [acct]),
    q.query(
      `SELECT id, entry_uid, kind, rule, ref, amount, debit_account, created_at, settles_at, chain_hash
         FROM gambits_journal WHERE credit_account = $1 OR debit_account = $1 ORDER BY id DESC LIMIT $2`,
      [acct, Math.min(200, Math.max(1, limit))],
    ),
  ]);
  const balance = Number(bal.rows[0]?.balance ?? 0);
  const pending = Math.min(balance, Number(pend.rows[0]?.s ?? 0));
  return {
    wallet: w,
    balance,
    pending,
    settled: balance - pending,
    usdValue: balance / 10_000,
    journal: lines.rows.map((r) => ({
      id: Number(r.id),
      entryUid: r.entry_uid,
      kind: r.kind,
      rule: r.rule,
      ref: r.ref,
      amount: r.debit_account === acct ? -Number(r.amount) : Number(r.amount),
      createdAt: new Date(r.created_at).toISOString(),
      settlesAt: r.settles_at ? new Date(r.settles_at).toISOString() : null,
      chainHash: r.chain_hash,
    })),
  };
}

/* ── Swap: GamBits back to the vault, $MADx out through the one ledger ────────────────────────────────────── */

export type SwapResult =
  | { status: "swapped"; gamBits: number; madx: number; usd: number; entryUid: string }
  | { status: "refused"; reason: SwapProblem | "swaps-off" | "not-enough-settled" | "madx-cap-reached" | "vault-locked" | "killed" };

export async function swapToMadx(pool: Pool, i: { wallet: string; gamBits: number; now?: Date }, env: Env = process.env): Promise<SwapResult> {
  if (killSwitch(env)) return { status: "refused", reason: "killed" };
  const key = vaultKey(env);
  if (!key) return { status: "refused", reason: "vault-locked" };
  const wallet = i.wallet.trim().toLowerCase();
  const acct = walletAccount(wallet);
  const settings = await readSettings(pool);
  if (!settings.swapsEnabled) return { status: "refused", reason: "swaps-off" };
  const q = swapQuote(i.gamBits, settings.madxUsdPrice, settings.madxPriceSetAt, i.now);
  if (typeof q === "string") return { status: "refused", reason: q };

  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`gambits-earn:${wallet}`]);
    // Lock order everywhere: the profile's lock, then the journal lock, then account rows. Taking the row first
    // here would deadlock against a bounty payout that holds the journal lock and waits for this row.
    await c.query(`SELECT pg_advisory_xact_lock(hashtext('gambits-journal'))`);
    const bal = await c.query<{ balance: string }>(`SELECT balance FROM gambits_accounts WHERE id = $1 FOR UPDATE`, [acct]);
    const pend = await c.query<{ s: string }>(`SELECT coalesce(sum(amount), 0) AS s FROM gambits_journal WHERE credit_account = $1 AND settles_at > now()`, [acct]);
    const balance = Number(bal.rows[0]?.balance ?? 0);
    const settled = balance - Math.min(balance, Number(pend.rows[0]?.s ?? 0));
    if (settled < q.gamBits) {
      await c.query("ROLLBACK");
      return { status: "refused", reason: "not-enough-settled" };
    }
    const swapId = randomUUID();
    const posted = await post(c, key, {
      debit: acct,
      credit: VAULT_ACCOUNT,
      amount: q.gamBits,
      kind: "swap",
      ref: swapId,
      memo: `Swapped for ${q.madx} $MADx at $${q.madxUsdPrice} a $MADx`,
    });
    const minted = await mintSwapWithin(c, wallet, q.madx, `GamBits swap ${swapId}: ${q.gamBits} GamBits = $${q.usd}`);
    if (!minted) {
      await c.query("ROLLBACK");
      return { status: "refused", reason: "madx-cap-reached" };
    }
    await c.query("COMMIT");
    return { status: "swapped", gamBits: q.gamBits, madx: q.madx, usd: q.usd, entryUid: posted.entryUid };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/* ── Tier of a profile (for purchase eligibility) ─────────────────────────────────────────────────────────── */

/** The profile's tier from what the database knows: tractioned markets, Golden Hand or Mythic cards. */
export async function profileTier(q: Q, wallet: string): Promise<TierId> {
  const w = wallet.trim().toLowerCase();
  const [markets, vip] = await Promise.all([
    q.query<{ n: string }>(`SELECT count(*) AS n FROM markets WHERE lower(creator_wallet) = $1 AND coalesce(volume, 0) > 0`, [w]).catch(() => ({ rows: [{ n: "0" }] })),
    q.query(`SELECT 1 FROM cards WHERE lower(wallet_address) = $1 AND rarity IN ('Golden Hand', 'Mythic') LIMIT 1`, [w]).catch(() => ({ rowCount: 0 })),
  ]);
  return tierFor({
    tractionedMarkets: Number(markets.rows[0]?.n ?? 0),
    followers: 0, // no follower graph yet: the CR8TR rung cannot be reached until one exists
    isVip: ((vip as { rowCount?: number | null }).rowCount ?? 0) > 0,
    hasVipSeat: false, // no seat registry yet
  }).id as TierId;
}

/* ── Purchases ────────────────────────────────────────────────────────────────────────────────────────────── */

export interface PurchaseRow {
  id: string;
  usdCents: number;
  faceGamBits: number;
  creditedGamBits: number;
  status: string;
  createdAt: string;
  creditedAt: string | null;
}

const PENDING_TTL = "24 hours";

export async function monthUsage(q: Q, wallet: string, month = monthKey()): Promise<{ count: number; usdCents: number }> {
  const { rows } = await q.query<{ n: string; s: string }>(
    `SELECT count(*) AS n, coalesce(sum(usd_cents), 0) AS s FROM gambits_purchases
      WHERE wallet = $1 AND month_key = $2
        AND (status = 'credited' OR (status = 'pending' AND created_at > now() - interval '${PENDING_TTL}'))`,
    [wallet.trim().toLowerCase(), month],
  );
  return { count: Number(rows[0]?.n ?? 0), usdCents: Number(rows[0]?.s ?? 0) };
}

export async function listPurchases(q: Q, wallet: string): Promise<PurchaseRow[]> {
  const { rows } = await q.query(
    `SELECT id, usd_cents, face_gambits, credited_gambits, status, created_at, credited_at FROM gambits_purchases WHERE wallet = $1 ORDER BY created_at DESC LIMIT 50`,
    [wallet.trim().toLowerCase()],
  );
  return rows.map((r) => ({
    id: r.id,
    usdCents: r.usd_cents,
    faceGamBits: Number(r.face_gambits),
    creditedGamBits: Number(r.credited_gambits),
    status: r.status,
    createdAt: new Date(r.created_at).toISOString(),
    creditedAt: r.credited_at ? new Date(r.credited_at).toISOString() : null,
  }));
}

export type CreatePurchaseResult =
  | { status: "created"; purchaseId: string; usdCents: number; faceGamBits: number; creditedGamBits: number }
  | { status: "refused"; reason: PurchaseProblem | "killed" };

export async function createPurchase(
  pool: Pool,
  i: { wallet: string; usdCents: number; country: string | null; accepted: { version: unknown; hash: unknown } },
  env: Env = process.env,
): Promise<CreatePurchaseResult> {
  if (killSwitch(env)) return { status: "refused", reason: "killed" };
  const wallet = i.wallet.trim().toLowerCase();
  return withTx(pool, async (c) => {
    await c.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`gambits-purchase:${wallet}`]);
    const [settings, tier, usage] = await Promise.all([readSettings(c), profileTier(c, wallet), monthUsage(c, wallet)]);
    const problem = purchaseProblem({
      usdCents: i.usdCents,
      purchasesEnabled: settings.purchasesEnabled,
      enabledTiers: settings.purchaseTiers,
      tier,
      country: i.country,
      allowedCountries: allowedCountries(env),
      disclaimerAccepted: i.accepted,
      monthCount: usage.count,
      monthUsdCents: usage.usdCents,
    });
    if (problem) return { status: "refused" as const, reason: problem };
    const q = purchaseQuote(i.usdCents);
    const id = randomUUID();
    await c.query(
      `INSERT INTO gambits_purchases (id, wallet, usd_cents, face_gambits, credited_gambits, tier, country, disclaimer_version,
                                      disclaimer_hash, disclaimer_accepted_at, month_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), $10)`,
      [id, wallet, q.usdCents, q.faceGamBits, q.creditedGamBits, tier, i.country, PURCHASE_DISCLAIMER_VERSION, disclaimerHash(), monthKey()],
    );
    return { status: "created" as const, purchaseId: id, usdCents: q.usdCents, faceGamBits: q.faceGamBits, creditedGamBits: q.creditedGamBits };
  });
}

export type ConfirmResult =
  | { status: "credited"; credited: number; entryUid: string }
  | { status: "already"; purchaseStatus: string }
  | { status: "not-found" }
  | { status: "refused"; reason: "vault-locked" | "killed" | "expired" };

/** Payment confirmed (a signed provider webhook or an admin): credit the purchase from the vault, once. */
export async function confirmPurchase(
  pool: Pool,
  i: { purchaseId: string; provider: string; providerRef: string; now?: Date },
  env: Env = process.env,
): Promise<ConfirmResult> {
  if (killSwitch(env)) return { status: "refused", reason: "killed" };
  const key = vaultKey(env);
  if (!key) return { status: "refused", reason: "vault-locked" };
  const now = i.now ?? new Date();
  return withTx(pool, async (c) => {
    const { rows } = await c.query(`SELECT * FROM gambits_purchases WHERE id = $1 FOR UPDATE`, [i.purchaseId]);
    const p = rows[0];
    if (!p) return { status: "not-found" as const };
    if (p.status !== "pending") return { status: "already" as const, purchaseStatus: p.status };
    if (now.getTime() - new Date(p.created_at).getTime() > 7 * 86_400_000) return { status: "refused" as const, reason: "expired" as const };
    await ensureGenesis(c, key);
    const posted = await post(c, key, {
      debit: VAULT_ACCOUNT,
      credit: walletAccount(p.wallet),
      amount: Number(p.credited_gambits),
      kind: "purchase",
      ref: p.id,
      settlesAt: addDays(now, COOLING_DAYS),
      memo: `Purchase ${p.id}: $${p.usd_cents / 100} via ${i.provider} (${i.providerRef}); credited at 50% of face`,
    });
    await c.query(
      `UPDATE gambits_purchases SET status = 'credited', credited_at = now(), provider = $2, provider_ref = $3, entry_uid = $4 WHERE id = $1`,
      [p.id, i.provider, i.providerRef, posted.entryUid],
    );
    return { status: "credited" as const, credited: Number(p.credited_gambits), entryUid: posted.entryUid };
  });
}

export async function closePurchase(pool: Pool, purchaseId: string, to: "failed" | "cancelled", actor: string): Promise<boolean> {
  const r = await pool.query(`UPDATE gambits_purchases SET status = $2 WHERE id = $1 AND status = 'pending' RETURNING id`, [purchaseId, to]);
  if ((r.rowCount ?? 0) > 0) {
    await pool.query(`INSERT INTO gambits_admin_events (actor, action, detail) VALUES ($1, 'purchase-close', $2::jsonb)`, [actor, JSON.stringify({ purchaseId, to })]);
    return true;
  }
  return false;
}

/* ── Presence (time on platform), daily login and referrals ───────────────────────────────────────────────── */

export const PRESENCE_MIN_GAP_S = 55;
export const REFERRAL_QUALIFY_MINUTES = 60;

export async function presenceBeat(pool: Pool, walletIn: string, now = new Date()): Promise<{ counted: boolean; minutesToday: number }> {
  const wallet = walletIn.trim().toLowerCase();
  const day = now.toISOString().slice(0, 10);
  const beat = await withTx(pool, async (c) => {
    await c.query(`INSERT INTO gambits_presence (wallet, day) VALUES ($1, $2) ON CONFLICT (wallet, day) DO NOTHING`, [wallet, day]);
    const { rows } = await c.query(`SELECT active_minutes, last_beat_at FROM gambits_presence WHERE wallet = $1 AND day = $2 FOR UPDATE`, [wallet, day]);
    const last = rows[0]?.last_beat_at ? new Date(rows[0].last_beat_at) : null;
    const minutes = Number(rows[0]?.active_minutes ?? 0);
    if (last && now.getTime() - last.getTime() < PRESENCE_MIN_GAP_S * 1000) return { counted: false, minutesToday: minutes };
    await c.query(`UPDATE gambits_presence SET active_minutes = active_minutes + 1, last_beat_at = $3 WHERE wallet = $1 AND day = $2`, [wallet, day, now]);
    return { counted: true, minutesToday: minutes + 1 };
  });
  if (!beat.counted) return beat;

  if (beat.minutesToday === 1) await earn(pool, { wallet, rule: "daily_login", idemKey: day, now });
  await earn(pool, { wallet, rule: "presence_minute", idemKey: `${day}:${beat.minutesToday}`, now });

  // A referee who has now been verifiably active for an hour qualifies their referrer, once.
  const ref = await pool.query(`SELECT referrer FROM gambits_referrals WHERE referee = $1 AND qualified_at IS NULL`, [wallet]);
  if (ref.rows[0]) {
    const total = await pool.query<{ m: string }>(`SELECT coalesce(sum(active_minutes), 0) AS m FROM gambits_presence WHERE wallet = $1`, [wallet]);
    if (Number(total.rows[0]?.m ?? 0) >= REFERRAL_QUALIFY_MINUTES) {
      const marked = await pool.query(`UPDATE gambits_referrals SET qualified_at = now() WHERE referee = $1 AND qualified_at IS NULL RETURNING referrer`, [wallet]);
      if (marked.rows[0]) await earn(pool, { wallet: marked.rows[0].referrer, rule: "referral_qualified", idemKey: wallet, now });
    }
  }
  return beat;
}

export type ReferralResult = "recorded" | "already-referred" | "self" | "too-late" | "unknown-referrer";

/** A new profile names who referred it, within 24 hours of first signing in. One referrer, ever. */
export async function claimReferral(pool: Pool, refereeIn: string, referrerIn: string): Promise<ReferralResult> {
  const referee = refereeIn.trim().toLowerCase();
  const referrer = referrerIn.trim().toLowerCase();
  if (referee === referrer) return "self";
  const seen = await pool.query(`SELECT first_seen FROM customer_accounts WHERE lower(wallet_address) = $1`, [referee]);
  const first = seen.rows[0]?.first_seen ? new Date(seen.rows[0].first_seen) : null;
  if (!first || Date.now() - first.getTime() > 86_400_000) return "too-late";
  const known = await pool.query(`SELECT 1 FROM customer_accounts WHERE lower(wallet_address) = $1`, [referrer]);
  if ((known.rowCount ?? 0) === 0) return "unknown-referrer";
  const r = await pool.query(`INSERT INTO gambits_referrals (referee, referrer) VALUES ($1, $2) ON CONFLICT (referee) DO NOTHING RETURNING referee`, [referee, referrer]);
  return (r.rowCount ?? 0) > 0 ? "recorded" : "already-referred";
}

/* ── The vault, for the admin suite only ──────────────────────────────────────────────────────────────────── */

export interface VaultSummary {
  funded: boolean;
  vaultBalance: number;
  walletsTotal: number;
  wallets: number;
  /** vault + wallets === 10,000,000,000, checked in the database. */
  conserved: boolean;
  entries: number;
  /** Index of the first broken hash, or null when the whole chain verifies. */
  chainBreakAt: number | null;
  recent: Array<{ id: number; kind: string; rule: string | null; amount: number; debit: string; credit: string; createdAt: string; memo: string | null }>;
}

export async function vaultSummary(pool: Pool, env: Env = process.env): Promise<VaultSummary | { status: "vault-locked" }> {
  const key = vaultKey(env);
  if (!key) return { status: "vault-locked" };
  const [acc, cnt, recent] = await Promise.all([
    pool.query<{ v: string | null; w: string | null; n: string }>(
      `SELECT (SELECT balance FROM gambits_accounts WHERE id = $1) AS v,
              (SELECT coalesce(sum(balance), 0) FROM gambits_accounts WHERE kind = 'wallet') AS w,
              (SELECT count(*) FROM gambits_accounts WHERE kind = 'wallet') AS n`,
      [VAULT_ACCOUNT],
    ),
    pool.query<{ n: string }>(`SELECT count(*) AS n FROM gambits_journal`),
    pool.query(`SELECT id, kind, rule, amount, debit_account, credit_account, created_at, memo_enc FROM gambits_journal ORDER BY id DESC LIMIT 25`),
  ]);
  // Verify the whole chain in pages, oldest first, carrying the last hash across pages.
  let chainBreakAt: number | null = null;
  let prev = GENESIS_PREV_HASH;
  let index = 0;
  for (let offset = 0; chainBreakAt === null; ) {
    const page = await pool.query(
      `SELECT entry_uid, debit_account, credit_account, amount, kind, rule, ref, created_at, prev_hash, chain_hash
         FROM gambits_journal ORDER BY id ASC LIMIT 5000 OFFSET $1`,
      [offset],
    );
    if (page.rows.length === 0) break;
    for (const r of page.rows) {
      const entry = {
        entryUid: r.entry_uid,
        debitAccount: r.debit_account,
        creditAccount: r.credit_account,
        amount: Number(r.amount),
        kind: r.kind,
        rule: r.rule,
        ref: r.ref,
        createdAt: new Date(r.created_at).toISOString(),
      };
      if (r.prev_hash !== prev || chainHash(key, prev, entry) !== r.chain_hash) {
        chainBreakAt = index;
        break;
      }
      prev = r.chain_hash;
      index++;
    }
    offset += page.rows.length;
  }
  const vaultBalance = Number(acc.rows[0]?.v ?? 0);
  const walletsTotal = Number(acc.rows[0]?.w ?? 0);
  const entries = Number(cnt.rows[0]?.n ?? 0);
  return {
    funded: entries > 0,
    vaultBalance,
    walletsTotal,
    wallets: Number(acc.rows[0]?.n ?? 0),
    conserved: entries === 0 || vaultBalance + walletsTotal === GAMBITS_RESERVE,
    entries,
    chainBreakAt,
    recent: recent.rows.map((r) => ({
      id: Number(r.id),
      kind: r.kind,
      rule: r.rule,
      amount: Number(r.amount),
      debit: r.debit_account,
      credit: r.credit_account,
      createdAt: new Date(r.created_at).toISOString(),
      memo: decryptMemo(key, r.memo_enc),
    })),
  };
}

/** Pay a bounty reward from the vault (called by bounty-store inside its transaction). */
export async function postBountyReward(c: PoolClient, i: { wallet: string; gamBits: number; reportId: string; now?: Date }, env: Env = process.env): Promise<PostedEntry> {
  if (killSwitch(env)) throw new GamBitsError("vault-locked");
  const key = vaultKey(env);
  if (!key) throw new GamBitsError("vault-locked");
  await ensureGenesis(c, key);
  return post(c, key, {
    debit: VAULT_ACCOUNT,
    credit: walletAccount(i.wallet),
    amount: i.gamBits,
    kind: "bounty",
    ref: i.reportId,
    settlesAt: addDays(i.now ?? new Date(), COOLING_DAYS),
    memo: `Bug bounty reward for report ${i.reportId}`,
  });
}
