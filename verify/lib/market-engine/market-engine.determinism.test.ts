/**
 * S23 and RULES: the engine source may not reach the wall clock, cumulative volume, the lunar phase, randomness or an
 * account attribute. This scans the engine's own files so a later edit that adds one fails here.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = path.dirname(fileURLToPath(import.meta.url));
const sources = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

/** Strip comments so the explanatory prose (which names the banned terms) is not scanned. */
function code(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const BANNED: ReadonlyArray<[RegExp, string]> = [
  [/Date\.now|new Date\b|performance\.now/, "wall clock"],
  [/cumVolume|calculateVolumeScalingAlpha|volume/i, "cumulative volume / α(V)"],
  [/getLunar|lunar|cos\(/i, "lunar L_θ"],
  [/Math\.random/, "randomness"],
  [/userMultiplier|account\w*Multiplier/, "account multiplier in a price path"],
  [/from\s+["']@\/lib\/(gambit-game-math|lmsr-book|lmsr-sell|mpp-math)["']/, "the legacy α(V) path"],
];

describe("engine source determinism (S23)", () => {
  it("finds the engine files", () => {
    expect(sources.length).toBeGreaterThanOrEqual(7);
  });

  for (const f of sources) {
    it(`${f} has no wall-clock, volume, lunar, random or account term`, () => {
      const c = code(readFileSync(path.join(dir, f), "utf8"));
      for (const [re, what] of BANNED) {
        // accountPayoff is the one place a multiplier is allowed: on a payout, never a price (S23).
        const scoped = f === "signals.ts" && what.startsWith("account") ? c.replace(/export function accountPayoff[\s\S]*?\n}\n/, "") : c;
        expect(re.test(scoped), `${f}: ${what}`).toBe(false);
      }
    });
  }
});
