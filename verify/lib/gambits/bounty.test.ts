import { describe, expect, it } from "vitest";
import { BOUNTY_POLICY, COMPONENTS, SEVERITY_BANDS, SEVERITIES, TRANSITIONS, canTransition, cleanReport, rewardProblem, type BountyStatus } from "@/lib/gambits/bounty";

const GOOD = {
  title: "Welcome grant pays twice",
  component: "madx-ledger",
  severity: "high",
  description: "Two concurrent onboard calls both read no prior welcome row and both pay the grant.",
  steps: "1. Send two POSTs at once.",
  impact: "Free credits.",
  attachments: ["https://example.com/poc.txt"],
};

describe("severity bands", () => {
  it("are contiguous, rising and priced in dollars at $0.0001 a GamBit", () => {
    let prevHi = 0;
    for (const s of SEVERITIES) {
      const [lo, hi] = SEVERITY_BANDS[s];
      expect(lo).toBeLessThan(hi);
      expect(lo).toBeGreaterThanOrEqual(prevHi);
      prevHi = hi;
    }
    expect(SEVERITY_BANDS.low[0] / 10_000).toBe(10); // $10
    expect(SEVERITY_BANDS.critical[1] / 10_000).toBe(5_000); // $5,000
  });

  it("a reward must sit inside the final severity's band", () => {
    expect(rewardProblem("low", 100_000)).toBeNull();
    expect(rewardProblem("low", 99_999)).toMatch(/low reward/);
    expect(rewardProblem("medium", 2_500_001)).toMatch(/medium reward/);
    expect(rewardProblem("critical", 50_000_000)).toBeNull();
    expect(rewardProblem("high", 3_000_000.5)).toMatch(/whole number/);
  });
});

describe("the triage state machine", () => {
  it("moves forward only, and rewarded, duplicate, invalid and wont_fix are final", () => {
    expect(canTransition("submitted", "triaged")).toBe(true);
    expect(canTransition("triaged", "accepted")).toBe(true);
    expect(canTransition("accepted", "rewarded")).toBe(true);
    expect(canTransition("fixed", "rewarded")).toBe(true);
    expect(canTransition("submitted", "rewarded")).toBe(false); // no reward without triage and acceptance
    expect(canTransition("rewarded", "rewarded")).toBe(false);
    expect(canTransition("rewarded", "accepted")).toBe(false);
    for (const final of ["rewarded", "duplicate", "invalid", "wont_fix"] as BountyStatus[]) expect(TRANSITIONS[final]).toEqual([]);
  });
});

describe("report validation", () => {
  it("accepts a good report and normalises it", () => {
    const r = cleanReport({ ...GOOD, title: "  Welcome grant pays twice  " });
    expect(r).toMatchObject({ title: "Welcome grant pays twice", component: "madx-ledger", severity: "high", attachments: ["https://example.com/poc.txt"] });
  });

  it("refuses short or long text, unknown components and severities", () => {
    expect(cleanReport({ ...GOOD, title: "short" })).toMatch(/title/);
    expect(cleanReport({ ...GOOD, title: "x".repeat(141) })).toMatch(/title/);
    expect(cleanReport({ ...GOOD, description: "too short" })).toMatch(/description/);
    expect(cleanReport({ ...GOOD, description: "x".repeat(10_001) })).toMatch(/description/);
    expect(cleanReport({ ...GOOD, component: "nope" })).toMatch(/component/);
    expect(cleanReport({ ...GOOD, severity: "catastrophic" })).toMatch(/severity/);
    expect(cleanReport({ ...GOOD, steps: "x".repeat(10_001) })).toMatch(/steps/);
    expect(cleanReport({ ...GOOD, impact: "x".repeat(5_001) })).toMatch(/impact/);
  });

  it("allows only https attachment links, at most five", () => {
    expect(cleanReport({ ...GOOD, attachments: ["http://example.com/x"] })).toMatch(/https/);
    expect(cleanReport({ ...GOOD, attachments: ["javascript:alert(1)"] })).toMatch(/https/);
    expect(cleanReport({ ...GOOD, attachments: ["not a url"] })).toMatch(/https/);
    expect(cleanReport({ ...GOOD, attachments: Array.from({ length: 6 }, (_, i) => `https://example.com/${i}`) })).toMatch(/at most 5/);
    expect(cleanReport({ ...GOOD, attachments: undefined })).toMatchObject({ attachments: [] });
  });

  it("publishes a policy with scope, safe harbour and no transferable rewards", () => {
    const text = BOUNTY_POLICY.join(" ");
    expect(text).toMatch(/Scope/);
    expect(text).toMatch(/Safe harbour/);
    expect(text).toMatch(/not transferable/);
    expect(COMPONENTS).toContain("gambits");
    expect(COMPONENTS).toContain("p2p");
  });
});
