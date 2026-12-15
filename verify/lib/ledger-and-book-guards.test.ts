/**
 * Regression tests for the 2026-12-01 bug hunt fixes that can be exercised
 * without a database: each guard below refuses BEFORE a pool connection is
 * taken, and the pool stub fails the test if it is touched.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { isLedgerWallet, transfer } from "@/lib/madx-web2";
import { fill } from "@/lib/market-book";
import { rateLimit, trackedWindowCount } from "@/lib/rate-limit";

const untouchablePool = {
  connect: () => {
    throw new Error("pool must not be touched");
  },
  query: () => {
    throw new Error("pool must not be touched");
  },
} as unknown as Pool;

const A = "0x1234567890123456789012345678901234567890";

describe("isLedgerWallet", () => {
  it("accepts a wallet address in either case", () => {
    expect(isLedgerWallet(A)).toBe(true);
    expect(isLedgerWallet("0xAbCdEfAbCdEfAbCdEfAbCdEfAbCdEfAbCdEfAbCd")).toBe(true);
    expect(isLedgerWallet(`  ${A}  `)).toBe(true);
  });

  it("refuses anything that no one could ever sign in as", () => {
    for (const bad of ["", "bob", "0x123", `${A}0`, "0xZZ34567890123456789012345678901234567890", "1234567890123456789012345678901234567890"]) {
      expect(isLedgerWallet(bad)).toBe(false);
    }
  });
});

describe("beta points are not transferable (founder, 2026-12-15)", () => {
  it("transfer refuses even a valid wallet, a positive amount and a different sender, without touching the ledger", async () => {
    await expect(transfer(untouchablePool, A, "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd", 10)).resolves.toBe(false);
  });
});

describe("transfer refuses a non-wallet recipient before touching the ledger", () => {
  it("returns false for a typo'd recipient, so credits are never sent to an account no one owns", async () => {
    await expect(transfer(untouchablePool, A, "0xabc", 10)).resolves.toBe(false);
    await expect(transfer(untouchablePool, A, "alice", 10)).resolves.toBe(false);
  });

  it("still refuses self-transfers and non-positive amounts", async () => {
    await expect(transfer(untouchablePool, A, A.toUpperCase().replace("0X", "0x"), 10)).resolves.toBe(false);
    await expect(transfer(untouchablePool, A, "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd", 0)).resolves.toBe(false);
    await expect(transfer(untouchablePool, A, "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd", Number.NaN)).resolves.toBe(false);
  });
});

describe("fill rounds the spend the ledger's way before anything else", () => {
  it("treats a dust spend that rounds to zero as a bad amount, not a short balance", async () => {
    await expect(
      fill(untouchablePool, { marketId: "m1", walletAddress: A, outcomeIndex: 0, spend: 0.0000004 }),
    ).resolves.toBe("bad-amount");
  });

  it("refuses non-finite and negative spends", async () => {
    for (const spend of [Number.NaN, Number.POSITIVE_INFINITY, -1, 0]) {
      await expect(
        fill(untouchablePool, { marketId: "m1", walletAddress: A, outcomeIndex: 0, spend }),
      ).resolves.toBe("bad-amount");
    }
  });
});

describe("rate limiter memory is bounded", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sweeps expired windows once the map is large, and keeps enforcing live ones", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    for (let i = 0; i < 10_000; i++) rateLimit(`sweep-test:${i}`, 5, 1_000);
    expect(trackedWindowCount()).toBeGreaterThanOrEqual(10_000);

    // A live window that must survive the sweep with its count intact.
    vi.setSystemTime(1_000_500);
    rateLimit("live", 1, 60_000);

    // All 10,000 one-second windows have expired; the next call sweeps them.
    vi.setSystemTime(1_005_000);
    expect(rateLimit("live", 1, 60_000).ok).toBe(false);
    expect(trackedWindowCount()).toBeLessThan(10);
  });
});

describe("beta points pay nothing (founder, 2026-12-15)", () => {
  it("claim reads the account, claims 0 and writes nothing, even with old accrued rewards on the row", async () => {
    const { claim } = await import("@/lib/madx-web2");
    const queries: string[] = [];
    const pool = {
      connect: () => {
        throw new Error("claim must not open a transaction");
      },
      query: async (sql: string) => {
        queries.push(sql);
        return {
          rows: [{ owner: A, balance: 10, staked: 5000, reward_accrued: 50, last_accrual_at: new Date(0), onboarded_at: null, updated_at: null }],
          rowCount: 1,
        };
      },
    } as unknown as Pool;
    const r = await claim(pool, A);
    expect(r.claimed).toBe(0);
    expect(r.account.pendingRewards).toBe(0);
    expect(queries.every((q) => /^\s*SELECT/i.test(q))).toBe(true);
  });
});
