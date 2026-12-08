import { describe, expect, it } from "vitest";
import { brierMaker, divergence, logMaker, makerLoss, projectToSimplex, regretSplit } from "./bregman";
import { calculateDLLMSRMarginalCost, calculateDLLMSRPrice, PLATFORM } from "./gambit-game-math";
import { quote, type BookState } from "./lmsr-book";

/** THIS FILE MUST STAY UNDER `lib/` — vitest's `include` is `lib/**\/*.test.ts`. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const state = (r: () => number, n: number, b: number) => Array.from({ length: n }, () => (r() * 10 - 5) * b);

describe.each([logMaker, brierMaker])("$name maker", (maker) => {
  it("the price is the gradient of the cost, across the state space", () => {
    const r = rng(11);
    for (let t = 0; t < 400; t++) {
      const n = 2 + Math.floor(r() * 4);
      const b = 10 + r() * 3000;
      const q = state(r, n, b);
      const p = maker.prices(q, b);
      expect(p.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 9);
      const h = b * 1e-5;
      for (let i = 0; i < n; i++) {
        const up = q.map((x, j) => (j === i ? x + h : x));
        const down = q.map((x, j) => (j === i ? x - h : x));
        expect((maker.cost(up, b) - maker.cost(down, b)) / (2 * h)).toBeCloseTo(p[i]!, 4);
      }
    }
  });

  it("slippage (the divergence) is never negative", () => {
    const r = rng(12);
    for (let t = 0; t < 500; t++) {
      const b = 50 + r() * 2000;
      expect(divergence(maker, state(r, 3, b), state(r, 3, b), b)).toBeGreaterThanOrEqual(-1e-6);
    }
  });

  it("the maker never loses more than its bound, and the bound is approached", () => {
    const r = rng(13);
    for (let t = 0; t < 2000; t++) {
      const n = 2 + Math.floor(r() * 4);
      const q = state(r, n, 1200).map(Math.abs);
      expect(makerLoss(maker, q, 1200)).toBeLessThanOrEqual(maker.worstCaseLoss(n, 1200) + 1e-6);
    }
    expect(makerLoss(maker, [200_000, 0], 1200)).toBeCloseTo(maker.worstCaseLoss(2, 1200), 3);
  });

  it("maker's loss equals the learner's regret minus the divergences paid", () => {
    const r = rng(14);
    const path = Array.from({ length: 60 }, () => state(r, 3, 900));
    const split = regretSplit(maker, path, 900);
    expect(split.loss).toBeCloseTo(split.regret - split.divergences, 5);
  });
});

describe("the log maker", () => {
  it("its divergence is b times the Kullback-Leibler divergence between the two prices", () => {
    const from = [300, -100, 50];
    const to = [900, 200, -400];
    const p = logMaker.prices(from, 700);
    const q = logMaker.prices(to, 700);
    const kl = p.reduce((s, x, i) => s + x * Math.log(x / q[i]!), 0);
    expect(divergence(logMaker, to, from, 700)).toBeCloseTo(700 * kl, 6);
  });

  it("at the platform's parameters a binary book can lose at most 831.78 MADx", () => {
    expect(logMaker.worstCaseLoss(2, PLATFORM.LMSR_DEFAULT_B)).toBeCloseTo(831.7766, 3);
  });

  it("the subsidy is unbounded if less than the cost is collected (α < 1)", () => {
    const loss = (q: number) => q - 0.99 * (logMaker.cost([q, 0], 1200) - logMaker.cost([0, 0], 1200));
    expect(loss(1_000_000)).toBeGreaterThan(9000);
    expect(loss(10_000_000)).toBeGreaterThan(90_000);
  });
});

describe("projection onto the simplex", () => {
  it("returns a probability vector and leaves one unchanged", () => {
    expect(projectToSimplex([0.2, 0.8])).toEqual([0.2, 0.8]);
    const p = projectToSimplex([5, -3, 0.4]);
    expect(p.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const x of p) expect(x).toBeGreaterThanOrEqual(0);
  });
});

describe("the live book against the family", () => {
  it("buys only: its loss stays inside b ln n whatever the volume does, because α ≥ 1", () => {
    const r = rng(15);
    for (let m = 0; m < 200; m++) {
      let book: BookState = { outcomes: ["YES", "NO"], q: [0, 0], b: 1200, cumVolume: 0 };
      let collected = 0;
      for (let t = 0; t < 40; t++) {
        const spend = 1 + r() * 4000;
        const fill = quote(book, r() < 0.8 ? 0 : 1, spend)!;
        collected += fill.netIn;
        book = { ...book, q: fill.qAfter, cumVolume: book.cumVolume + spend };
        expect(Math.max(...book.q) - collected).toBeLessThanOrEqual(logMaker.worstCaseLoss(2, 1200) + 1e-6);
      }
    }
  });

  it("the shown price is the gradient of the cost only while α = 1; after volume a share costs more than it", () => {
    const q = [2637, 0];
    expect(calculateDLLMSRMarginalCost(q[0]!, q, 1200, 0)).toBeCloseTo(calculateDLLMSRPrice(q[0]!, q, 1200), 12);
    expect(calculateDLLMSRMarginalCost(q[0]!, q, 1200, 3000)).toBeGreaterThan(calculateDLLMSRPrice(q[0]!, q, 1200));
  });

  it("OPEN DECISION, pinned: on a busy book a winning favourite can pay back less than was staked", () => {
    // 90% favourite, 3,000 MADx traded: α = 1.174, so a share costs about 1.06 and pays 1. Changing α is the
    // founder's call; when it changes, this test changes with it.
    const fill = quote({ outcomes: ["YES", "NO"], q: [2637, 0], b: 1200, cumVolume: 3000 }, 0, 10)!;
    expect(fill.shares).toBeLessThan(10);
  });
});
