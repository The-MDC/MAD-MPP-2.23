import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { creatorSpec } from "@/lib/creator-market";
import { isoDayFromNow } from "@/lib/creator-market-limits";
import { getAccount, onboard } from "@/lib/madx-web2";
import { ensureBook, fill } from "@/lib/market-book";
import { expire } from "@/lib/market-resolution";
import { createMarketWithSpec, transition } from "@/lib/resolution-store";

/**
 * A creator market against REAL Postgres: the 0027 trigger accepts it, a trade lands while it is open, none lands
 * after its close, and expiry returns exactly what was staked, once.
 *
 * Runs only where `DATABASE_URL_TEST` is set (the Database workflow). It expires its own market with `transition`
 * rather than `sweepDue`, which would sweep other test files' markets too. THIS FILE MUST STAY UNDER `lib/`.
 */
const DB_URL = process.env.DATABASE_URL_TEST;
const DAY = 86_400_000;

describe.skipIf(!DB_URL)("a creator market: real Postgres", () => {
  let pool: Pool;
  beforeAll(() => {
    pool = new Pool({ connectionString: DB_URL, max: 4 });
  });
  afterAll(async () => {
    await pool.end();
  });

  const trader = async () => {
    const wallet = `0x${randomBytes(20).toString("hex")}`;
    await onboard(pool, wallet);
    return { wallet, balance: async () => (await getAccount(pool, wallet)).balance };
  };

  const market = async (openedAt: Date) => {
    const question = "Will the stated event be reported by both sources?";
    const rule = creatorSpec(
      { question, closesOn: isoDayFromNow(40, openedAt), sources: ["https://example.com/a", "https://example.org/b"] },
      openedAt,
    );
    if (!rule.ok) throw new Error(rule.error);
    const id = `mkt_${randomUUID()}`;
    expect((await createMarketWithSpec(pool, { id, title: question, spec: rule.spec }, openedAt)).created).toBe(true);
    await ensureBook(pool, id);
    return id;
  };

  it("takes a trade while open and returns exactly that stake, once, when it expires", async () => {
    const { wallet, balance } = await trader();
    const before = await balance();
    const id = await market(new Date());
    expect(typeof (await fill(pool, { marketId: id, walletAddress: wallet, outcomeIndex: 0, spend: 25 }))).toBe("object");
    expect(await balance()).toBeCloseTo(before - 25, 6);

    const later = new Date(Date.now() + 90 * DAY);
    const run = () => transition(pool, id, "sweep", "cron", {}, (state, spec, t) => expire(state, spec, t), later);
    expect(await run()).toMatchObject({ ok: true, phase: "cancelled", changed: true });
    expect(await balance()).toBeCloseTo(before, 6);
    expect(await run()).toMatchObject({ ok: true, changed: false });
    expect(await balance()).toBeCloseTo(before, 6);

    expect(await fill(pool, { marketId: id, walletAddress: wallet, outcomeIndex: 0, spend: 5 })).toBe("market-closed");
    const bets = await pool.query(`SELECT status FROM bets WHERE market_id = $1`, [id]);
    expect(bets.rows).toEqual([{ status: "cancelled" }]);
  });

  it("takes no trade after its close, even before the sweep has run", async () => {
    const { wallet, balance } = await trader();
    const before = await balance();
    const id = await market(new Date(Date.now() - 60 * DAY));
    expect(await fill(pool, { marketId: id, walletAddress: wallet, outcomeIndex: 0, spend: 5 })).toBe("market-closed");
    expect(await balance()).toBeCloseTo(before, 6);
  });
});
