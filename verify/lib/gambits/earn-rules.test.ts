import { describe, expect, it } from "vitest";
import { CALIBRATION_SCALE, DAILY_ACTIVITY_CAP, EARN_RULES, MASTERY_KEYS, amountFor, earnable, type EarnRuleId } from "@/lib/gambits/earn-rules";
import { runEarn } from "@/lib/pinball/earn";

const OPEN = { ruleCountToday: 0, cappedToday: 0, budgetLeft: 1e9, earningEnabled: true };

describe("the earn registry", () => {
  it("maps pinball first and every other activity, each with a label and a server-side source", () => {
    const ids = Object.keys(EARN_RULES) as EarnRuleId[];
    expect(ids).toContain("pinball_run");
    expect(ids).toEqual(expect.arrayContaining(["presence_minute", "daily_login", "profile_complete", "email_verified", "market_created", "market_trade", "referral_qualified", "pinball_mastery"]));
    for (const id of ids) {
      expect(EARN_RULES[id].id).toBe(id);
      expect(EARN_RULES[id].label.length).toBeGreaterThan(5);
      expect(EARN_RULES[id].source.length).toBeGreaterThan(5);
    }
  });

  it("pays no more than a person could do by hand: only pinball is large, and the day is capped at $35", () => {
    expect(DAILY_ACTIVITY_CAP).toBe(350_000);
    expect(DAILY_ACTIVITY_CAP / 10_000).toBe(35);
    const perDayMax = (r: EarnRuleId) => (EARN_RULES[r].amount ?? 0) * (EARN_RULES[r].perDay ?? 1);
    expect(perDayMax("presence_minute")).toBe(6_000); // an hour a day on the platform is $0.60
    expect(perDayMax("market_trade")).toBeLessThan(10_000);
  });

  it("fixed rules ignore any amount a caller offers; computed rules use the score", () => {
    expect(amountFor("presence_minute", { score: 1e9 })).toBe(100);
    expect(amountFor("pinball_run", { score: 20_000 })).toBe(runEarn(20_000));
    expect(amountFor("calibration_answer", { calibrationEarn: 40 })).toBe(40 * CALIBRATION_SCALE);
    expect(amountFor("calibration_answer", { calibrationEarn: -5 })).toBe(0);
  });

  it("lists the pinball firsts that pay once each", () => {
    expect(MASTERY_KEYS).toEqual(["firstMultiball", "firstSequence", "firstX8", "firstEscape"]);
    expect(EARN_RULES.pinball_mastery.once).toBe(true);
  });
});

describe("earnable", () => {
  it("pays nothing while earning is off", () => {
    expect(earnable("presence_minute", 100, { ...OPEN, earningEnabled: false })).toEqual({ refused: "earning-off" });
  });

  it("refuses a rule that has no live source yet", () => {
    expect(earnable("calibration_answer", 100, OPEN)).toEqual({ refused: "rule-not-wired" });
  });

  it("stops a rule at its daily count", () => {
    expect(earnable("market_trade", 200, { ...OPEN, ruleCountToday: 19 })).toEqual({ credit: 200 });
    expect(earnable("market_trade", 200, { ...OPEN, ruleCountToday: 20 })).toEqual({ refused: "rule-daily-limit" });
  });

  it("clips to the all-activity daily cap, then refuses", () => {
    expect(earnable("pinball_run", 30_000, { ...OPEN, cappedToday: DAILY_ACTIVITY_CAP - 12_345 })).toEqual({ credit: 12_345 });
    expect(earnable("pinball_run", 30_000, { ...OPEN, cappedToday: DAILY_ACTIVITY_CAP })).toEqual({ refused: "daily-cap-reached" });
  });

  it("clips to the platform's daily budget, then refuses, and rounds down", () => {
    expect(earnable("pinball_run", 30_000, { ...OPEN, budgetLeft: 777.9 })).toEqual({ credit: 777 });
    expect(earnable("pinball_run", 30_000, { ...OPEN, budgetLeft: 0 })).toEqual({ refused: "budget-spent" });
    expect(earnable("pinball_run", 0, OPEN)).toEqual({ refused: "nothing" });
    expect(earnable("pinball_run", 100.9, OPEN)).toEqual({ credit: 100 });
  });
});
