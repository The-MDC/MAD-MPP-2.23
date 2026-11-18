import { describe, it, expect } from "vitest";
import { entryAllowed, exitAllowed, familyMode, listedForDiscovery, restingNotice, type FamilyMode } from "./family-switch";

describe("familyMode", () => {
  it("is live when nothing is set", () => {
    expect(familyMode("zliar", {})).toBe("live");
    expect(familyMode("zliar", { FAMILY_ZLIAR_MODE: "" })).toBe("live");
  });

  it("reads the variable for that family only, case-insensitively", () => {
    const env = { FAMILY_ZLIAR_MODE: "Frozen", FAMILY_SAGA_MODE: "off" };
    expect(familyMode("zliar", env)).toBe("frozen");
    expect(familyMode("saga", env)).toBe("off");
    expect(familyMode("progression", env)).toBe("live");
  });

  it("fails safe: an unrecognised value freezes entries rather than allowing them", () => {
    expect(familyMode("zliar", { FAMILY_ZLIAR_MODE: "enabled" })).toBe("frozen");
    expect(familyMode("zliar", { FAMILY_ZLIAR_MODE: "ture" })).toBe("frozen");
  });
});

describe("the invariants", () => {
  const modes: FamilyMode[] = ["live", "frozen", "off"];

  it("exits are allowed in every mode (never trap a user)", () => {
    for (const m of modes) expect(exitAllowed(m)).toBe(true);
  });

  it("only a live family accepts new positions", () => {
    expect(modes.filter(entryAllowed)).toEqual(["live"]);
  });

  it("only an off family is hidden from discovery", () => {
    expect(modes.filter((m) => !listedForDiscovery(m))).toEqual(["off"]);
  });
});

describe("restingNotice", () => {
  it("is null for a live family", () => {
    expect(restingNotice("Z-Liar", "live")).toBeNull();
  });

  it("says the family is resting and that exits stay open, and never reads as a failure", () => {
    for (const m of ["frozen", "off"] as const) {
      const n = restingNotice("Z-Liar", m)!;
      expect(n.title).toBe("Z-Liar is resting");
      expect(n.body).toMatch(/exit/i);
      expect(n.body.toLowerCase()).not.toMatch(/error|failed|down|broken/);
    }
  });
});
