import { describe, expect, it } from "vitest";
import { HEATS, MAX_ROAST_CHARS, ROASTS, roastEventFor, roastFor, type RoastEvent } from "@/lib/pinball/roasts";
import {
  CAP_BAND_USD,
  GAMBITS_PER_MADX,
  MIN_RUN_SECONDS,
  PAID_SECONDS_PER_WINDOW,
  PROPOSED_DAILY_CAP,
  RUN_EARN_CAP,
  TRADE_IN_LOT,
  capLevel,
  creditable,
  gamBitsToMadx,
  runEarn,
  settlesAt,
  tradeInLots,
} from "@/lib/pinball/earn";
import { brier, dailyCalibrationEarn, meanBrier, questionEarn } from "@/lib/pinball/calibration";
import { DAILY_ROTATION, dailyTable } from "@/lib/pinball/daily";

const allLines = () => Object.values(ROASTS).flatMap((byHeat) => HEATS.flatMap((h) => byHeat[h] ?? []));

describe("roast lines", () => {
  it("carries the design's 46 lines plus the new events, every one 100 characters or fewer", () => {
    const lines = allLines();
    expect(lines.length).toBeGreaterThanOrEqual(46);
    for (const l of lines) expect(l.length, l).toBeLessThanOrEqual(MAX_ROAST_CHARS);
  });

  it("has a Mild line for every event, so the default heat never goes silent", () => {
    for (const [event, byHeat] of Object.entries(ROASTS)) expect(byHeat.mild?.length ?? 0, event).toBeGreaterThan(0);
  });

  it("never roasts a player's money, identity, body or background (guardrail 1)", () => {
    const banned = /\b(broke|poor|poverty|cheap(skate)?|your (money|wallet|bank|salary|wage|paycheck|rent)|ugly|fat|stupid|idiot)\b/i;
    for (const l of allLines()) expect(l, l).not.toMatch(banned);
  });

  it("falls back to a lower heat and never repeats the last line when another exists", () => {
    // LOOP has only a Mild line: Scorched falls back to it.
    expect(roastFor("LOOP", "scorched")).toBe(ROASTS.LOOP.mild![0]);
    const mild = ROASTS.DRAIN.mild!;
    for (let i = 0; i < 20; i++) expect(roastFor("DRAIN", "mild", mild[0], () => 0)).toBe(mild[1]);
    // Mild never reaches up to a hotter line.
    for (let i = 0; i < 20; i++) expect(ROASTS.DRAIN.mild).toContain(roastFor("DRAIN", "mild", null, Math.random));
  });

  it("maps engine events to roasts, and each verdict to its own game-over line", () => {
    const verdicts: Array<[string, RoastEvent]> = [
      ["NGMI", "GAME_OVER_NGMI"],
      ["Mid", "GAME_OVER_MID"],
      ["Respectable", "GAME_OVER_RESPECTABLE"],
      ["WAGMI", "GAME_OVER_WAGMI"],
      ["Gigachad", "GAME_OVER_GIGACHAD"],
    ];
    for (const [v, r] of verdicts) expect(roastEventFor({ type: "GAME_OVER", t: 0, detail: v })).toBe(r);
    expect(roastEventFor({ type: "BALL_LOST", t: 0 })).toBe("DRAIN");
    expect(roastEventFor({ type: "DRAIN", t: 0 })).toBeNull(); // one ball of a multiball is not a roast
    expect(roastEventFor({ type: "BUMPER", t: 0 })).toBeNull();
  });
});

describe("GamBits earn rules", () => {
  it("uses the decided rate: 100,000 GamBits = 10 MADx", () => {
    expect(GAMBITS_PER_MADX).toBe(10_000);
    expect(gamBitsToMadx(TRADE_IN_LOT)).toBe(10);
    expect(gamBitsToMadx(12_345)).toBe(1.2345);
    expect(gamBitsToMadx(1)).toBe(0.0001);
    expect(gamBitsToMadx(0.009)).toBe(0); // 0.0000009 MADx rounds down to nothing: never in the player's favour
    expect(tradeInLots(299_999)).toBe(2);
  });

  it("earns with diminishing returns and a cap (the design's rescaled curve)", () => {
    expect(runEarn(0)).toBe(0);
    expect(runEarn(-5)).toBe(0);
    expect(runEarn(5_000)).toBe(4_500);
    expect(Math.abs(runEarn(19_400) - 10_300)).toBeLessThan(50); // "about 10,300" in the design
    expect(runEarn(10_000_000)).toBe(RUN_EARN_CAP);
  });

  it("levels are hard thresholds and a flag drops to L1", () => {
    expect(capLevel({ fairPlayDays: 30, percentile: 99, flagged: false })).toBe("L3");
    expect(capLevel({ fairPlayDays: 13, percentile: 99, flagged: false })).toBe("L2");
    expect(capLevel({ fairPlayDays: 7, percentile: 75, flagged: false })).toBe("L2");
    expect(capLevel({ fairPlayDays: 6, percentile: 99, flagged: false })).toBe("L1");
    expect(capLevel({ fairPlayDays: 30, percentile: 99, flagged: true })).toBe("L1");
    expect(PROPOSED_DAILY_CAP.L1).toBeLessThan(PROPOSED_DAILY_CAP.L2);
    expect(CAP_BAND_USD.L3).toEqual([80, 90]);
  });

  it("credits only inside the paid clock, the cap and the budget, rounding down", () => {
    const base = { earned: 10_000, runSeconds: 600, creditedInWindow: 0, paidSecondsInWindow: 0, level: "L1" as const, budgetRemaining: 1e9 };
    expect(creditable(base)).toEqual({ credit: 10_000, paidSeconds: 600, reason: "ok" });
    expect(creditable({ ...base, runSeconds: MIN_RUN_SECONDS - 1 }).reason).toBe("too-short");
    expect(creditable({ ...base, paidSecondsInWindow: PAID_SECONDS_PER_WINDOW }).reason).toBe("paid-clock-full");
    // Half the run is inside the clock: half the earnings.
    expect(creditable({ ...base, paidSecondsInWindow: PAID_SECONDS_PER_WINDOW - 300 }).credit).toBe(5_000);
    expect(creditable({ ...base, creditedInWindow: PROPOSED_DAILY_CAP.L1 - 1 }).credit).toBe(1);
    expect(creditable({ ...base, creditedInWindow: PROPOSED_DAILY_CAP.L1 }).reason).toBe("cap-reached");
    expect(creditable({ ...base, budgetRemaining: 0 }).reason).toBe("budget-reached");
    expect(creditable({ ...base, budgetRemaining: 123.9 }).credit).toBe(123);
    expect(creditable({ ...base, earned: 0 }).reason).toBe("nothing-earned");
  });

  it("settles after the 7-day cooling period", () => {
    const at = new Date("2026-12-01T00:00:00Z");
    expect(settlesAt(at).toISOString()).toBe("2026-12-08T00:00:00.000Z");
  });
});

describe("Calibration Arena", () => {
  it("scores with Brier: a coin flip earns nothing, a perfect call earns the most, extremes that miss earn nothing", () => {
    expect(brier(0.5, 1)).toBe(0.25);
    expect(questionEarn(0.5, 1)).toBe(0);
    expect(questionEarn(1, 1)).toBe(40);
    expect(questionEarn(0, 1)).toBe(0);
    expect(questionEarn(0.8, 1)).toBe(34);
    expect(questionEarn(Number.NaN, 1)).toBe(0);
    expect(questionEarn(1.2, 1)).toBe(0);
  });

  it("counts only five answers a day", () => {
    const perfect = Array.from({ length: 8 }, () => ({ p: 1, outcome: 1 as const }));
    expect(dailyCalibrationEarn(perfect)).toBe(200);
    expect(meanBrier([{ p: 0.5, outcome: 0 }, { p: 1, outcome: 1 }])).toBeCloseTo(0.125);
    expect(Number.isNaN(meanBrier([]))).toBe(true);
  });
});

describe("Table of the Day", () => {
  it("is the same for everyone on a UTC day, rotates daily, and is never the tutorial", () => {
    const a = dailyTable(new Date("2026-12-01T00:00:01Z"));
    const b = dailyTable(new Date("2026-12-01T23:59:59Z"));
    const c = dailyTable(new Date("2026-12-02T00:00:01Z"));
    expect(a).toEqual(b);
    expect(a.dateKey).toBe("2026-12-01");
    expect(c.dayNumber).toBe(a.dayNumber + 1);
    expect(c.tableId).not.toBe(a.tableId);
    for (let d = 0; d < 9; d++) expect(DAILY_ROTATION).toContain(dailyTable(new Date(Date.UTC(2026, 11, 1 + d))).tableId);
    expect(DAILY_ROTATION).not.toContain("tavern");
  });
});
