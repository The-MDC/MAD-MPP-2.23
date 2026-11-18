/**
 * Family manifests: one record per market family, the single place that says what a family is, how it settles, how it is
 * switched off, and which container runs it. MASTER S19, structure rule 1.
 *
 * LAYERING. This folder holds data and pure functions only. It must not import from `app/` or `components/`, and one
 * family's manifest must not import another's; families meet only through the kernel (book, fee split, exposure gate,
 * ledger, resolution). `registry.test.ts` enforces both.
 */
import type { MarketType } from "../market-classifier";
import type { MarketClass } from "../market-view";

/** How a family is regulated for the person using it (MASTER R8). */
export type RegulatoryClass =
  /** Entertainment engagement: culture, satire, persistence of a belief. The product's stated lane. */
  | "entertainment_engagement"
  /** An event contract on a regulated-style outcome. Needs a jurisdiction gate before it opens. */
  | "event_contract";

/** How far the family exists today (MASTER, "Market-type coverage audit"). */
export type FamilyStatus = "built" | "partial" | "label_only" | "contract_only" | "spec_only";

export interface FamilyManifest {
  readonly id: MarketType | PlannedFamilyId;
  readonly label: string;
  readonly cls: MarketClass;
  readonly regulatoryClass: RegulatoryClass;
  /** `resolves` ends in a payout vector; `never_settles` rolls while the subject stays live (a perpetual). */
  readonly settlement: "resolves" | "never_settles";
  readonly status: FamilyStatus;
  /** Environment variable read by `familyMode` (see lib/family-switch.ts). */
  readonly modeEnv: string;
  /** The API version this family's routes are served under. */
  readonly apiVersion: "v1";
  /** Where it runs: the shared web image, or its own container image target. */
  readonly container: "web" | "family";
  /** One line shown on the "How this market works" card, generated from here so docs and UI cannot drift. */
  readonly summary: string;
}

export type PlannedFamilyId = "over_under" | "versus" | "ladder";

export const modeEnvFor = (id: string): string => `FAMILY_${id.toUpperCase()}_MODE`;
