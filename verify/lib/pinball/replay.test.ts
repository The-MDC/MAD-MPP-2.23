import { describe, expect, it } from "vitest";
import { createGame, drainEvents, fingerprint, step, type TickInput } from "@/lib/pinball/engine";
import { InputRecorder, MASK, MAX_REPLAY_TICKS, inputOf, maskOf, replayRun, validateLog, type InputLog } from "@/lib/pinball/replay";
import { TABLE_ORDER } from "@/lib/pinball/tables";

/** Play a live game the way the browser does: record each tick's input, then step. */
function playLive(tableId: (typeof TABLE_ORDER)[number], maxTicks: number) {
  const s = createGame(tableId);
  const rec = new InputRecorder();
  let hold = 0;
  for (let i = 0; i < maxTicks && s.phase !== "gameOver"; i++) {
    let launch = false;
    if (s.phase === "ready") {
      hold++;
      launch = hold < 55 + (i % 25);
      if (hold > 90) hold = 0;
    } else hold = 0;
    const input: TickInput = {
      left: s.balls.some((b) => !b.held && b.y > 600 && b.y < 660 && b.x < 186 && b.vy > 0),
      right: s.balls.some((b) => !b.held && b.y > 600 && b.y < 660 && b.x >= 186 && b.vy > 0),
      launch,
      nudge: i % 1500 === 700 ? ((Math.floor(i / 1500) % 3) - 1) as -1 | 0 | 1 : null,
    };
    rec.record(s.tick, input);
    step(s, input);
    drainEvents(s);
  }
  return { s, log: rec.toLog() };
}

describe("server replay", () => {
  it.each(TABLE_ORDER)("%s: replaying the recorded inputs reproduces the live game exactly", (id) => {
    const { s, log } = playLive(id, 120 * 240);
    const r = replayRun(id, log, s.tick);
    expect(r.ticks).toBe(s.tick);
    expect(r.score).toBe(s.score);
    expect(r.fingerprint).toBe(fingerprint(s));
    expect(r.gameOver).toBe(s.phase === "gameOver");
  });

  it("a forged log does not reproduce the live score", () => {
    const { s, log } = playLive("lounge", 120 * 240);
    // Hold the right flipper for the whole game: a different game.
    const forged: InputLog = log.map(([t, m]) => [t, m | MASK.right]);
    const r = replayRun("lounge", forged, s.tick);
    expect(r.fingerprint).not.toBe(fingerprint(s));
  });

  it("a nudge lasts exactly one tick", () => {
    expect(maskOf({ left: false, right: false, launch: false, nudge: 0 }) & MASK.nudgeUp).toBeTruthy();
    expect(inputOf(MASK.nudgeLeft).nudge).toBe(-1);
    expect(inputOf(MASK.nudgeRight).nudge).toBe(1);
    expect(inputOf(MASK.left | MASK.launch)).toEqual({ left: true, right: false, launch: true, nudge: null });
    const rec = new InputRecorder();
    rec.record(0, { left: false, right: false, launch: false, nudge: 0 });
    rec.record(1, { left: false, right: false, launch: false, nudge: null });
    expect(rec.toLog()).toEqual([
      [0, MASK.nudgeUp],
      [1, 0],
    ]);
  });
});

describe("validateLog", () => {
  it("accepts a well-formed log", () => {
    expect(validateLog([[0, 4], [60, 0], [120, 1]], 500)).toBeNull();
    expect(validateLog([], 10)).toBeNull();
  });

  it("refuses malformed logs before any replay", () => {
    expect(validateLog("nope", 10)).toBe("not-an-array");
    expect(validateLog([[0, 64]], 10)).toBe("bad-entry");
    expect(validateLog([[0.5, 1]], 10)).toBe("bad-entry");
    expect(validateLog([[-1, 1]], 10)).toBe("bad-entry");
    expect(validateLog([[3, 1], [3, 0]], 10)).toBe("not-increasing");
    expect(validateLog([[12, 1]], 10)).toBe("beyond-end");
    expect(validateLog([], 0)).toBe("bad-length");
    expect(validateLog([], MAX_REPLAY_TICKS + 1)).toBe("bad-length");
    expect(validateLog(Array.from({ length: 60_001 }, (_, i) => [i, 0]), MAX_REPLAY_TICKS)).toBe("too-long");
  });
});
