/**
 * The registry of market families. Replaces the hand-listed fan-out (`MARKET_TYPES` is read by 17 files today): a
 * consumer that needs a value per family iterates `FAMILIES`, and a new family is one entry here.
 *
 * Statuses are read from the coverage audit in docs/MAD_GAMBIT_MASTER.md (2026-11-18); change them only with the audit.
 */
import { MARKET_TYPES, type MarketType } from "../market-classifier";
import { CLASS_OF_TYPE } from "../market-view";
import { modeEnvFor, type FamilyManifest, type PlannedFamilyId } from "./manifest";

export * from "./manifest";

type Entry = Pick<FamilyManifest, "label" | "regulatoryClass" | "settlement" | "status" | "summary">;

const TYPES: Readonly<Record<MarketType, Entry>> = {
  progression: { label: "Progression", regulatoryClass: "entertainment_engagement", settlement: "resolves", status: "partial", summary: "A short structured arc: stage after stage until the last resolves." },
  saga: { label: "Saga", regulatoryClass: "entertainment_engagement", settlement: "resolves", status: "partial", summary: "A long-running story priced act by act, resolving on a defined milestone." },
  zliar: { label: "Z-Liar", regulatoryClass: "entertainment_engagement", settlement: "never_settles", status: "partial", summary: "How much of what a subject says survives checking. A score of claims, never a verdict on a person." },
  epiphany: { label: "Epiphany", regulatoryClass: "entertainment_engagement", settlement: "never_settles", status: "partial", summary: "Persistence of a mental model, adage or law of life. No fixed expiry." },
  perp: { label: "Perpetual", regulatoryClass: "entertainment_engagement", settlement: "never_settles", status: "partial", summary: "A continuous position on a storyline that has no clean end." },
  gossipcop: { label: "Gossip-Cop", regulatoryClass: "entertainment_engagement", settlement: "never_settles", status: "partial", summary: "A long-arc gossip saga that rolls while the circus stays live." },
  faces: { label: "Five Faces", regulatoryClass: "entertainment_engagement", settlement: "never_settles", status: "partial", summary: "A continuous read on how a public persona is perceived." },
  zeitgeist: { label: "Zeitgeist", regulatoryClass: "entertainment_engagement", settlement: "never_settles", status: "partial", summary: "A continuous read on what the culture is paying attention to." },
};

/** Families the audit names that are not yet a `MarketType`. They have a manifest so the registry can say they are planned. */
const PLANNED: Readonly<Record<PlannedFamilyId, Entry>> = {
  over_under: { label: "Over/Under", regulatoryClass: "event_contract", settlement: "resolves", status: "contract_only", summary: "Whether a published figure lands at or above a threshold. A contract exists; the app has no path to it yet." },
  versus: { label: "VERSUS", regulatoryClass: "entertainment_engagement", settlement: "never_settles", status: "spec_only", summary: "The gap between two storylines. Opens only when the two series are statistically tied." },
  ladder: { label: "Ladder", regulatoryClass: "entertainment_engagement", settlement: "resolves", status: "spec_only", summary: "How far, not whether: rungs that roll up as each resolves." },
};

function build(id: FamilyManifest["id"], e: Entry, cls: FamilyManifest["cls"]): FamilyManifest {
  return { id, cls, apiVersion: "v1", container: "web", modeEnv: modeEnvFor(id), ...e };
}

/** One manifest per `MarketType`, in `MARKET_TYPES` order. */
export const FAMILIES: readonly FamilyManifest[] = MARKET_TYPES.map((t) => build(t, TYPES[t], CLASS_OF_TYPE[t]));

/** Planned families, kept apart so nothing mistakes them for a live type. */
export const PLANNED_FAMILIES: readonly FamilyManifest[] = (Object.keys(PLANNED) as PlannedFamilyId[]).map((id) =>
  build(id, PLANNED[id], id === "over_under" ? "prediction" : id === "versus" ? "perp" : "prediction"),
);

export function familyOf(id: string): FamilyManifest | undefined {
  return FAMILIES.find((f) => f.id === id) ?? PLANNED_FAMILIES.find((f) => f.id === id);
}
