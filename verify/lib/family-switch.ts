/**
 * Per-family kill switch. MASTER S19, structure rule 4 and the convergent finding of the perspective pass:
 * a family can be frozen at once, and **exits stay open** (never trap a user).
 *
 *   live    entries and exits allowed
 *   frozen  no new positions; exits allowed; shown as "resting"
 *   off     as frozen, and the family is not listed for discovery
 *
 * Read from `FAMILY_<ID>_MODE` (for example `FAMILY_ZLIAR_MODE=frozen`). Unset means live. An unrecognised value freezes
 * entries rather than allowing them: a typo must fail safe, never open.
 */
export type FamilyMode = "live" | "frozen" | "off";

export function familyMode(id: string, env: Record<string, string | undefined> = process.env): FamilyMode {
  const raw = env[`FAMILY_${id.toUpperCase()}_MODE`];
  if (raw === undefined || raw.trim() === "") return "live";
  const v = raw.trim().toLowerCase();
  if (v === "live" || v === "frozen" || v === "off") return v;
  return "frozen";
}

export const entryAllowed = (mode: FamilyMode): boolean => mode === "live";

/** Exits are allowed in every mode. This is an invariant, tested, not a configuration. */
export const exitAllowed = (mode: FamilyMode): boolean => {
  void mode; // the argument is part of the signature so a caller cannot forget to pass the mode; it never changes the answer
  return true;
};

export const listedForDiscovery = (mode: FamilyMode): boolean => mode !== "off";

/** Copy for a family that is not live: why, and that exits stay open. Never reads as a failure. */
export function restingNotice(label: string, mode: FamilyMode): { readonly title: string; readonly body: string } | null {
  if (mode === "live") return null;
  return {
    title: `${label} is resting`,
    body: "New positions are paused. You can still sell and exit any position you hold here, and the other markets are unaffected.",
  };
}
