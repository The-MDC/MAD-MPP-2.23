/**
 * Fix 2: linked markets priced from one joint cost function. Tries to build a Dutch book and fails; shows the same
 * attempt succeeds against independent books.
 */
import { describe, expect, it } from "vitest";
import { C, contractPrice, familyLossBound, jointCost, payoffVector, prices, productStates, tradeContract, type JointBook } from "./index";

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Two binary markets A and B → four joint states (a, b).
const states = productStates([2, 2]);
const legA = payoffVector(states, ([a]) => (a === 0 ? 1 : 0)); // A resolves YES
const legB = payoffVector(states, ([, b]) => (b === 0 ? 1 : 0)); // B resolves YES
// A spread: pays 1 if A is YES and B is NO, 0 otherwise (the "A beats B" leg difference, kept in [0, 1]).
const spread = payoffVector(states, ([a, b]) => (a === 0 && b === 1 ? 1 : 0));
const notSpread = spread.map((x) => 1 - x);

describe("Fix 2. One joint cost function per family", () => {
  it("prices stay linear in the payoff at every state of a random walk: price(A) − price(B) = price(A − B)", () => {
    const rand = rng(7);
    let book: JointBook = { q: [0, 0, 0, 0], b: 1200 };
    const diff = legA.map((x, i) => x - legB[i]);
    for (let t = 0; t < 500; t++) {
      const v = [legA, legB, spread, notSpread][Math.floor(rand() * 4)];
      book = tradeContract(book, v, 1 + Math.floor(rand() * 200)).book;
      expect(contractPrice(book, legA) - contractPrice(book, legB)).toBeCloseTo(contractPrice(book, diff), 12);
      expect(contractPrice(book, spread) + contractPrice(book, notSpread)).toBeCloseTo(1, 12);
    }
  });

  it("no Dutch book: any bundle whose payoffs sum to a constant K costs exactly K·size, in any split or order", () => {
    const rand = rng(11);
    for (let trial = 0; trial < 200; trial++) {
      let book: JointBook = { q: states.map(() => Math.floor(rand() * 2000) - 1000), b: 1200 };
      const size = 1 + Math.floor(rand() * 300);
      // spread + notSpread pays exactly 1 in every state: buying both must cost exactly `size`, never less.
      const order = rand() < 0.5 ? [spread, notSpread] : [notSpread, spread];
      let paid = 0;
      for (const v of order) {
        const r = tradeContract(book, v, size);
        paid += r.cost;
        book = r.book;
      }
      expect(paid).toBeCloseTo(size, 7);
    }
  });

  it("the same attempt WINS against independent books: legs and spread priced separately leave a riskless gap", () => {
    // Independent books: A and B each their own binary LMSR, the spread its own binary LMSR. Push the spread book
    // down while the legs say A-YES/B-NO is likely; buying the spread cheap and selling A-YES·B-NO exposure through
    // the legs is the classic leak. Here: the spread book prices "A YES and B NO" at 0.20 while the legs imply 0.30.
    const bA = { q: [0, 0], b: 1200 };
    const bB = { q: [0, 1200 * Math.log(1.5)], b: 1200 }; // P(B YES) = 0.4
    const pA = prices(bA)[0];
    const pBno = prices(bB)[1];
    const legsImply = pA * pBno; // if A and B are independent, the legs imply 0.30
    const spreadBook = { q: [1200 * Math.log(0.2 / 0.8), 0], b: 1200 }; // its own book says 0.20
    const gap = legsImply - prices(spreadBook)[0];
    expect(gap).toBeGreaterThan(0.05); // a priced gap between two quotes of the same payoff = riskless edge
    // On the joint book the same payoff has exactly one price, so the gap is zero by construction.
    const joint: JointBook = { q: [0, 0, 0, 0], b: 1200 };
    expect(contractPrice(joint, spread)).toBeCloseTo(0.25, 12);
    expect(contractPrice(joint, legA) * contractPrice(joint, legB.map((x) => 1 - x))).toBeCloseTo(0.25, 12);
  });

  it("the maker's worst case on the joint book stays inside b·ln N for any mix of [0, 1] contracts", () => {
    const rand = rng(23);
    const contracts = [legA, legB, spread, notSpread, legA.map((x) => 1 - x), legB.map((x) => 1 - x)];
    for (let trial = 0; trial < 300; trial++) {
      let book: JointBook = { q: [0, 0, 0, 0], b: 1200 };
      let cash = 0;
      const held = [0, 0, 0, 0];
      for (let t = 0; t < 60; t++) {
        const v = contracts[Math.floor(rand() * contracts.length)];
        const size = 1 + Math.floor(rand() * 400);
        const r = tradeContract(book, v, size);
        cash += r.cost;
        book = r.book;
        for (let s = 0; s < 4; s++) held[s] += size * v[s];
      }
      const worst = Math.max(...held) - cash; // maker pays the realised state's holdings, keeps the cash
      expect(worst).toBeLessThanOrEqual(familyLossBound(1200, 4) + 1e-7);
    }
    expect(jointCost({ q: [0, 0, 0, 0], b: 1200 })).toBeCloseTo(1200 * Math.log(4), 9);
    expect(C({ q: [0, 0], b: 1200 })).toBeCloseTo(1200 * Math.log(2), 9);
  });
});
