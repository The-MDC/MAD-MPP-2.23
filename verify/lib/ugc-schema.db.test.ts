import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * The UGC submission rules (sql/0033, sprint S13a) against REAL Postgres, one test per rule. The database holds them,
 * so a fake cannot prove them. Runs only where `DATABASE_URL_TEST` is set (the Database workflow) and is SKIPPED
 * everywhere else. The rows are append-only by trigger and stay; the CI database is thrown away.
 * THIS FILE MUST STAY UNDER `lib/`.
 */
const DB_URL = process.env.DATABASE_URL_TEST;
const wallet = () => `0x${randomBytes(20).toString("hex")}`;
const hash = () => randomBytes(32).toString("hex");

describe.skipIf(!DB_URL)("UGC submissions: real Postgres", () => {
  let pool: Pool;
  beforeAll(() => {
    pool = new Pool({ connectionString: DB_URL });
  });
  afterAll(async () => {
    await pool.end();
  });

  async function submit(who: string, over: { contentHash?: string | null; url?: string; replaces?: number } = {}) {
    const res = await pool.query(
      `INSERT INTO ugc_submissions
         (submitter_wallet, platform, source_url, content_hash, target_metric, threshold, window_hours, replaces_id)
       VALUES ($1, 'video', $2, $3, 'views', 100000, 48, $4) RETURNING id`,
      [who, over.url ?? "https://example.com/post/1", over.contentHash === undefined ? hash() : over.contentHash, over.replaces ?? null],
    );
    return Number(res.rows[0].id);
  }
  const link = (market: string, submission: number, liveAt: string) =>
    pool.query("INSERT INTO ugc_markets (market_id, submission_id, live_at) VALUES ($1, $2, $3)", [market, submission, liveAt]);
  const bet = (market: string, who: string) =>
    pool.query("INSERT INTO bets (market_id, wallet_address, side, amount) VALUES ($1, $2, 'YES', 1)", [market, who]);
  const market = () => `mkt_${randomUUID()}`;
  const past = () => new Date(Date.now() - 60_000).toISOString();
  const future = () => new Date(Date.now() + 3_600_000).toISOString();

  it("a submission cannot be changed or deleted", async () => {
    const id = await submit(wallet());
    await expect(pool.query("UPDATE ugc_submissions SET threshold = 1 WHERE id = $1", [id])).rejects.toThrow();
    await expect(pool.query("DELETE FROM ugc_submissions WHERE id = $1", [id])).rejects.toThrow();
  });

  it("a correction is a new row, by the same submitter, once", async () => {
    const who = wallet();
    const first = await submit(who);
    await expect(submit(wallet(), { replaces: first })).rejects.toThrow(/only the submitter/);
    expect(await submit(who, { replaces: first })).toBeGreaterThan(first);
    await expect(submit(who, { replaces: first })).rejects.toThrow();
  });

  it("needs a platform id or a content hash, and an https source", async () => {
    await expect(submit(wallet(), { contentHash: null })).rejects.toThrow(/ugc_submissions_identity/);
    await expect(submit(wallet(), { contentHash: "not-a-hash" })).rejects.toThrow();
    await expect(submit(wallet(), { url: "http://example.com/post/1" })).rejects.toThrow();
  });

  it("the submitter cannot trade the market, in any letter case; another account can", async () => {
    const who = wallet();
    const m = market();
    await link(m, await submit(who), past());
    await expect(bet(m, who)).rejects.toThrow(/own submission/);
    await expect(bet(m, `0x${who.slice(2).toUpperCase()}`)).rejects.toThrow(/own submission/);
    await bet(m, wallet());
  });

  it("nothing trades before the post is live", async () => {
    const m = market();
    await link(m, await submit(wallet()), future());
    await expect(bet(m, wallet())).rejects.toThrow(/before the post is live/);
  });

  it("a market that has traded cannot be linked afterwards, and a link cannot be moved", async () => {
    const traded = market();
    await bet(traded, wallet());
    await expect(link(traded, await submit(wallet()), past())).rejects.toThrow(/before the market takes its first trade/);
    const m = market();
    await link(m, await submit(wallet()), past());
    await expect(pool.query("UPDATE ugc_markets SET live_at = now() WHERE market_id = $1", [m])).rejects.toThrow();
  });
});
