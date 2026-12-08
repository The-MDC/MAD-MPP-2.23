import { describe, expect, it } from "vitest";
import {
  calculateConviction,
  calculateShieldPremium,
  calculateVolumeScalingAlpha,
  garchSigma,
  shieldPremium,
  splitFee,
} from "./gambit-game-math";
import { quote } from "./lmsr-book";
import { calculateBookPrice } from "./mpp-math";

/**
 * Golden values (M0): what the TypeScript engine returns today for fixed inputs. A change that moves a price, a fee or
 * a premium fails here, so an intended change has to say so by editing the number. These are recorded outputs, not
 * proofs that the numbers are right, and they cover TypeScript only: the Kotlin and Python engines are not compared.
 *
 * THIS FILE MUST STAY UNDER `lib/` — vitest's `include` is `lib/**\/*.test.ts`.
 */
describe("golden values", () => {
  it("volatility tick", () => {
    expect(garchSigma(0.09, 0)).toBeCloseTo(0.10194707826879756, 12);
    expect(garchSigma(0.3, 0.02)).toBeCloseTo(0.2848169065004998, 12);
    expect(garchSigma(0.6, 0.5)).toBeCloseTo(0.5800369224835765, 12);
  });

  it("volume scaling", () => {
    expect(calculateVolumeScalingAlpha(0)).toBe(1);
    expect(calculateVolumeScalingAlpha(1000)).toBeCloseTo(1.150021703873966, 12);
    expect(calculateVolumeScalingAlpha(1e6)).toBeCloseTo(1.3000000217147132, 12);
  });

  it("conviction score", () => {
    expect(calculateConviction(2, 3, 1.5, 1.2, 1.1, 1.05)).toBeCloseTo(14.900614464073302, 10);
  });

  it("shield premiums", () => {
    expect(shieldPremium(1000, 0.5, 0.04)).toBeCloseTo(35, 9);
    expect(shieldPremium(1000, 0.9, 0.36)).toBeCloseTo(40, 9);
    expect(calculateShieldPremium(1000, "shielded", 0.5)).toBeCloseTo(30, 9);
  });

  it("fee waterfall on 10,000 at the 40% creator rung", () => {
    const fee = splitFee(10_000, 4000);
    expect(fee.grossFee).toBeCloseTo(188, 9);
    expect(fee.creatorCut).toBeCloseTo(75.2, 9);
    expect(fee.communityCut).toBeCloseTo(32.4864, 9);
    expect(fee.protocolCut).toBeCloseTo(80.3136, 9);
  });

  it("a fill on the book", () => {
    const fill = quote({ outcomes: ["YES", "NO"], q: [100, 50], b: 1200, cumVolume: 5000 }, 0, 250)!;
    expect(fill.alpha).toBeCloseTo(1.1849528427273834, 12);
    expect(fill.shares).toBeCloseTo(376.7952641862946, 9);
    expect(fill.priceBefore).toBeCloseTo(0.5104151598873646, 12);
    expect(fill.priceAfter).toBeCloseTo(0.5879900969281954, 12);
  });

  it("the simulator's bonding-curve price", () => {
    expect(calculateBookPrice(120, 4500, 0.85, 4.5, 10, 50)).toBeCloseTo(969.2273307021961, 9);
  });
});
