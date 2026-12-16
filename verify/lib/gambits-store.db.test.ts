import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  closePurchase,
  confirmPurchase,
  createPurchase,
  earn,
  monthUsage,
  presenceBeat,
  swapToMadx,
  updateSettings,
  vaultSummary,
  walletSummary,
} from "@/lib/gambits-store";
import { submitReport, setBountyProfile, triage } from "@/lib/bounty-store";
import { acceptOffer, cancelOffer, createOffer, expireOffers, settleOffer } from "@/lib/p2p-store";
import { onboard, getAccount } from "@/lib/madx-web2";
import { PURCHASE_DISCLAIMER_VERSION, disclaimerHash, GAMBITS_RESERVE, walletAccount } from "@/lib/gambits/economy";
import { DAILY_ACTIVITY_CAP } from "@/lib/gambits/earn-rules";

/**
 * The GamBits economy against REAL Postgres: the things an in-memory fake cannot prove — that vault plus wallets
 * is always exactly 10,000,000,000, that a wallet cannot go below zero, that the journal cannot be edited, that a
 * wallet-to-wallet entry cannot exist, that retries and concurrent calls never double-pay, and that the purchase
 * limits, the 50% credit, the swap, a bounty reward and a P2P settlement each move exactly what they say.
 *
 * Runs only where a database is provided (`DATABASE_URL_TEST`, the Database workflow's Postgres service) and is
 * SKIPPED everywhere else. Every wallet is random. The journal is append-only by trigger, so its rows stay;
 * the CI database is thrown away. THIS FILE MUST STAY UNDER `lib/`.
 */
const DB_URL = process.env.DATABASE_URL_TEST;
const ENV = { GAMBITS_VAULT_KEY: "k".repeat(48) };
const wallet = () => `0x${randomBytes(20).toString("hex")}`;
const DAY = 86_400_000;
const ACCEPT = { version: PURCHASE_DISCLAIMER_VERSION, hash: disclaimerHash() };

describe.skipIf(!DB_URL)("the GamBits economy: real Postgres", () => {
  let pool: Pool;

  const conserved = async () => {
    const v = await vaultSummary(pool, ENV);
    if ("status" in v) throw new Error("vault locked");
    expect(v.conserved).toBe(true);
    expect(v.vaultBalance + v.walletsTotal).toBe(GAMBITS_RESERVE);
    expect(v.chainBreakAt).toBeNull();
    return v;
  };

  const savedKey = process.env.GAMBITS_VAULT_KEY;

  beforeAll(async () => {
    process.env.GAMBITS_VAULT_KEY = ENV.GAMBITS_VAULT_KEY; // the bounty store reads the process environment
    pool = new Pool({ connectionString: DB_URL, max: 8 });
    const t = await pool.query(`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1::text[])`, [
      ["gambits_journal", "gambits_accounts", "gambits_settings", "bounty_reports", "p2p_offers", "madx_accounts", "markets"],
    ]);
    if (t.rows[0].n !== 7) throw new Error("migrations 0008 and 0031 are not applied to DATABASE_URL_TEST — run `node scripts/migrate.mjs` first");
    await updateSettings(
      pool,
      { earningEnabled: true, swapsEnabled: true, purchasesEnabled: true, purchaseTiers: ["user"], madxUsdPrice: 0.5, dailyBudget: 2_000_000_000 },
      "test",
    );
  });

  afterAll(async () => {
    if (savedKey === undefined) delete process.env.GAMBITS_VAULT_KEY;
    else process.env.GAMBITS_VAULT_KEY = savedKey;
    await pool?.end();
  });

  it("funds the vault once with exactly 10 billion, and conserves it through every credit", async () => {
    const w = wallet();
    const r = await earn(pool, { wallet: w, rule: "profile_complete", idemKey: "once" }, ENV);
    expect(r).toMatchObject({ status: "credited", credit: 5_000 });
    const v = await conserved();
    expect(v.funded).toBe(true);
    expect(v.vaultBalance).toBeLessThan(GAMBITS_RESERVE);
    const genesis = await pool.query(`SELECT count(*)::int AS n FROM gambits_journal WHERE kind = 'genesis'`);
    expect(genesis.rows[0].n).toBe(1);
    expect((await walletSummary(pool, w)).balance).toBe(5_000);
  });

  it("is idempotent: the same key never pays twice, even concurrently", async () => {
    const w = wallet();
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 6 }, () => earn(pool, { wallet: w, rule: "pinball_run", idemKey: key, amount: 10_000 }, ENV)));
    expect(results.filter((r) => r.status === "credited")).toHaveLength(1);
    expect(results.filter((r) => r.status === "duplicate")).toHaveLength(5);
    expect((await walletSummary(pool, w)).balance).toBe(10_000);
    await conserved();
  });

  it("stops a rule at its daily count and the day at the all-activity cap", async () => {
    const w = wallet();
    const trades = [];
    for (let i = 0; i < 22; i++) trades.push(await earn(pool, { wallet: w, rule: "market_trade", idemKey: `t${i}` }, ENV));
    expect(trades.filter((t) => t.status === "credited")).toHaveLength(20);
    expect(trades[20]).toMatchObject({ status: "refused", reason: "rule-daily-limit" });

    const p = wallet();
    const first = await earn(pool, { wallet: p, rule: "pinball_run", idemKey: "a", amount: 30_000 * 20 }, ENV); // 600,000 asked
    expect(first).toMatchObject({ status: "credited", credit: DAILY_ACTIVITY_CAP });
    expect(await earn(pool, { wallet: p, rule: "pinball_run", idemKey: "b", amount: 1_000 }, ENV)).toMatchObject({ status: "refused", reason: "daily-cap-reached" });
    await conserved();
  });

  it("pays nothing while earning is switched off, then resumes", async () => {
    const w = wallet();
    await updateSettings(pool, { earningEnabled: false }, "test");
    expect(await earn(pool, { wallet: w, rule: "email_verified", idemKey: "once" }, ENV)).toMatchObject({ status: "refused", reason: "earning-off" });
    await updateSettings(pool, { earningEnabled: true }, "test");
    expect(await earn(pool, { wallet: w, rule: "email_verified", idemKey: "once" }, ENV)).toMatchObject({ status: "credited", credit: 2_500 });
  });

  it("stops at the platform's daily budget", async () => {
    const w = wallet();
    const used = await pool.query(`SELECT coalesce(sum(amount), 0)::bigint AS s FROM gambits_journal WHERE debit_account = 'vault:reserve' AND kind = 'earn' AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`);
    await updateSettings(pool, { dailyBudget: Number(used.rows[0].s) + 1_000 }, "test");
    expect(await earn(pool, { wallet: w, rule: "pinball_run", idemKey: "x", amount: 5_000 }, ENV)).toMatchObject({ status: "credited", credit: 1_000 });
    expect(await earn(pool, { wallet: w, rule: "pinball_run", idemKey: "y", amount: 5_000 }, ENV)).toMatchObject({ status: "refused", reason: "budget-spent" });
    await updateSettings(pool, { dailyBudget: 2_000_000_000 }, "test");
  });

  it("refuses every write without the vault key", async () => {
    expect(await earn(pool, { wallet: wallet(), rule: "email_verified", idemKey: "once" }, {})).toMatchObject({ status: "refused", reason: "vault-locked" });
    expect(await vaultSummary(pool, {})).toEqual({ status: "vault-locked" });
    expect(await earn(pool, { wallet: wallet(), rule: "email_verified", idemKey: "once" }, { ...ENV, GAMBITS_KILL: "true" })).toMatchObject({ status: "refused", reason: "killed" });
  });

  it("cannot be edited, deleted, overdrawn or made transferable", async () => {
    await expect(pool.query(`UPDATE gambits_journal SET amount = amount + 1 WHERE id = (SELECT min(id) FROM gambits_journal)`)).rejects.toThrow();
    await expect(pool.query(`DELETE FROM gambits_journal WHERE id = (SELECT min(id) FROM gambits_journal)`)).rejects.toThrow();
    await expect(pool.query(`TRUNCATE gambits_journal`)).rejects.toThrow();
    const a = wallet();
    const b = wallet();
    await earn(pool, { wallet: a, rule: "profile_complete", idemKey: "once" }, ENV);
    await expect(
      pool.query(
        `INSERT INTO gambits_journal (entry_uid, debit_account, credit_account, amount, kind, prev_hash, chain_hash, created_at) VALUES ($1, $2, $3, 1, 'adjust', 'x', $4, now())`,
        [randomUUID(), walletAccount(a), walletAccount(b), randomBytes(8).toString("hex")],
      ),
    ).rejects.toThrow(/check|violat/i);
    await expect(pool.query(`UPDATE gambits_accounts SET balance = -1 WHERE id = $1`, [walletAccount(a)])).rejects.toThrow();
    await conserved();
  });

  it("swaps only settled GamBits, at $10 of $MADx per 100,000, returning them to the reserve", async () => {
    const w = wallet();
    // Fresh credits are still settling for 7 days, so they cannot swap yet.
    await earn(pool, { wallet: w, rule: "pinball_run", idemKey: "fresh", amount: 30_000 }, ENV);
    expect(await swapToMadx(pool, { wallet: w, gamBits: 100_000 }, ENV)).toMatchObject({ status: "refused", reason: "not-enough-settled" });

    // Credits made ten days ago are settled. Spread over days so the daily cap does not clip them.
    for (let d = 0; d < 4; d++) {
      const when = new Date(Date.now() - (30 + d) * DAY);
      await earn(pool, { wallet: w, rule: "pinball_run", idemKey: `old${d}`, amount: 30_000, now: when }, ENV);
    }
    const before = await walletSummary(pool, w);
    expect(before.settled).toBeGreaterThan(0);
    const vaultBefore = (await conserved()).vaultBalance;

    // Settled balance is 4 x 30,000 = 120,000 GamBits, minus nothing. Swap 100,000 at $0.50: $10 -> 20 $MADx.
    const r = await swapToMadx(pool, { wallet: w, gamBits: 100_000 }, ENV);
    expect(r).toMatchObject({ status: "swapped", gamBits: 100_000, usd: 10, madx: 20 });
    const after = await walletSummary(pool, w);
    expect(after.balance).toBe(before.balance - 100_000);
    expect((await conserved()).vaultBalance).toBe(vaultBefore + 100_000);
    expect((await getAccount(pool, w)).balance).toBe(20);
    const led = await pool.query(`SELECT kind, amount FROM madx_ledger WHERE owner = $1`, [w]);
    expect(led.rows).toEqual([{ kind: "gambits_swap", amount: "20.000000" }]);

    // Swapping more than is settled is refused, and nothing moves.
    expect(await swapToMadx(pool, { wallet: w, gamBits: 100_000 }, ENV)).toMatchObject({ status: "refused", reason: "not-enough-settled" });
    expect((await walletSummary(pool, w)).balance).toBe(after.balance);

    // A stale price is refused.
    await expect(swapToMadx(pool, { wallet: w, gamBits: 10_000, now: new Date(Date.now() + 25 * 3_600_000) }, ENV)).resolves.toMatchObject({ status: "refused" });
    // Swaps off.
    await updateSettings(pool, { swapsEnabled: false }, "test");
    expect(await swapToMadx(pool, { wallet: w, gamBits: 100_000 }, ENV)).toMatchObject({ status: "refused", reason: "swaps-off" });
    await updateSettings(pool, { swapsEnabled: true }, "test");
  });

  it("concurrent swaps cannot spend the same GamBits twice", async () => {
    const w = wallet();
    for (let d = 0; d < 4; d++) await earn(pool, { wallet: w, rule: "pinball_run", idemKey: `s${d}`, amount: 30_000, now: new Date(Date.now() - (30 + d) * DAY) }, ENV);
    const results = await Promise.all(Array.from({ length: 4 }, () => swapToMadx(pool, { wallet: w, gamBits: 100_000 }, ENV)));
    expect(results.filter((r) => r.status === "swapped")).toHaveLength(1);
    expect((await walletSummary(pool, w)).balance).toBe(20_000);
    await conserved();
  });

  describe("purchases", () => {
    it("credit 50% of face once payment confirms, within 3 buys and $500 a month", async () => {
      const w = wallet();
      const open = await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: ACCEPT }, ENV);
      expect(open).toMatchObject({ status: "created", faceGamBits: 100_000, creditedGamBits: 50_000 });
      if (open.status !== "created") return;
      expect((await walletSummary(pool, w)).balance).toBe(0); // nothing until payment confirms

      const paid = await confirmPurchase(pool, { purchaseId: open.purchaseId, provider: "test", providerRef: `ref-${open.purchaseId}` }, ENV);
      expect(paid).toMatchObject({ status: "credited", credited: 50_000 });
      expect((await walletSummary(pool, w)).balance).toBe(50_000);
      expect(await confirmPurchase(pool, { purchaseId: open.purchaseId, provider: "test", providerRef: "again" }, ENV)).toMatchObject({ status: "already" });
      expect((await walletSummary(pool, w)).balance).toBe(50_000);
      await conserved();

      expect(await monthUsage(pool, w)).toEqual({ count: 1, usdCents: 1_000 });
      // Two more fit; a fourth does not.
      expect(await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: ACCEPT }, ENV)).toMatchObject({ status: "created" });
      expect(await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: ACCEPT }, ENV)).toMatchObject({ status: "created" });
      expect(await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: ACCEPT }, ENV)).toEqual({ status: "refused", reason: "too-many-this-month" });
    });

    it("cap a month at $500, however it is split, and concurrent opens cannot beat the limit", async () => {
      const w = wallet();
      expect(await createPurchase(pool, { wallet: w, usdCents: 30_000, country: "US", accepted: ACCEPT }, ENV)).toMatchObject({ status: "created" });
      expect(await createPurchase(pool, { wallet: w, usdCents: 30_000, country: "US", accepted: ACCEPT }, ENV)).toEqual({ status: "refused", reason: "over-monthly-limit" });
      const x = wallet();
      const burst = await Promise.all(Array.from({ length: 6 }, () => createPurchase(pool, { wallet: x, usdCents: 10_000, country: "US", accepted: ACCEPT }, ENV)));
      expect(burst.filter((r) => r.status === "created")).toHaveLength(3);
    });

    it("are refused when the switch, the tier, the country or the disclaimer is wrong", async () => {
      const w = wallet();
      expect(await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "CA", accepted: ACCEPT }, ENV)).toEqual({ status: "refused", reason: "country-not-allowed" });
      expect(await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: { version: "old", hash: "x" } }, ENV)).toEqual({ status: "refused", reason: "disclaimer-not-accepted" });
      await updateSettings(pool, { purchaseTiers: ["vip"] }, "test");
      expect(await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: ACCEPT }, ENV)).toEqual({ status: "refused", reason: "tier-not-eligible" });
      await updateSettings(pool, { purchaseTiers: ["user"], purchasesEnabled: false }, "test");
      expect(await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: ACCEPT }, ENV)).toEqual({ status: "refused", reason: "purchases-off" });
      await updateSettings(pool, { purchasesEnabled: true }, "test");
    });

    it("a payment reference credits once, a failed purchase credits nothing", async () => {
      const w = wallet();
      const a = await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: ACCEPT }, ENV);
      const b = await createPurchase(pool, { wallet: w, usdCents: 1_000, country: "US", accepted: ACCEPT }, ENV);
      if (a.status !== "created" || b.status !== "created") throw new Error("setup");
      await confirmPurchase(pool, { purchaseId: a.purchaseId, provider: "test", providerRef: "same-ref" }, ENV);
      await expect(confirmPurchase(pool, { purchaseId: b.purchaseId, provider: "test", providerRef: "same-ref" }, ENV)).rejects.toThrow(); // unique provider_ref
      expect(await closePurchase(pool, b.purchaseId, "failed", "test")).toBe(true);
      expect((await walletSummary(pool, w)).balance).toBe(50_000);
    });
  });

  it("counts verified active minutes no faster than one a minute, and pays them", async () => {
    const w = wallet();
    const t0 = new Date();
    expect(await presenceBeat(pool, w, t0)).toEqual({ counted: true, minutesToday: 1 });
    expect(await presenceBeat(pool, w, new Date(t0.getTime() + 10_000))).toEqual({ counted: false, minutesToday: 1 });
    expect(await presenceBeat(pool, w, new Date(t0.getTime() + 61_000))).toEqual({ counted: true, minutesToday: 2 });
    // daily login (500) + two minutes (100 each)
    expect((await walletSummary(pool, w)).balance).toBe(700);
  });

  describe("bug bounty", () => {
    const report = {
      title: "Transfer accepted a non-wallet recipient",
      component: "madx-ledger",
      severity: "medium",
      description: "Sending credits to the string 'bob' created an account nobody could sign in as and the credits were lost.",
    };

    it("needs an opt-in, then pays a reward from the vault once, inside the severity band", async () => {
      const w = wallet();
      expect(await submitReport(pool, w, report)).toMatchObject({ status: "refused" });
      await setBountyProfile(pool, w, { optedIn: true });
      const sub = await submitReport(pool, w, report);
      expect(sub.status).toBe("submitted");
      if (sub.status !== "submitted") return;

      expect((await triage(pool, sub.reportId, "dev:1", { to: "accepted" })).status).toBe("refused"); // cannot skip triage
      expect((await triage(pool, sub.reportId, "dev:1", { to: "triaged" })).status).toBe("ok");
      expect((await triage(pool, sub.reportId, "dev:1", { to: "accepted", severityFinal: "medium" })).status).toBe("ok");
      expect(await triage(pool, sub.reportId, "dev:1", { to: "rewarded", rewardGamBits: 10_000 })).toMatchObject({ status: "refused" }); // below the band
      expect((await walletSummary(pool, w)).balance).toBe(0);

      const paid = await triage(pool, sub.reportId, "master:1", { to: "rewarded", rewardGamBits: 750_000 });
      expect(paid).toMatchObject({ status: "ok", report: { status: "rewarded", rewardGamBits: 750_000 } });
      expect((await walletSummary(pool, w)).balance).toBe(750_000);
      expect(await triage(pool, sub.reportId, "master:1", { to: "rewarded", rewardGamBits: 750_000 })).toMatchObject({ status: "refused" }); // not twice
      expect((await walletSummary(pool, w)).balance).toBe(750_000);
      await conserved();
    });

    it("limits a profile to five reports a day", async () => {
      const w = wallet();
      await setBountyProfile(pool, w, { optedIn: true });
      for (let i = 0; i < 5; i++) expect((await submitReport(pool, w, { ...report, title: `Report number ${i} of the day` })).status).toBe("submitted");
      expect(await submitReport(pool, w, { ...report, title: "One report too many today" })).toMatchObject({ status: "refused" });
    });
  });

  describe("P2P challenges, through the one $MADx ledger", () => {
    async function market() {
      const id = `mkt_${randomUUID().slice(0, 8)}`;
      // 0027: a market cannot exist without a content-addressed resolution spec (id = 'rs_' + first 16 hex of its hash).
      const hash = createHash("sha256").update(id).digest("hex");
      const specId = `rs_${hash.slice(0, 16)}`;
      await pool.query(
        `INSERT INTO resolution_specs (id, family, schema_version, spec, spec_hash) VALUES ($1, 'test', 1, $2::jsonb, $3)`,
        [specId, JSON.stringify({ test: id }), hash],
      );
      await pool.query(`INSERT INTO markets (id, title, resolution_spec_id) VALUES ($1, 'Will it?', $2)`, [id, specId]);
      return id;
    }

    it("escrows both stakes, pays the winner the pot less 1.88%, and conserves $MADx", async () => {
      const a = wallet();
      const b = wallet();
      await onboard(pool, a);
      await onboard(pool, b); // 500 each
      const m = await market();
      const made = await createOffer(pool, { maker: a, taker: null, marketId: m, side: "YES", stake: 100 });
      expect(made.status).toBe("ok");
      if (made.status !== "ok") return;
      expect((await getAccount(pool, a)).balance).toBe(400);

      expect(await acceptOffer(pool, made.offer.id, a)).toMatchObject({ status: "refused" }); // not your own
      expect((await acceptOffer(pool, made.offer.id, b)).status).toBe("ok");
      expect((await getAccount(pool, b)).balance).toBe(400);

      // RT-6: no payout before the market resolves, and none on the side it did not resolve to.
      expect(await settleOffer(pool, made.offer.id, { winningSide: "YES" })).toMatchObject({ status: "refused", reason: "market-not-resolved" });
      await pool.query(`UPDATE markets SET status = 'resolved', outcome = 'YES' WHERE id = $1`, [m]);
      expect(await settleOffer(pool, made.offer.id, { winningSide: "NO" })).toMatchObject({ status: "refused", reason: "outcome-mismatch" });
      expect((await getAccount(pool, a)).balance).toBe(400);
      expect((await getAccount(pool, b)).balance).toBe(400);

      const settled = await settleOffer(pool, made.offer.id, { winningSide: "YES" });
      expect(settled).toMatchObject({ status: "ok", offer: { status: "settled", winner: a, rake: 3.76 } });
      expect((await getAccount(pool, a)).balance).toBe(596.24);
      expect((await getAccount(pool, b)).balance).toBe(400);
      expect(await settleOffer(pool, made.offer.id, { winningSide: "NO" })).toMatchObject({ status: "refused" }); // settles once
      expect((await getAccount(pool, a)).balance).toBe(596.24);
    });

    it("refunds a void in full, a cancel and an expiry, and refuses a stake it cannot cover", async () => {
      const a = wallet();
      const b = wallet();
      await onboard(pool, a);
      await onboard(pool, b);
      const m = await market();
      const v = await createOffer(pool, { maker: a, taker: b, marketId: m, side: "YES", stake: 50 });
      if (v.status !== "ok") throw new Error("setup");
      expect(await acceptOffer(pool, v.offer.id, wallet())).toMatchObject({ status: "refused" }); // addressed to b
      await acceptOffer(pool, v.offer.id, b);
      await settleOffer(pool, v.offer.id, "void");
      expect((await getAccount(pool, a)).balance).toBe(500);
      expect((await getAccount(pool, b)).balance).toBe(500);

      const c = await createOffer(pool, { maker: a, taker: null, marketId: m, side: "NO", stake: 30 });
      if (c.status !== "ok") throw new Error("setup");
      expect((await cancelOffer(pool, c.offer.id, b)).status).toBe("refused");
      expect((await cancelOffer(pool, c.offer.id, a)).status).toBe("ok");
      expect((await getAccount(pool, a)).balance).toBe(500);

      const e = await createOffer(pool, { maker: a, taker: null, marketId: m, side: "NO", stake: 20 });
      if (e.status !== "ok") throw new Error("setup");
      await pool.query(`UPDATE p2p_offers SET expires_at = now() - interval '1 minute' WHERE id = $1`, [e.offer.id]);
      expect(await acceptOffer(pool, e.offer.id, b)).toMatchObject({ status: "refused" });
      expect(await expireOffers(pool)).toBeGreaterThanOrEqual(1);
      expect((await getAccount(pool, a)).balance).toBe(500);

      expect(await createOffer(pool, { maker: a, taker: null, marketId: m, side: "YES", stake: 600 })).toMatchObject({ status: "refused" });
      expect(await createOffer(pool, { maker: a, taker: null, marketId: "no_such_market", side: "YES", stake: 5 })).toMatchObject({ status: "refused", reason: "unknown-market" });
    });

    it("migrations 0034 + 0035: a bet is born pending and leaves pending exactly once", async () => {
      const m = await market();
      const w = wallet();
      const ins = (status?: string) =>
        pool.query(
          status
            ? `INSERT INTO bets (market_id, wallet_address, side, amount, odds_at_bet, status) VALUES ($1, $2, 'YES', 1, 2, $3) RETURNING id`
            : `INSERT INTO bets (market_id, wallet_address, side, amount, odds_at_bet) VALUES ($1, $2, 'YES', 1, 2) RETURNING id`,
          status ? [m, w, status] : [m, w],
        );
      await expect(ins("won")).rejects.toThrow(/created pending/);
      const { rows } = await ins();
      const id = rows[0].id;
      await pool.query(`UPDATE bets SET status = 'won' WHERE id = $1`, [id]);
      const after = await pool.query(`SELECT settled_at FROM bets WHERE id = $1`, [id]);
      expect(after.rows[0].settled_at).not.toBeNull();
      await expect(pool.query(`UPDATE bets SET status = 'lost' WHERE id = $1`, [id])).rejects.toThrow(/already settled/);
      await expect(pool.query(`UPDATE bets SET status = 'paid' WHERE id = $1`, [id])).rejects.toThrow();
    });

    it("refuses to create or accept on a market that is closed, settled or past its close (late-accept gap)", async () => {
      const a = wallet();
      const b = wallet();
      await onboard(pool, a);
      await onboard(pool, b);

      // Accept after the market closes: the taker's stake is never escrowed.
      const m1 = await market();
      const o1 = await createOffer(pool, { maker: a, taker: null, marketId: m1, side: "YES", stake: 40 });
      if (o1.status !== "ok") throw new Error("setup");
      await pool.query(`UPDATE markets SET closes_at = now() - interval '1 minute' WHERE id = $1`, [m1]);
      expect(await acceptOffer(pool, o1.offer.id, b)).toMatchObject({ status: "refused", reason: "market-closed" });
      expect((await getAccount(pool, b)).balance).toBe(500);
      expect(await createOffer(pool, { maker: a, taker: null, marketId: m1, side: "YES", stake: 5 })).toMatchObject({ status: "refused", reason: "market-closed" });

      // Accept once the market leaves 'open' (here: resolving): refused the same way.
      const m2 = await market();
      const o2 = await createOffer(pool, { maker: a, taker: null, marketId: m2, side: "NO", stake: 40 });
      if (o2.status !== "ok") throw new Error("setup");
      const { rows } = await pool.query(`SELECT status FROM markets WHERE id = $1`, [m2]);
      expect(rows[0].status).toBe("open");
      await pool.query(`UPDATE markets SET status = 'resolving' WHERE id = $1`, [m2]);
      expect(await acceptOffer(pool, o2.offer.id, b)).toMatchObject({ status: "refused", reason: "market-closed" });
      expect((await getAccount(pool, b)).balance).toBe(500);

      // RT-7: two takers race for one open offer. The row lock lets exactly one in; the loser's stake is never taken.
      const m4 = await market();
      const c1 = wallet();
      const c2 = wallet();
      await onboard(pool, c1);
      await onboard(pool, c2);
      const o4 = await createOffer(pool, { maker: a, taker: null, marketId: m4, side: "YES", stake: 25 });
      if (o4.status !== "ok") throw new Error("setup");
      const race = await Promise.all([acceptOffer(pool, o4.offer.id, c1), acceptOffer(pool, o4.offer.id, c2)]);
      expect(race.filter((x) => x?.status === "ok")).toHaveLength(1);
      const balances = [(await getAccount(pool, c1)).balance, (await getAccount(pool, c2)).balance].sort();
      expect(balances).toEqual([475, 500]);

      // An open market with a future close still takes both.
      const m3 = await market();
      await pool.query(`UPDATE markets SET closes_at = now() + interval '1 day' WHERE id = $1`, [m3]);
      const o3 = await createOffer(pool, { maker: a, taker: null, marketId: m3, side: "YES", stake: 10 });
      if (o3.status !== "ok") throw new Error("setup");
      expect((await acceptOffer(pool, o3.offer.id, b)).status).toBe("ok");
    });
  });
});
