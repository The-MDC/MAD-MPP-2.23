/**
 * Four-year revenue model for the culture and entertainment slice of prediction and conviction markets.
 *
 * WHAT THIS IS. A pure, deterministic projection built from (1) reported benchmark data on the two leading venues,
 * (2) the platform's own fee and risk maths (`splitFee`, DL-LMSR, the Shield), and (3) explicit assumptions. It is a
 * method and a range, NOT a forecast, and nothing here is a traction claim. Every input carries a status:
 * `reported` (taken from a named source), `derived` (computed from reported inputs), or `assumed` (a judgement,
 * changeable in one place). Nothing touches the database or the network.
 *
 * UNITS. The venues report NOTIONAL taker volume: every contract counted at its $1 payout. The platform's fee applies to
 * the DOLLARS STAKED (`splitFee(volume)`), so notional is converted with `stakeToNotional` before any fee is taken.
 *
 * WHAT IT ADDS TO THE FEE WATERFALL. Two risk costs the revenue lines do not show:
 *   - the house's DL-LMSR inventory loss, bounded per market by α(V)·b·ln(n);
 *   - the Shield, whose premium (2% to 4%) is set against a recovery of 28.8% to 60% of a lost stake, so its expected
 *     margin per opted-in dollar is  premium − recovery × P(loss)  and is negative unless P(loss) < premium / recovery.
 * Source of the contract: MASTER, "Revenue model, Years 1 to 4".
 */
import { PLATFORM, calculateVolumeScalingAlpha, splitFee } from "./gambit-game-math";

export type EvidenceStatus = "reported" | "derived" | "assumed";

export interface Benchmark {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly unit: string;
  readonly source: string;
  readonly asOf: string;
  readonly status: EvidenceStatus;
}

/** Monthly NOTIONAL taker volume in US$ millions, by category: Kalshi then Polymarket (Polymarket includes Polymarket US).
 *  Order within each venue: sports, politics, crypto, other. Source: Pew Research Center analysis of data from The Block,
 *  published 2026-09-23 (accessed September 2026); "other" holds culture and entertainment among much else. */
export interface PewMonth {
  readonly month: string;
  readonly kalshi: readonly [number, number, number, number];
  readonly polymarket: readonly [number, number, number, number];
}

export const PEW_MONTHLY: readonly PewMonth[] = [
  { month: "2025-01", kalshi: [7.7, 82.3, 31.3, 53.6], polymarket: [1552.1, 537.5, 165.8, 395.6] },
  { month: "2025-02", kalshi: [37.5, 42.5, 36.9, 69.6], polymarket: [953.8, 294.1, 163.4, 119.5] },
  { month: "2025-03", kalshi: [405.9, 30.9, 31.0, 53.4], polymarket: [439.5, 317.6, 129.4, 333.1] },
  { month: "2025-04", kalshi: [296.8, 39.0, 31.4, 93.2], polymarket: [339.2, 547.7, 155.4, 270.5] },
  { month: "2025-05", kalshi: [509.3, 23.9, 29.7, 101.5], polymarket: [302.1, 625.6, 175.6, 169.5] },
  { month: "2025-06", kalshi: [619.8, 37.9, 37.4, 86.7], polymarket: [290.6, 657.2, 256.6, 126.9] },
  { month: "2025-07", kalshi: [541.7, 33.9, 61.2, 103.6], polymarket: [326.0, 221.4, 290.6, 437.5] },
  { month: "2025-08", kalshi: [657.6, 27.2, 97.5, 92.1], polymarket: [384.0, 289.8, 319.3, 110.2] },
  { month: "2025-09", kalshi: [2561.8, 40.5, 99.1, 162.2], polymarket: [676.7, 528.9, 288.1, 151.9] },
  { month: "2025-10", kalshi: [3953.7, 133.1, 125.0, 186.1], polymarket: [1427.6, 1281.5, 799.6, 595.0] },
  { month: "2025-11", kalshi: [5256.8, 234.7, 128.9, 189.5], polymarket: [1749.5, 855.7, 1028.0, 697.3] },
  { month: "2025-12", kalshi: [5995.1, 82.6, 184.7, 321.7], polymarket: [2071.3, 1214.3, 1436.8, 676.1] },
  { month: "2026-01", kalshi: [8519.7, 259.9, 340.2, 434.5], polymarket: [3382.8, 2098.5, 1819.5, 639.7] },
  { month: "2026-02", kalshi: [8522.6, 297.8, 793.3, 822.7], polymarket: [3219.4, 1964.0, 2399.4, 622.9] },
  { month: "2026-03", kalshi: [9962.9, 194.6, 1211.2, 1626.4], polymarket: [5007.2, 2547.3, 2923.5, 796.0] },
  { month: "2026-04", kalshi: [11519.2, 204.9, 1358.1, 1725.6], polymarket: [4729.0, 2488.7, 1873.2, 1178.9] },
  { month: "2026-05", kalshi: [12981.4, 213.1, 1882.2, 1737.1], polymarket: [5037.4, 1435.0, 1333.2, 1040.9] },
  { month: "2026-06", kalshi: [26610.4, 261.2, 4012.8, 2118.2], polymarket: [11381.0, 1263.9, 1649.3, 448.8] },
  { month: "2026-07", kalshi: [31395.7, 169.2, 6101.1, 2437.1], polymarket: [10618.5, 726.8, 1154.1, 391.0] },
];

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/** Combined notional volume of a month, US$ millions. */
export function monthTotal(m: PewMonth): number {
  return sum(m.kalshi) + sum(m.polymarket);
}

/** Combined "other" (the bucket that holds culture and entertainment), US$ millions. */
export function monthOther(m: PewMonth): number {
  return (m.kalshi[3] ?? 0) + (m.polymarket[3] ?? 0);
}

/** Share of "other" in the whole, across a window of months (inclusive indexes into PEW_MONTHLY). */
export function otherShare(from: number, to: number): number {
  const w = PEW_MONTHLY.slice(from, to + 1);
  return sum(w.map(monthOther)) / sum(w.map(monthTotal));
}

/** 2026 calendar-year notional estimate, US$ billions: reported January to July, Pew's reported August ($47B),
 *  and September to December held at the August level (an assumption: no later month is reported). */
export function notional2026Estimate(): { readonly reportedYtd: number; readonly augustReported: number; readonly estimate: number } {
  const ytd = sum(PEW_MONTHLY.filter((m) => m.month.startsWith("2026-")).map(monthTotal)) / 1000;
  const aug = 47;
  return { reportedYtd: ytd, augustReported: aug, estimate: ytd + aug + 4 * aug };
}

export const BENCHMARKS: readonly Benchmark[] = [
  { id: "pew-may-2026", label: "Combined Kalshi + Polymarket monthly notional volume, May 2026", value: 26, unit: "US$ billions", source: "Pew Research Center, 2026-09-23, from The Block", asOf: "2026-05", status: "reported" },
  { id: "pew-jul-2026", label: "Combined monthly notional volume, July 2026", value: 53, unit: "US$ billions", source: "Pew Research Center, 2026-09-23, from The Block", asOf: "2026-07", status: "reported" },
  { id: "pew-aug-2026", label: "Combined monthly notional volume, August 2026", value: 47, unit: "US$ billions", source: "Pew Research Center, 2026-09-23", asOf: "2026-08", status: "reported" },
  { id: "pew-user-spend", label: "Average Polymarket trader spend over the 42-day study window", value: 600, unit: "US$", source: "Pew Research Center, 2026-07-22", asOf: "2026-07", status: "reported" },
  { id: "pew-user-trades", label: "Median Polymarket trader: trades in the window (10 active days)", value: 46, unit: "trades", source: "Pew Research Center, 2026-07-22", asOf: "2026-07", status: "reported" },
  { id: "kalshi-arr-jul", label: "Kalshi annualised revenue, July 2026 (fees)", value: 4000, unit: "US$ millions", source: "Dealroom summarising The Information", asOf: "2026-07", status: "reported" },
  { id: "kalshi-arr-2025", label: "Kalshi annualised revenue, end of 2025", value: 735, unit: "US$ millions", source: "Sacra estimate", asOf: "2025-12", status: "reported" },
  { id: "kalshi-opex-jun", label: "Kalshi operating expenses, June 2026 (mostly marketing)", value: 300, unit: "US$ millions", source: "Dealroom summarising The Information", asOf: "2026-06", status: "reported" },
  { id: "kalshi-parlay", label: "Parlays as a share of Kalshi volume during the World Cup (about 2% before)", value: 0.5, unit: "share", source: "Sacra estimate", asOf: "2026-06", status: "reported" },
  { id: "kalshi-sports", label: "Sports as a share of Kalshi fee-generating volume, June 2026", value: 0.8, unit: "share", source: "Sacra estimate", asOf: "2026-06", status: "reported" },
  { id: "valuation-kalshi", label: "Kalshi valuation under discussion (Series G)", value: 40, unit: "US$ billions", source: "Dealroom summarising The Information", asOf: "2026-07", status: "reported" },
  { id: "valuation-polymarket", label: "Polymarket valuation under discussion", value: 20, unit: "US$ billions", source: "Dealroom; WSJ 2026-03-07", asOf: "2026-07", status: "reported" },
];

/** Kalshi's realised take on notional: annualised fee revenue over annualised July 2026 notional. Derived. */
export function kalshiRealisedTakeOnNotional(): number {
  const julyKalshi = sum((PEW_MONTHLY[PEW_MONTHLY.length - 1]?.kalshi ?? [0, 0, 0, 0]) as readonly number[]);
  return 4_000 / 12 / julyKalshi;
}

/** Spend per trader per year implied by the Pew study: US$600 over 42 days. Derived. */
export const SPEND_PER_TRADER_PER_YEAR = (600 / 42) * 365;

/* ------------------------------------------------------------------------------------------------------------------ */

export type Quad = readonly [number, number, number, number];

export interface Assumptions {
  readonly id: "low" | "base" | "high";
  readonly label: string;
  /** Calendar year of model year 1. Assumed: the real-money launch is not dated; the beta runs on play credits. */
  readonly firstCalendarYear: number;
  /** Year-on-year growth of total market notional, years 1 to 4 against the year before (2026 estimate for year 1). */
  readonly marketGrowth: Quad;
  /** Culture and entertainment share of total market notional, years 1 to 4. Assumed: a fraction of the "other" bucket. */
  readonly cultureShare: Quad;
  /** Dollars staked per dollar of notional (the average price paid per $1 contract). Assumed 0.5. */
  readonly stakeToNotional: number;
  /** The platform's share of that slice, by stake, years 1 to 4. Assumed. */
  readonly capture: Quad;
  /** Creator-made share of the platform's volume, years 1 to 4. Assumed. */
  readonly creatorMarketShare: Quad;
  /** Average creator share on creator-made markets (40% at 25,000+ followers, founder 2026-12-15). */
  readonly creatorRate: number;
  /** Average volume per market in US$. Assumed from the venues' culture listings (tens to hundreds of thousands). */
  readonly avgVolumePerMarket: number;
  /** DL-LMSR liquidity parameter b. */
  readonly lmsrB: number;
  /** Share of the worst-case LMSR loss actually realised. Assumed. */
  readonly lmsrUtilisation: number;
  /** Share of volume placed with the Shield on. Assumed. */
  readonly shieldOptIn: number;
  /** Shield premium as a share of the opted-in stake (2% to 4%). */
  readonly shieldPremium: number;
  /** Shield recovery as a share of a lost stake (28.8% standard). */
  readonly shieldRecovery: number;
  /** Probability that an opted-in stake loses. 0.5 for a fairly priced binary market. */
  readonly pLoss: number;
  /** Share of protocol keep that funds the Shield pool under the pool-capped policy (the 25% of the 35/25/10/30 split). */
  readonly shieldPoolShareOfKeep: number;
  /** Annual discount rate for present value. Assumed: a venture-stage rate. */
  readonly discountRate: number;
}

export const SCENARIOS: Readonly<Record<"low" | "base" | "high", Assumptions>> = {
  low: {
    id: "low", label: "Low", firstCalendarYear: 2027,
    marketGrowth: [0.25, 0.15, 0.1, 0.06], cultureShare: [0.010, 0.011, 0.012, 0.013], stakeToNotional: 0.5,
    capture: [0.002, 0.006, 0.012, 0.02], creatorMarketShare: [0.08, 0.18, 0.3, 0.4], creatorRate: 0.4,
    avgVolumePerMarket: 60_000, lmsrB: PLATFORM.LMSR_DEFAULT_B, lmsrUtilisation: 0.25,
    shieldOptIn: 0.1, shieldPremium: 0.03, shieldRecovery: 0.288, pLoss: 0.5, shieldPoolShareOfKeep: 0.25, discountRate: 0.25,
  },
  base: {
    id: "base", label: "Base", firstCalendarYear: 2027,
    marketGrowth: [0.55, 0.32, 0.2, 0.14], cultureShare: [0.014, 0.018, 0.023, 0.028], stakeToNotional: 0.5,
    capture: [0.005, 0.015, 0.03, 0.05], creatorMarketShare: [0.1, 0.25, 0.4, 0.5], creatorRate: 0.4,
    avgVolumePerMarket: 60_000, lmsrB: PLATFORM.LMSR_DEFAULT_B, lmsrUtilisation: 0.25,
    shieldOptIn: 0.15, shieldPremium: 0.03, shieldRecovery: 0.288, pLoss: 0.5, shieldPoolShareOfKeep: 0.25, discountRate: 0.25,
  },
  high: {
    id: "high", label: "High", firstCalendarYear: 2027,
    marketGrowth: [1.0, 0.55, 0.32, 0.22], cultureShare: [0.018, 0.026, 0.036, 0.048], stakeToNotional: 0.5,
    capture: [0.01, 0.03, 0.06, 0.1], creatorMarketShare: [0.12, 0.3, 0.45, 0.55], creatorRate: 0.4,
    avgVolumePerMarket: 60_000, lmsrB: PLATFORM.LMSR_DEFAULT_B, lmsrUtilisation: 0.25,
    shieldOptIn: 0.2, shieldPremium: 0.03, shieldRecovery: 0.288, pLoss: 0.5, shieldPoolShareOfKeep: 0.25, discountRate: 0.25,
  },
};

export interface YearResult {
  readonly year: 1 | 2 | 3 | 4;
  readonly calendarYear: number;
  /** Total market notional, US$ billions. */
  readonly marketNotionalB: number;
  /** Culture and entertainment slice, notional then stakes, US$ billions. */
  readonly cultureNotionalB: number;
  readonly cultureStakesB: number;
  /** The platform's staked volume, US$ millions. */
  readonly volumeM: number;
  readonly grossFeesM: number;
  readonly creatorsM: number;
  readonly communityM: number;
  readonly protocolKeepM: number;
  /** House DL-LMSR inventory loss, US$ millions. */
  readonly lmsrSubsidyM: number;
  /** Shield net cost as specified (uncapped) and under the pool-capped policy, US$ millions. */
  readonly shieldNetAsSpecifiedM: number;
  readonly shieldNetCappedM: number;
  /** Protocol keep after the LMSR subsidy and the Shield: as specified and pool-capped, US$ millions. */
  readonly contributionAsSpecifiedM: number;
  readonly contributionCappedM: number;
  /** Platform volume as a share of the culture slice (stakes). */
  readonly shareOfSlice: number;
  /** Active traders implied at the Pew median spend per trader. */
  readonly impliedTraders: number;
}

export interface Projection {
  readonly assumptions: Assumptions;
  readonly years: readonly [YearResult, YearResult, YearResult, YearResult];
  readonly cumulativeProtocolKeepM: number;
  readonly pvContributionCappedM: number;
}

const idx = (i: number): 0 | 1 | 2 | 3 => (i === 0 ? 0 : i === 1 ? 1 : i === 2 ? 2 : 3);

/** Worst-case house loss on one n-outcome market at volume v: α(v)·b·ln(n). */
export function lmsrWorstCaseLoss(b: number, n: number, v: number): number {
  return calculateVolumeScalingAlpha(v) * b * Math.log(n);
}

/** Volume per market at which fees equal the worst-case loss: the break-even depth of one binary market. */
export function lmsrBreakEvenVolume(b: number, avgVolume: number): number {
  const fee = PLATFORM.FEE_BPS / 10_000;
  return lmsrWorstCaseLoss(b, 2, avgVolume) / fee;
}

/** The loss probability above which the Shield loses money per opted-in dollar: premium / recovery. */
export function shieldBreakEvenLossProbability(premium: number, recovery: number): number {
  return premium / recovery;
}

export function project(a: Assumptions, notional2026B: number = notional2026Estimate().estimate): Projection {
  const rows: YearResult[] = [];
  let market = notional2026B;
  let cumKeep = 0;
  let pv = 0;
  for (let i = 0; i < 4; i++) {
    const k = idx(i);
    market *= 1 + a.marketGrowth[k];
    const cultureNotional = market * a.cultureShare[k];
    const cultureStakes = cultureNotional * a.stakeToNotional;
    const volume = cultureStakes * 1e9 * a.capture[k]; // US$
    const m = a.creatorMarketShare[k];
    const creatorSide = splitFee(volume * m, a.creatorRate * 10_000);
    const platformSide = splitFee(volume * (1 - m), 0);
    const gross = creatorSide.grossFee + platformSide.grossFee;
    const creators = creatorSide.creatorCut + platformSide.creatorCut;
    const community = creatorSide.communityCut + platformSide.communityCut;
    const keep = creatorSide.protocolCut + platformSide.protocolCut;

    const marketsOpened = a.avgVolumePerMarket > 0 ? volume / a.avgVolumePerMarket : 0;
    const subsidy = marketsOpened * lmsrWorstCaseLoss(a.lmsrB, 2, a.avgVolumePerMarket) * a.lmsrUtilisation;

    const optedIn = volume * a.shieldOptIn;
    const shieldSpec = optedIn * (a.shieldRecovery * a.pLoss - a.shieldPremium);
    const shieldCapped = Math.min(shieldSpec, keep * a.shieldPoolShareOfKeep);

    const contribSpec = keep - subsidy - shieldSpec;
    const contribCapped = keep - subsidy - shieldCapped;
    cumKeep += keep;
    pv += contribCapped / Math.pow(1 + a.discountRate, i + 1);

    rows.push({
      year: (i + 1) as 1 | 2 | 3 | 4,
      calendarYear: a.firstCalendarYear + i,
      marketNotionalB: market,
      cultureNotionalB: cultureNotional,
      cultureStakesB: cultureStakes,
      volumeM: volume / 1e6,
      grossFeesM: gross / 1e6,
      creatorsM: creators / 1e6,
      communityM: community / 1e6,
      protocolKeepM: keep / 1e6,
      lmsrSubsidyM: subsidy / 1e6,
      shieldNetAsSpecifiedM: shieldSpec / 1e6,
      shieldNetCappedM: shieldCapped / 1e6,
      contributionAsSpecifiedM: contribSpec / 1e6,
      contributionCappedM: contribCapped / 1e6,
      shareOfSlice: a.capture[k],
      impliedTraders: volume / SPEND_PER_TRADER_PER_YEAR,
    });
  }
  return {
    assumptions: a,
    years: rows as unknown as readonly [YearResult, YearResult, YearResult, YearResult],
    cumulativeProtocolKeepM: cumKeep / 1e6,
    pvContributionCappedM: pv / 1e6,
  };
}

/* ------------------------------------------------------------------------------------------------------------------ */

export type Driver = "marketGrowth" | "cultureShare" | "capture" | "creatorMarketShare" | "shieldOptIn" | "lmsrUtilisation" | "stakeToNotional";

/** One-at-a-time sensitivity of Year 4 protocol keep and capped contribution to a multiplicative change in one driver. */
export function sensitivity(a: Assumptions, factor: number): readonly { readonly driver: Driver; readonly keepM: number; readonly contributionCappedM: number }[] {
  const scale = (q: Quad): Quad => [q[0] * factor, q[1] * factor, q[2] * factor, q[3] * factor];
  const variants: readonly [Driver, Assumptions][] = [
    ["marketGrowth", { ...a, marketGrowth: scale(a.marketGrowth) }],
    ["cultureShare", { ...a, cultureShare: scale(a.cultureShare) }],
    ["capture", { ...a, capture: scale(a.capture) }],
    ["creatorMarketShare", { ...a, creatorMarketShare: scale(a.creatorMarketShare) }],
    ["shieldOptIn", { ...a, shieldOptIn: a.shieldOptIn * factor }],
    ["lmsrUtilisation", { ...a, lmsrUtilisation: a.lmsrUtilisation * factor }],
    ["stakeToNotional", { ...a, stakeToNotional: a.stakeToNotional * factor }],
  ];
  return variants.map(([driver, v]) => {
    const y4 = project(v).years[3];
    return { driver, keepM: y4.protocolKeepM, contributionCappedM: y4.contributionCappedM };
  });
}

/** Seeded PRNG (mulberry32): the same seed always draws the same sequence. */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface Distribution {
  readonly p10: number;
  readonly p50: number;
  readonly p90: number;
}

function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? a;
  return a + (b - a) * (pos - lo);
}

/** Monte Carlo around the base case: lognormal multipliers on market growth, culture share, capture and Shield opt-in.
 *  Deterministic for a given seed. Returns Year 4 volume and capped contribution, US$ millions. */
export function monteCarlo(
  a: Assumptions = SCENARIOS.base,
  draws = 2000,
  seed = 2026,
  sigma: { readonly growth: number; readonly share: number; readonly capture: number; readonly shield: number } = { growth: 0.25, share: 0.3, capture: 0.5, shield: 0.4 },
): { readonly volumeM: Distribution; readonly contributionCappedM: Distribution } {
  const rng = mulberry32(seed);
  const vols: number[] = [];
  const contribs: number[] = [];
  for (let i = 0; i < draws; i++) {
    const g = Math.exp(sigma.growth * gaussian(rng));
    const s = Math.exp(sigma.share * gaussian(rng));
    const c = Math.exp(sigma.capture * gaussian(rng));
    const sh = Math.exp(sigma.shield * gaussian(rng));
    const scale = (q: Quad, f: number): Quad => [q[0] * f, q[1] * f, q[2] * f, q[3] * f];
    const draw: Assumptions = {
      ...a,
      marketGrowth: scale(a.marketGrowth, g),
      cultureShare: scale(a.cultureShare, s),
      capture: scale(a.capture, c),
      shieldOptIn: Math.min(1, a.shieldOptIn * sh),
    };
    const y4 = project(draw).years[3];
    vols.push(y4.volumeM);
    contribs.push(y4.contributionCappedM);
  }
  vols.sort((x, y) => x - y);
  contribs.sort((x, y) => x - y);
  return {
    volumeM: { p10: quantile(vols, 0.1), p50: quantile(vols, 0.5), p90: quantile(vols, 0.9) },
    contributionCappedM: { p10: quantile(contribs, 0.1), p50: quantile(contribs, 0.5), p90: quantile(contribs, 0.9) },
  };
}

/** What a stated figure implies against this model: the share of the whole culture slice (stakes) it would need. */
export function impliedShareOfSlice(statedVolume: number, a: Assumptions, year: 1 | 2 | 3 | 4): number {
  const y = project(a).years[idx(year - 1)];
  return statedVolume / (y.cultureStakesB * 1e9);
}
