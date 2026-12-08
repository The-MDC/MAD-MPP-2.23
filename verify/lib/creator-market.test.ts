import { describe, expect, it } from "vitest";
import { creatorSpec } from "./creator-market";
import { CREATOR_MARKET, isoDayFromNow } from "./creator-market-limits";
import { LIMITS, validateResolutionSpec } from "./resolution-spec";

const NOW = new Date("2026-11-10T12:00:00Z");
const good = {
  question: "Will the film win Best Picture at the next ceremony?",
  closesOn: isoDayFromNow(CREATOR_MARKET.MIN_DAYS, NOW),
  sources: ["https://www.oscars.org/winners", "https://apnews.com/hub/academy-awards"],
};
const errorOf = (patch: Partial<Record<keyof typeof good, unknown>>) => {
  const out = creatorSpec({ ...good, ...patch }, NOW);
  return out.ok ? null : out.error;
};

describe("creatorSpec", () => {
  it("turns a question, a close date and two websites into a spec the database accepts", () => {
    const out = creatorSpec(good, NOW);
    if (!out.ok) throw new Error(out.error);
    expect(validateResolutionSpec(out.spec, { now: NOW })).toEqual({ ok: true, errors: [] });
    expect(out.spec.evidence.map((e) => e.group)).toEqual(["oscars.org", "apnews.com"]);
    expect(out.spec.decision?.closes_at).toBe(`${good.closesOn}T23:59:59Z`);
    expect(out.spec.accepted_risks).toEqual([]);
  });

  it("accepts the earliest date the form offers, at any hour of the day", () => {
    for (const hour of ["00:00:00", "23:59:59"]) {
      const now = new Date(`2026-11-10T${hour}Z`);
      expect(creatorSpec({ ...good, closesOn: isoDayFromNow(CREATOR_MARKET.MIN_DAYS, now) }, now).ok).toBe(true);
    }
  });

  it("keeps its bounds inside the spec's own limits", () => {
    expect(CREATOR_MARKET.QUESTION_MIN).toBeGreaterThanOrEqual(LIMITS.QUESTION_MIN);
    expect(CREATOR_MARKET.QUESTION_MAX).toBeLessThanOrEqual(LIMITS.QUESTION_MAX);
    expect(CREATOR_MARKET.MIN_DAYS).toBeGreaterThan(LIMITS.MIN_TENOR_DAYS_FLOOR);
  });

  it("refuses a close that is too soon, too far or not a date", () => {
    expect(errorOf({ closesOn: isoDayFromNow(10, NOW) })).toMatch(/31 days/);
    expect(errorOf({ closesOn: isoDayFromNow(500, NOW) })).toMatch(/31 days/);
    expect(errorOf({ closesOn: "2027-02-31" })).toMatch(/Pick the day/);
    expect(errorOf({ closesOn: undefined })).toMatch(/Pick the day/);
  });

  it("needs two https links on two different websites", () => {
    expect(errorOf({ sources: [good.sources[0]] })).toMatch(/two https links/);
    expect(errorOf({ sources: ["http://oscars.org/a", good.sources[1]] })).toMatch(/two https links/);
    expect(errorOf({ sources: ["https://127.0.0.1/a", good.sources[1]] })).toMatch(/two https links/);
    expect(errorOf({ sources: ["https://localhost/a", good.sources[1]] })).toMatch(/two https links/);
    expect(errorOf({ sources: ["https://news.bbc.co.uk/a", "https://www.bbc.co.uk/b"] })).toMatch(/different websites/);
    expect(errorOf({ sources: ["https://bbc.co.uk/a", "https://itv.co.uk/b"] })).toBeNull();
  });

  it("refuses a question too short to settle", () => {
    expect(errorOf({ question: "Will it?" })).toMatch(/characters/);
  });
});
