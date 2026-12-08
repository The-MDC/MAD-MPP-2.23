import { describe, expect, it } from "vitest";
import { chooseArm, describeArm, isKnownArm, styleArms, styleOf, weakArms, type Stats } from "@/lib/concierge-bandit";
import { bankFor, isMarketBanter, REPLIES, TONES, withRegen } from "@/lib/concierge-replies";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("concierge bandit", () => {
  it("mostly picks the arm visitors vote up, and still tries the other", () => {
    const rand = seeded(7);
    const stats: Stats = { a: { up: 18, down: 2 }, b: { up: 6, down: 6 } };
    const counts = { a: 0, b: 0 };
    for (let i = 0; i < 2000; i++) counts[chooseArm(["a", "b"] as const, stats, rand)]++;
    expect(counts.a).toBeGreaterThan(1700);
    expect(counts.b).toBeGreaterThan(0);
  });

  it("tries every style when nothing is known yet", () => {
    const rand = seeded(11);
    const arms = styleArms("Satirical");
    const seen = new Set(Array.from({ length: 400 }, () => chooseArm(arms, {}, rand)));
    expect(seen.size).toBe(arms.length);
    expect(styleOf("style:Analytical:steps")).toBe("steps");
  });

  it("only accepts arms it can have issued", () => {
    expect(isKnownArm(styleArms("Analytical")[0], [])).toBe(true);
    expect(isKnownArm(bankFor("Satirical", 0.9)[0].arm, [])).toBe(true);
    expect(isKnownArm("kb:fees", ["Fees"])).toBe(true);
    expect(isKnownArm("kb:nope", ["Fees"])).toBe(false);
    expect(isKnownArm("style:Satirical:hack", ["Fees"])).toBe(false);
  });

  it("reports the arms voted down", () => {
    const weak = weakArms({ "kb:fees": { up: 1, down: 5 }, good: { up: 5, down: 1 }, thin: { up: 0, down: 2 } });
    expect(weak.map((w) => w.arm)).toEqual(["kb:fees"]);
    expect(describeArm("bank:Satirical:low:0")).toBe("banked line 1 (Satirical tone, low risk)");
  });
});

describe("concierge banked lines", () => {
  it("has a deep bank for every tone and risk band, with no repeats and no betting instructions", () => {
    const all = TONES.flatMap((t) => [...REPLIES[t].low, ...REPLIES[t].high]);
    for (const t of TONES) for (const band of ["low", "high"] as const) expect(REPLIES[t][band].length).toBeGreaterThanOrEqual(9);
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter((l) => /\b(bet small|full send|shield it|recommended|you should)\b/i.test(l))).toEqual([]);
  });

  it("treats market banter as banter and advice questions as advice", () => {
    expect(isMarketBanter("what about this market?")).toBe(true);
    expect(isMarketBanter("roast my pick")).toBe(true);
    expect(isMarketBanter("should I bet on this market?")).toBe(false);
    expect(isMarketBanter("what are the fees?")).toBe(false);
  });

  it("escalates a regenerated line without losing it", () => {
    expect(withRegen("line with $& in it", 0)).toBe("line with $& in it");
    expect(withRegen("line with $& in it", 2)).toContain("line with $& in it");
  });
});
