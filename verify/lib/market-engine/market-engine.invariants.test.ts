/**
 * S27. The ten invariants, one `describe` each. None needs a resolved market.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EngineRejection,
  Lmax,
  S,
  STAKE_ONLY,
  alphaOf,
  applyUngated,
  assertCanOpenLeg,
  checkImpact,
  chargeFor,
  displayedPrice,
  fill,
  impactBound,
  pStar,
  premium,
  prices,
  recordLegLoss,
  settleMarket,
  type Book,
  type EngineConfig,
  type Stake,
} from "./index";

const b = 1200;
const CFG: EngineConfig = { k: 156, eta: 0, qBar: 1000, allowNegativeQ: false };

/** Deterministic PRNG so every run checks the same thousands of cases. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("1. L(q) ≤ L_max(b, n, r) + ε for every reachable q", () => {
  it("holds on 5,000 random non-negative books (a superset of what any non-negative gate admits)", () => {
    const rand = rng(1);
    for (let t = 0; t < 5000; t++) {
      const n = 2 + Math.floor(rand() * 7);
      const q = Array.from({ length: n }, () => (rand() < 0.3 ? 0 : rand() * 20_000));
      const prem = premium({ q, b });
      const bound = Lmax(b, n);
      for (let j = 0; j < n; j++) expect(q[j] - alphaOf(STAKE_ONLY) * prem).toBeLessThanOrEqual(bound + 1e-6);
    }
  });

  it("the single-outcome sweep peaks at L_max", () => {
    for (const n of [2, 3, 5, 8]) {
      let top = -Infinity;
      for (let q = 0; q <= 30_000; q += 7) top = Math.max(top, q - 1.0188 * S(q, b, n));
      expect(top).toBeLessThanOrEqual(Lmax(b, n) + 1e-9);
      expect(top).toBeGreaterThan(Lmax(b, n) - 0.01);
    }
  });
});

describe("2. reserve ≥ Σ shortfall after every accepted fill that adds to it (S9 as decided 2026-12-15; replaces p_i ≥ c/α)", () => {
  it("every fill the gate accepts leaves the reserve covering the required total; every refused fill writes nothing", () => {
    const rand = rng(2);
    let accepted = 0;
    let refused = 0;
    for (let t = 0; t < 2000; t++) {
      const n = 2 + Math.floor(rand() * 4);
      const book: Book = { q: Array.from({ length: n }, () => rand() * 8000), b };
      const snapshot = JSON.stringify(book);
      const i = Math.floor(rand() * n);
      const dq = (rand() - 0.3) * 6000 || 1;
      const reserve = { balance: rand() * 3000, required: rand() * 1500 };
      try {
        const res = fill(book, i, dq, { ...CFG, k: 1e-6 }, reserve);
        accepted++;
        // A fill that raises the requirement must leave it covered. A fill that adds nothing (a sell, or a buy at or
        // above p*) is never refused by S9, so holders can exit a short market; it also never raises the requirement.
        if (res.reserveAdded > 0) expect(reserve.balance + 1e-6).toBeGreaterThanOrEqual(res.reserveRequiredAfter);
        else expect(res.reserveRequiredAfter).toBe(reserve.required);
        expect(res.belowBreakEven).toBe(res.priceAfter < pStar());
      } catch (e) {
        if (!(e instanceof EngineRejection)) throw e;
        refused++;
        expect(e.code).toMatch(/RESERVE_SHORTFALL|NEGATIVE_Q|LOSS_BOUND/);
        expect(JSON.stringify(book)).toBe(snapshot);
      }
    }
    expect(accepted + refused).toBe(2000);
    expect(accepted).toBeGreaterThan(0);
    expect(refused).toBeGreaterThan(0);
  });
});

describe("3. Σ payouts ≤ Σ stakes + reserve, before and after settlement", () => {
  it("holds for random buy paths, any winner, with the reserve at L_max", () => {
    const rand = rng(3);
    for (let t = 0; t < 300; t++) {
      const n = 2 + Math.floor(rand() * 4);
      let book: Book = { q: new Array(n).fill(0), b };
      const stakes: Stake[] = [];
      for (let f = 0; f < 8; f++) {
        const i = Math.floor(rand() * n);
        const dq = rand() * 1500;
        const next = applyUngated(book, [{ i, dq }]);
        stakes.push({ id: `${t}-${f}`, account: `a${f}`, outcome: i, shares: dq, paid: chargeFor(book, next, dq, STAKE_ONLY), status: "OPEN", payout: 0 });
        book = next;
      }
      const w = Math.floor(rand() * n);
      expect(() => settleMarket(stakes, { kind: "RESOLVED", winner: w }, Lmax(b, n))).not.toThrow();
    }
  });
});

describe("4. settlement is idempotent: a second call is a no-op", () => {
  it("repeat calls pay nothing and change nothing", () => {
    const stakes: Stake[] = [
      { id: "a", account: "x", outcome: 0, shares: 100, paid: 60, status: "OPEN", payout: 0 },
      { id: "b", account: "y", outcome: 1, shares: 100, paid: 45, status: "OPEN", payout: 0 },
    ];
    const one = settleMarket(stakes, { kind: "RESOLVED", winner: 0 }, 100);
    const two = settleMarket(one.stakes, { kind: "RESOLVED", winner: 0 }, 100);
    expect(two.paidNow).toBe(0);
    expect(two.stakes).toEqual(one.stakes);
  });
});

describe("5. S(0) = 0 and S is exact under max-subtraction past q/b = 709", () => {
  it("S(0) = 0 and S(q) is finite and exact for q/b ≫ 709", () => {
    for (const n of [2, 3, 5, 8]) {
      expect(S(0, b, n)).toBe(0);
      const q = 1200 * 900;
      expect(Number.isFinite(S(q, b, n))).toBe(true);
      expect(S(q, b, n)).toBeCloseTo(q - b * Math.log(n), 6);
    }
  });
});

describe("6. reordering a fill path leaves terminal q and terminal price unchanged", () => {
  it("every permutation of a path reaches the same q and the same prices, and collects the same premium", () => {
    const path = [
      { i: 0, dq: 400 },
      { i: 1, dq: 250 },
      { i: 0, dq: -100 },
      { i: 2, dq: 75 },
      { i: 1, dq: 900 },
    ];
    const start: Book = { q: [0, 0, 0], b };
    const ref = applyUngated(start, path);
    const refP = prices(ref);
    const perms = (xs: typeof path): (typeof path)[] =>
      xs.length <= 1 ? [xs] : xs.flatMap((x, k) => perms([...xs.slice(0, k), ...xs.slice(k + 1)]).map((p) => [x, ...p]));
    for (const p of perms(path)) {
      const end = applyUngated(start, p);
      expect(end.q).toEqual(ref.q);
      prices(end).forEach((pi, k) => expect(pi).toBe(refP[k]));
    }
  });

  it("on a buy-only path the cash collected is α·(C(q_T) − C(0)) whatever the order", () => {
    const path = [
      { i: 0, dq: 400 },
      { i: 1, dq: 250 },
      { i: 2, dq: 75 },
      { i: 1, dq: 900 },
    ];
    const rand = rng(6);
    const expected = alphaOf(STAKE_ONLY) * premium(applyUngated({ q: [0, 0, 0], b }, path));
    for (let t = 0; t < 24; t++) {
      const order = path.slice().sort(() => rand() - 0.5);
      let book: Book = { q: [0, 0, 0], b };
      let cash = 0;
      for (const f of order) {
        const next = applyUngated(book, [f]);
        cash += chargeFor(book, next, f.dq, STAKE_ONLY);
        book = next;
      }
      expect(cash).toBeCloseTo(expected, 8);
    }
  });
});

describe("7. A_T ≤ Ā for any sequence of legs", () => {
  it("holds over random leg sequences when every leg is checked at open", () => {
    const rand = rng(7);
    const worst = Lmax(b, 2);
    const aBar = 2.5 * worst;
    for (let t = 0; t < 500; t++) {
      let ledger = { account: "a", epoch: `e${t}`, A: 0 };
      for (let leg = 0; leg < 20; leg++) {
        try {
          assertCanOpenLeg(ledger, worst, aBar);
        } catch {
          continue; // refused at open: nothing opened, nothing recorded
        }
        ledger = recordLegLoss(ledger, (rand() * 1.5 - 0.5) * worst, worst);
        expect(ledger.A).toBeLessThanOrEqual(aBar + 1e-9);
      }
    }
  });
});

describe("8. |∂p/∂q| ≤ 0.17/k for every fill", () => {
  it("every fill on a depth b ≥ k/σ_max passes the impact check; shallower depth is refused", () => {
    const rand = rng(8);
    for (let t = 0; t < 2000; t++) {
      const k = 50 + rand() * 5000;
      const sigma = 0.09 + rand() * (0.68 - 0.09);
      const depth = k / sigma; // S14 depth map, σ ≤ σ_max
      const p0 = rand();
      const p1 = rand();
      const slope = checkImpact(p0, p1, depth, depth, { k });
      expect(slope).toBeLessThanOrEqual(impactBound(k) * (1 + 1e-12));
    }
    expect(() => checkImpact(0.5, 0.51, 100 / 0.69, 100 / 0.69, { k: 100 })).toThrow(EngineRejection);
  });
});

describe("9. displayed price is identical across accounts for identical q", () => {
  it("the price function takes no account; payoff multipliers act on payouts only", () => {
    const book: Book = { q: [300, 120, -40], b };
    const seen = ["0xA", "0xB", "whale", "new-user"].map(() => displayedPrice(book, 0));
    expect(new Set(seen).size).toBe(1);
    expect(displayedPrice.length).toBe(2); // (book, i) — there is no account parameter to pass
  });
});

describe("10. no wall-clock or cumulative-volume term reaches p_i", () => {
  afterEach(() => vi.useRealTimers());

  it("p_i is unchanged across wall-clock times", () => {
    const book: Book = { q: [500, 0], b };
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const a = displayedPrice(book, 0);
    vi.setSystemTime(new Date("2026-06-15T12:34:56Z")); // a different lunar phase too
    const c = displayedPrice(book, 0);
    expect(c).toBe(a);
  });

  it("p_i is unchanged by cumulative volume: a book carries none, and extra fields are ignored", () => {
    const plain: Book = { q: [500, 0], b };
    const withVolume = { q: [500, 0], b, cumVolume: 1e9 } as Book;
    expect(displayedPrice(withVolume, 0)).toBe(displayedPrice(plain, 0));
  });
});
