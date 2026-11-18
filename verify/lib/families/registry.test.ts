import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { MARKET_TYPES } from "../market-classifier";
import { CLASS_OF_TYPE } from "../market-view";
import { FAMILIES, PLANNED_FAMILIES, familyOf, modeEnvFor } from "./index";

describe("family registry", () => {
  it("has exactly one manifest per market type, in MARKET_TYPES order", () => {
    expect(FAMILIES.map((f) => f.id)).toEqual([...MARKET_TYPES]);
  });

  it("agrees with CLASS_OF_TYPE on the class of every type", () => {
    for (const f of FAMILIES) expect(f.cls).toBe(CLASS_OF_TYPE[f.id as keyof typeof CLASS_OF_TYPE]);
  });

  it("gives every family a unique, well-formed kill-switch variable", () => {
    const all = [...FAMILIES, ...PLANNED_FAMILIES];
    const names = all.map((f) => f.modeEnv);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^FAMILY_[A-Z_]+_MODE$/);
    expect(modeEnvFor("zliar")).toBe("FAMILY_ZLIAR_MODE");
  });

  it("keeps planned families apart from live types", () => {
    const live = new Set<string>(MARKET_TYPES);
    for (const p of PLANNED_FAMILIES) expect(live.has(p.id)).toBe(false);
    expect(PLANNED_FAMILIES.map((p) => p.id).sort()).toEqual(["ladder", "over_under", "versus"]);
  });

  it("declares settlement consistently with class: perpetual-class families never settle", () => {
    for (const f of FAMILIES) if (f.cls === "perp") expect(f.settlement).toBe("never_settles");
  });

  it("marks Over/Under as event_contract (it needs a jurisdiction gate) and everything live as entertainment_engagement", () => {
    expect(familyOf("over_under")?.regulatoryClass).toBe("event_contract");
    for (const f of FAMILIES) expect(f.regulatoryClass).toBe("entertainment_engagement");
  });

  it("gives every family a one-line summary for the 'How this market works' card", () => {
    for (const f of [...FAMILIES, ...PLANNED_FAMILIES]) {
      expect(f.summary.length).toBeGreaterThan(20);
      expect(f.summary.length).toBeLessThan(200);
    }
  });
});

describe("layering (MASTER S19, structure rule 1)", () => {
  const dir = __dirname;
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

  it("scans the family folder (a green gate must be looking at something)", () => {
    expect(files.length).toBeGreaterThanOrEqual(2);
  });

  it("imports nothing from app/ or components/", () => {
    for (const f of files) {
      const src = readFileSync(path.join(dir, f), "utf8");
      expect(src).not.toMatch(/from\s+["'](@\/)?(\.\.\/)*(app|components)\//);
    }
  });

  it("no manifest imports a sibling family module, only the shared manifest and registry files", () => {
    for (const f of files) {
      const src = readFileSync(path.join(dir, f), "utf8");
      const imports = [...src.matchAll(/from\s+["'](\.\/[^"']+)["']/g)].map((m) => m[1]);
      for (const i of imports) expect(["./manifest", "./index"]).toContain(i);
    }
  });
});
