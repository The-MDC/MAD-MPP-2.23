/**
 * The no-trade test (maths file §20, item 2.7). If every participant is rational and equally informed, no trade happens,
 * so every market type has to name the disagreement it monetises: differing priors, differing horizons, liquidity needs
 * or differing information. A type that cannot is decoration, and decoration carrying fee revenue is a liability.
 *
 * This table is a DESIGN CLAIM per type. `tested` is false for every entry: nothing here has been checked against
 * real trading, and it must not be quoted as a result. `informational: false` marks the types whose only honest reasons are
 * priors with no outside resolution, or entertainment: say that, and do not call it information.
 *
 * Keyed by the classifier's own MARKET_TYPES, so adding a type without naming its reason is a compile error and a failing test.
 */
import { MARKET_TYPES, type MarketType } from "./market-classifier";

export type TradeReason = "differing_priors" | "differing_horizons" | "liquidity_needs" | "differing_information" | "entertainment";

export interface TradeReasonEntry {
  readonly reasons: readonly TradeReason[];
  readonly statement: string;
  /** Whether trades have been observed to track the reason. False everywhere today. */
  readonly tested: boolean;
  /** Whether at least one reason is information about the outcome, rather than priors with no outside check or entertainment. */
  readonly informational: boolean;
}

export const FAMILY_TRADE_REASONS: Readonly<Record<MarketType, TradeReasonEntry>> = {
  progression: { reasons: ["differing_priors"], statement: "Priors on the next structured milestone.", tested: false, informational: true },
  saga: { reasons: ["differing_priors", "differing_horizons"], statement: "Priors and horizons over a long arc; conviction compounds across legs.", tested: false, informational: true },
  zliar: { reasons: ["differing_information"], statement: "Information about whether a claim will be independently corroborated.", tested: false, informational: true },
  perp: { reasons: ["differing_horizons", "liquidity_needs"], statement: "Horizons and liquidity needs on a rolling exposure.", tested: false, informational: false },
  gossipcop: { reasons: ["differing_priors", "entertainment"], statement: "Priors on hearsay persistence with no outside resolution; the other reason is entertainment.", tested: false, informational: false },
  faces: { reasons: ["differing_priors", "entertainment"], statement: "Differing readings of public conduct with no factual resolution; the other reason is entertainment.", tested: false, informational: false },
  zeitgeist: { reasons: ["differing_information"], statement: "Information about trend succession.", tested: false, informational: true },
  epiphany: { reasons: ["differing_priors", "entertainment"], statement: "Priors on the cultural persistence of a model with no outside resolution; the other reason is entertainment.", tested: false, informational: false },
};

export type SpreadInstantiation = "versus" | "perceived-vs-actual" | "cohort-dispersion";

export const SPREAD_TRADE_REASONS: Readonly<Record<SpreadInstantiation, TradeReasonEntry>> = {
  versus: { reasons: ["differing_priors", "differing_information"], statement: "Which of two storylines moves more; the gap between them is the trade.", tested: false, informational: true },
  "perceived-vs-actual": { reasons: ["differing_information"], statement: "Belief against record: the two legs resolve on different, independent evidence.", tested: false, informational: true },
  "cohort-dispersion": { reasons: ["differing_information"], statement: "One cohort against another on one question: informed cohorts reprice first (a claim under test).", tested: false, informational: true },
};

/** Types whose only reasons are priors without an outside check, or entertainment. */
export function noInformationalReason(): MarketType[] {
  return MARKET_TYPES.filter((t) => !FAMILY_TRADE_REASONS[t].informational);
}
