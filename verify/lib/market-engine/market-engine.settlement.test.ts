import { describe, expect, it } from "vitest";
import {
  Lmax,
  SettlementError,
  STAKE_ONLY,
  WINNINGS_ONLY,
  alphaOf,
  assertDisputedPayoutBound,
  assertMarketTransition,
  assertSolvent,
  premium,
  settleMarket,
  transitionStake,
  type Stake,
} from "./index";

const b = 1200;

function stake(id: string, outcome: number, shares: number, paid: number): Stake {
  return { id, account: `acct-${id}`, outcome, shares, paid, status: "OPEN", payout: 0 };
}

/** A book built from uniform by buys: each taker pays α·ΔC, so Σ paid = α·premium(q). */
function bookStakes(q: number[]): Stake[] {
  const out: Stake[] = [];
  const cur = new Array(q.length).fill(0);
  for (let i = 0; i < q.length; i++) {
    if (q[i] === 0) continue;
    const before = premium({ q: cur, b });
    cur[i] = q[i];
    const after = premium({ q: cur, b });
    out.push(stake(`s${i}`, i, q[i], alphaOf(STAKE_ONLY) * (after - before)));
  }
  return out;
}

describe("S12 Convention A", () => {
  it("winners are paid c·q_i, losers 0, funded by the losing stakes plus the premium", () => {
    const stakes = bookStakes([3000, 1000]);
    const res = settleMarket(stakes, { kind: "RESOLVED", winner: 0 }, Lmax(b, 2));
    expect(res.stakes[0].status).toBe("SETTLED_WIN");
    expect(res.stakes[0].payout).toBe(3000); // c = 1 on stake
    expect(res.stakes[1].status).toBe("SETTLED_LOSS");
    expect(res.stakes[1].payout).toBe(0);
  });

  it("Convention A, not B: a losing position is NOT refunded on resolution", () => {
    const stakes = bookStakes([3000, 1000]);
    const res = settleMarket(stakes, { kind: "RESOLVED", winner: 0 }, Lmax(b, 2));
    const loser = res.stakes[1];
    expect(loser.payout).toBe(0);
    expect(loser.payout).not.toBe(loser.paid); // Convention B would refund this in full
  });

  it("refunds happen only on VOID", () => {
    const stakes = bookStakes([3000, 1000]);
    const res = settleMarket(stakes, { kind: "VOID" }, 0);
    res.stakes.forEach((s, i) => {
      expect(s.status).toBe("VOID");
      expect(s.payout).toBe(stakes[i].paid);
    });
  });

  it("winnings-only rake pays c = 1 − r per share", () => {
    const res = settleMarket([stake("a", 0, 100, 60)], { kind: "RESOLVED", winner: 0 }, 1000, WINNINGS_ONLY);
    expect(res.stakes[0].payout).toBeCloseTo(98.12, 9);
  });
});

describe("S13 settlement idempotence", () => {
  it("transitionStake requires OPEN", () => {
    const s = transitionStake(stake("a", 0, 10, 6), { kind: "RESOLVED", winner: 0 });
    expect(s.status).toBe("SETTLED_WIN");
    expect(() => transitionStake(s, { kind: "RESOLVED", winner: 0 })).toThrow(SettlementError);
    expect(() => transitionStake(s, { kind: "VOID" })).toThrow(SettlementError);
  });

  it("a second settleMarket call is a no-op", () => {
    const stakes = bookStakes([3000, 1000, 500]);
    const first = settleMarket(stakes, { kind: "RESOLVED", winner: 1 }, Lmax(b, 3));
    const second = settleMarket(first.stakes, { kind: "RESOLVED", winner: 1 }, Lmax(b, 3));
    expect(second.paidNow).toBe(0);
    expect(second.stakes).toEqual(first.stakes);
    // Changing the claimed result on a repeat call changes nothing either.
    const third = settleMarket(first.stakes, { kind: "RESOLVED", winner: 0 }, Lmax(b, 3));
    expect(third.stakes).toEqual(first.stakes);
  });

  it("a stake that lost cannot also be paid by a second path (the game.sol double-pay)", () => {
    const lost = transitionStake(stake("a", 1, 50, 30), { kind: "RESOLVED", winner: 0 });
    expect(lost.status).toBe("SETTLED_LOSS");
    expect(() => transitionStake(lost, { kind: "VOID" })).toThrow(SettlementError);
  });
});

describe("Σ payouts ≤ Σ stakes + reserve", () => {
  it("holds for every winner when the reserve is L_max", () => {
    for (const q of [[3000, 1000], [4768, 0], [0, 4768], [2000, 2000, 2000], [5600, 0, 0]]) {
      const n = q.length;
      for (let w = 0; w < n; w++) {
        expect(() => settleMarket(bookStakes(q), { kind: "RESOLVED", winner: w }, Lmax(b, n))).not.toThrow();
      }
    }
  });

  it("fails closed when the reserve cannot cover the winner", () => {
    expect(() => settleMarket(bookStakes([4768, 0]), { kind: "RESOLVED", winner: 0 }, 0)).toThrow(SettlementError);
  });

  it("is asserted before settlement too", () => {
    const bad: Stake = { ...stake("x", 0, 10, 1), status: "SETTLED_WIN", payout: 100 };
    expect(() => settleMarket([bad], { kind: "VOID" }, 0)).toThrow(SettlementError);
  });

  it("assertSolvent rejects a negative or non-finite reserve", () => {
    expect(() => assertSolvent(1, 1, -1)).toThrow();
    expect(() => assertSolvent(1, 1, NaN)).toThrow();
  });
});

describe("S25 disputed and optimistic resolution", () => {
  it("DISPUTED goes only to VOID or RESOLVED; terminal states go nowhere", () => {
    expect(() => assertMarketTransition("OPEN", "DISPUTED")).not.toThrow();
    expect(() => assertMarketTransition("DISPUTED", "VOID")).not.toThrow();
    expect(() => assertMarketTransition("DISPUTED", "RESOLVED")).not.toThrow();
    expect(() => assertMarketTransition("DISPUTED", "OPEN")).toThrow(SettlementError);
    expect(() => assertMarketTransition("RESOLVED", "DISPUTED")).toThrow(SettlementError);
    expect(() => assertMarketTransition("VOID", "RESOLVED")).toThrow(SettlementError);
  });

  it("an optimistic payout of both sides is held to Σ payouts ≤ Σ stakes + reserve", () => {
    const stakes = bookStakes([3000, 1000]);
    // Paying both sides face value under dispute: 3000 + 1000 against Σ paid ≈ α·premium.
    const both = { s0: 3000, s1: 1000 };
    expect(() => assertDisputedPayoutBound(stakes, both, 0)).toThrow(SettlementError);
    expect(() => assertDisputedPayoutBound(stakes, both, 10_000)).not.toThrow();
    expect(() => assertDisputedPayoutBound(stakes, { s0: -1 }, 10_000)).toThrow(SettlementError);
  });
});
