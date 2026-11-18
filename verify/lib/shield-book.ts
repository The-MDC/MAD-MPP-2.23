/**
 * The Shield priced off the book (maths file §17, M4). A PROPOSAL, library only: calculateShieldPremium and the
 * premiumTier dial are untouched, and the 2%–4% band (a canonical constant) is not changed here. Lifting the band is
 * the founder's decision.
 *
 * TODAY. Premium = Stake × P(win) × σ × 0.35, clamped into 2%–4% of stake, with a dial the trader can move inside the
 * band. A flat band is adverse selection: the traders who opt in are the ones who expect to lose, and the premium does
 * not rise with P(loss). A dial is a knob on the trader's surface.
 *
 * PROPOSED. The premium is the book-implied expected payout, computed server-side:
 *
 *   premium rate = P(loss | book) × recovery × (1 + margin)
 *
 * P(loss) is read from the book's own price (1 − price of the side the trader holds). The trader sees one premium and one
 * recovery %. `margin` is calibration and stays server-side; the tests below use illustrative values only.
 *
 * Rates are per unit of stake. Break-even: at premium p and recovery r the Shield breaks even where P(loss) = p / r.
 */
import { mulberry32 } from "./revenue-model";

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** P(loss) from the book: one minus the price of the side the trader holds. */
export function pLossFromBook(priceOfMySide: number): number {
  return 1 - clamp01(priceOfMySide);
}

/** What the Shield expects to pay out per unit of stake: P(loss) × recovery. */
export function expectedPayoutRate(pLoss: number, recovery: number): number {
  return clamp01(pLoss) * Math.max(0, recovery);
}

/** The proposed premium rate: expected payout × (1 + margin). Margin below 0 is treated as 0 (never priced under cost). */
export function bookPremiumRate(pLoss: number, recovery: number, margin: number): number {
  return expectedPayoutRate(pLoss, recovery) * (1 + Math.max(0, Number.isFinite(margin) ? margin : 0));
}

/** The rule shipped today: Stake × P(win) × σ × k, clamped into the band. Rate per unit of stake. */
export function bandPremiumRate(pWin: number, sigma: number, k = 0.35, lo = 0.02, hi = 0.04): number {
  const raw = clamp01(pWin) * Math.max(0, sigma) * k;
  return Math.min(hi, Math.max(lo, raw));
}

/** The P(loss) at which a premium exactly covers the expected payout. */
export function breakEvenLossProbability(premiumRate: number, recovery: number): number {
  return recovery > 0 ? premiumRate / recovery : Infinity;
}

export type ShieldPolicy =
  | { kind: "band"; rate: number }
  | { kind: "book"; margin: number; /** Additive error in the book's P(loss), to test what a mis-calibrated book does. */ bias?: number };

export interface ShieldSimInput {
  n: number;
  seed: number;
  recovery: number;
  /** How much more than its expected payout a trader will pay for protection (0 = risk neutral). */
  riskAversion: number;
  policy: ShieldPolicy;
  /**
   * Half-width of what a trader knows that the book does not: the trader's true P(loss) is the book's plus a draw from
   * U(-w, w). 0 (the default) means the book is efficient for everyone. Above 0 a book-priced premium is still adversely
   * selected, by exactly the information edge: only traders who know the book underestimates their loss find it cheap.
   */
  informationNoise?: number;
}

export interface ShieldSimResult {
  optIns: number;
  revenue: number;
  payouts: number;
  net: number;
  /** net / revenue; 0 when nothing was sold. */
  marginOnRevenue: number;
  /** Mean P(loss) among the traders who opted in. */
  meanPLossOptedIn: number;
}

/**
 * Adverse-selection simulation (the exit test for M4). Each trader has a true P(loss) drawn uniformly from (0.05, 0.95),
 * sees a premium (priced from the BOOK's P(loss), which equals the true one unless `informationNoise` is set), and opts in when the premium is at most what the protection is worth to them: expected payout ×
 * (1 + riskAversion). Losses are then drawn from the true P(loss). Per unit of stake; deterministic for a seed.
 */
export function simulateShield(input: ShieldSimInput): ShieldSimResult {
  const rnd = mulberry32(input.seed);
  let optIns = 0;
  let revenue = 0;
  let payouts = 0;
  let sumP = 0;
  for (let i = 0; i < input.n; i++) {
    const pBook = 0.05 + 0.9 * rnd();
    const w = Math.max(0, input.informationNoise ?? 0);
    const p = w > 0 ? clamp01(pBook + (2 * rnd() - 1) * w) : pBook; // the trader's true P(loss)
    const loss = rnd() < p;
    const premium =
      input.policy.kind === "band"
        ? input.policy.rate
        : bookPremiumRate(clamp01(pBook + (input.policy.bias ?? 0)), input.recovery, input.policy.margin);
    const worth = expectedPayoutRate(p, input.recovery) * (1 + Math.max(0, input.riskAversion));
    if (premium > worth) continue;
    optIns++;
    revenue += premium;
    sumP += p;
    if (loss) payouts += input.recovery;
  }
  const net = revenue - payouts;
  return {
    optIns,
    revenue,
    payouts,
    net,
    marginOnRevenue: revenue > 0 ? net / revenue : 0,
    meanPLossOptedIn: optIns > 0 ? sumP / optIns : 0,
  };
}
