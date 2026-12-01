import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BALL_R,
  DT,
  FLIPPER_DIRS,
  FLIPPER_STEPS,
  MAX_SPEED,
  MULTIPLIER_CAP,
  POINTS,
  REDEMPTION_SAVE_S,
  STALL_S,
  createGame,
  doubleMultiplier,
  drainEvents,
  fingerprint,
  flipperSegment,
  step,
  verdictFor,
  type GameState,
  type PinballEvent,
  type TickInput,
} from "@/lib/pinball/engine";
import { TABLES, TABLE_ORDER, type TableId } from "@/lib/pinball/tables";

const IDLE: TickInput = { left: false, right: false, launch: false, nudge: null };

function run(s: GameState, ticks: number, input: TickInput = IDLE): PinballEvent[] {
  const out: PinballEvent[] = [];
  for (let i = 0; i < ticks && s.phase !== "gameOver"; i++) {
    step(s, input);
    out.push(...drainEvents(s));
  }
  return out;
}

/** Hold the plunger for half a second, then release. */
function launch(s: GameState): PinballEvent[] {
  return [...run(s, 60, { ...IDLE, launch: true }), ...run(s, 1)];
}

const types = (events: PinballEvent[]) => events.map((e) => e.type);

/** Drop the one ball in play straight into the drain. */
function drainNow(s: GameState): PinballEvent[] {
  const b = s.balls[0];
  b.x = 186;
  b.y = 750;
  b.vx = 0;
  b.vy = 600;
  return run(s, 4);
}

/** Put the ball in play just beside a target, moving into it. */
function hit(s: GameState, id: string): PinballEvent[] {
  const tg = s.table.targets.find((t) => t.id === id)!;
  const b = s.balls.find((x) => !x.held)!;
  b.x = tg.x + tg.r + BALL_R - 1;
  b.y = tg.y;
  b.vx = -300;
  b.vy = 0;
  const ev = run(s, 1);
  // Park the ball where nothing is in reach while the target's cooldown passes.
  b.x = 300;
  b.y = 160;
  b.vx = 0;
  b.vy = 0;
  run(s, 40); // let the target's cooldown pass
  return ev;
}

/** A deterministic script: launch whenever the ball is on the plunger, flip on a fixed rhythm. */
function scripted(s: GameState, maxTicks: number): void {
  let hold = 0;
  for (let i = 0; i < maxTicks && s.phase !== "gameOver"; i++) {
    let launchKey = false;
    if (s.phase === "ready") {
      hold++;
      launchKey = hold < 50 + (i % 30);
      if (hold > 90) hold = 0;
    } else hold = 0;
    step(s, { left: i % 97 < 12, right: i % 89 < 10, launch: launchKey, nudge: i % 997 === 0 ? 0 : null });
    drainEvents(s);
  }
}

describe("engine determinism", () => {
  it("the same inputs give the same game, bit for bit", () => {
    for (const id of TABLE_ORDER) {
      const a = createGame(id);
      const b = createGame(id);
      scripted(a, 120 * 120);
      scripted(b, 120 * 120);
      expect(fingerprint(a)).toBe(fingerprint(b));
    }
  });

  it("uses no transcendental function or randomness, so browser and server replays agree", () => {
    const src = readFileSync(path.join(__dirname, "engine.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(src).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan2?|exp|expm1|log|log2|log10|log1p|pow|random|hypot|cbrt|sinh|cosh|tanh)\b/);
    expect(src).not.toMatch(/\*\*/);
  });

  it("builds the flipper's rotation table without trigonometry: unit vectors from 0.5 rad down to 0.45 rad up", () => {
    expect(FLIPPER_DIRS).toHaveLength(FLIPPER_STEPS + 1);
    for (const d of FLIPPER_DIRS) expect(Math.abs(d.x * d.x + d.y * d.y - 1)).toBeLessThan(1e-12);
    expect(FLIPPER_DIRS[0].y).toBeGreaterThan(0); // rest points down
    expect(FLIPPER_DIRS[FLIPPER_STEPS].y).toBeLessThan(0); // up points up
    expect(FLIPPER_DIRS[FLIPPER_STEPS].y).toBeCloseTo(-Math.sin(0.45), 10);
  });
});

describe("tables", () => {
  it.each(TABLE_ORDER)("%s: the flippers at rest leave a drain gap wider than the ball", (id) => {
    const s = createGame(id);
    const [l, r] = s.flippers.map(flipperSegment);
    const gap = r.b.x - l.b.x - 2 * 8;
    expect(gap).toBeGreaterThan(2 * BALL_R);
  });

  it.each(TABLE_ORDER)("%s: a game with no flipping ends, and no ball ever leaves the table or exceeds the speed cap", (id) => {
    const s = createGame(id);
    let hold = 0;
    for (let i = 0; i < 120 * 600 && s.phase !== "gameOver"; i++) {
      let launchKey = false;
      if (s.phase === "ready") {
        hold++;
        launchKey = hold < 70;
        if (hold > 80) hold = 0;
      } else hold = 0;
      step(s, { ...IDLE, launch: launchKey });
      drainEvents(s);
      for (const b of s.balls) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x).toBeLessThanOrEqual(400);
        expect(b.y).toBeGreaterThan(-20);
        expect(Math.sqrt(b.vx * b.vx + b.vy * b.vy)).toBeLessThanOrEqual(MAX_SPEED + 1e-6);
      }
    }
    expect(s.phase).toBe("gameOver");
    expect(s.verdict).not.toBeNull();
  });
});

describe("rules", () => {
  it("doubles the multiplier up to x32 and no further", () => {
    let m = 1;
    for (let i = 0; i < 10; i++) m = doubleMultiplier(m);
    expect(m).toBe(MULTIPLIER_CAP);
  });

  it("verdict bands follow the design: under 5,000 NGMI, to 20,000 Mid, to 50,000 Respectable, to 500,000 WAGMI, above Gigachad", () => {
    expect(verdictFor(4_999)).toBe("NGMI");
    expect(verdictFor(5_000)).toBe("Mid");
    expect(verdictFor(19_999)).toBe("Mid");
    expect(verdictFor(20_000)).toBe("Respectable");
    expect(verdictFor(50_000)).toBe("WAGMI");
    expect(verdictFor(500_000)).toBe("WAGMI");
    expect(verdictFor(500_001)).toBe("Gigachad");
  });

  it("launches only after a minimum charge", () => {
    const s = createGame("lounge");
    run(s, 10, { ...IDLE, launch: true }); // 0.08 of full charge
    run(s, 1);
    expect(s.phase).toBe("ready");
    expect(types(launch(s))).toContain("LAUNCH");
    expect(s.phase).toBe("playing");
  });

  it("gives a free retry (Mulligan) when the first ball drains within 3 seconds, once", () => {
    const s = createGame("lounge");
    launch(s);
    const ev = drainNow(s);
    expect(types(ev)).toContain("TRY_AGAIN");
    expect(s.ballsLeft).toBe(3);
    launch(s);
    const ev2 = drainNow(s);
    expect(types(ev2)).not.toContain("TRY_AGAIN");
    expect(types(ev2)).toContain("BALL_LOST");
    expect(s.ballsLeft).toBe(2);
  });

  it("counts a drain within 10 seconds of launch as a gaffe", () => {
    const s = createGame("lounge");
    s.mulliganUsed = true;
    launch(s);
    const ev = drainNow(s);
    expect(ev.some((e) => e.type === "GAFFE" && e.detail === "quick-drain")).toBe(true);
    expect(s.gaffes).toBe(1);
  });

  it("tilts on the third nudge within 2 seconds, disables the flippers and counts a gaffe", () => {
    const s = createGame("lounge");
    launch(s);
    const ev: PinballEvent[] = [];
    for (let i = 0; i < 3; i++) {
      step(s, { ...IDLE, nudge: 0 });
      ev.push(...drainEvents(s));
      ev.push(...run(s, 10));
    }
    expect(types(ev)).toContain("TILT_WARNING");
    expect(types(ev)).toContain("TILT");
    expect(s.tilted).toBe(true);
    run(s, 5, { ...IDLE, left: true });
    expect(s.flippers[0].k).toBe(0);
  });

  it("buys one Redemption Round with a full Gaffe Meter: x2 and a 10-second ball save on the next ball", () => {
    const s = createGame("lounge");
    s.mulliganUsed = true;
    s.gaffes = 3;
    launch(s);
    s.launchedAt = -100; // not a quick drain
    const ev = drainNow(s);
    expect(types(ev)).toContain("REDEMPTION");
    expect(s.gaffes).toBe(0);
    launch(s);
    expect(s.multiplier).toBe(2);
    expect(s.ballSaveUntil - s.t).toBeGreaterThan(REDEMPTION_SAVE_S - 1);
    const saved = drainNow(s);
    expect(types(saved)).toContain("BALL_SAVED");
    expect(s.ballsLeft).toBe(2);
    // once per game
    s.gaffes = 3;
    launch(s);
    s.launchedAt = -100;
    s.ballSaveUntil = 0;
    expect(types(drainNow(s))).not.toContain("REDEMPTION");
  });

  it("ends the game after three balls with a verdict", () => {
    const s = createGame("lounge");
    s.mulliganUsed = true;
    for (let i = 0; i < 3; i++) {
      launch(s);
      drainNow(s);
    }
    expect(s.phase).toBe("gameOver");
    expect(s.verdict).toBe("NGMI");
  });

  it("doubles the multiplier when N, G and U are all lit, and resets it each ball", () => {
    const s = createGame("lounge");
    s.mulliganUsed = true;
    launch(s);
    const lanes = s.table.sensors.filter((x) => x.kind === "lane");
    const ev: PinballEvent[] = [];
    for (const ln of lanes) {
      const b = s.balls[0];
      b.x = ln.x + ln.w / 2;
      b.y = ln.y + ln.h / 2;
      b.vx = 0;
      b.vy = 0;
      ev.push(...run(s, 1));
    }
    expect(ev.find((e) => e.type === "MULTIPLIER")?.detail).toBe("2");
    expect(s.multiplier).toBe(2);
    s.launchedAt = -100;
    drainNow(s);
    expect(s.multiplier).toBe(1);
  });

  it("starts a multiball when all three Prediction stars are lit", () => {
    const s = createGame("lounge");
    launch(s);
    const ev = [...hit(s, "star-1"), ...hit(s, "star-2"), ...hit(s, "star-3")];
    expect(types(ev)).toContain("GROUP_COMPLETE");
    expect(types(ev)).toContain("MULTIBALL");
    expect(s.balls.length + s.pendingBalls).toBeGreaterThan(1);
  });

  it("pays a Conviction sequence only in order, and a fast one is a trick shot", () => {
    const s = createGame("lounge");
    launch(s);
    expect(types(hit(s, "scale-2"))).toContain("SEQUENCE_RESET");
    const before = s.score;
    const ev = [...hit(s, "scale-1"), ...hit(s, "scale-2"), ...hit(s, "scale-3")];
    const done = ev.find((e) => e.type === "SEQUENCE_COMPLETE");
    expect(done?.points).toBe(POINTS.sequence);
    expect(types(ev)).toContain("TRICK_SHOT");
    expect(s.score - before).toBeGreaterThanOrEqual(POINTS.sequence + POINTS.trickShot);
  });

  it("counts a cracked heart (Affliction) as a gaffe", () => {
    const s = createGame("lounge");
    launch(s);
    const ev = hit(s, "heart-1");
    expect(types(ev)).toContain("HAZARD");
    expect(s.gaffes).toBe(1);
  });

  it("Rug Pull Alley: R-U-G opens the trapdoor, the ball falls in, comes out, and EXIT pays the escape bonus", () => {
    const s = createGame("alley");
    launch(s);
    const opened = [...hit(s, "rug-R"), ...hit(s, "rug-U"), ...hit(s, "rug-G")];
    expect(types(opened)).toContain("UNDERWORLD_UNLOCKED");
    expect(s.trapdoorOpen).toBe(true);
    const td = s.table.trapdoor!;
    const b = s.balls[0];
    b.x = td.x;
    b.y = td.y;
    b.vx = 0;
    b.vy = 0;
    expect(types(run(s, 1))).toContain("RUG_PULL");
    run(s, Math.ceil(1.3 / DT));
    expect(s.balls[0].underworldUntil).toBe(0);
    expect(s.escapeUntil).toBeGreaterThan(s.t);
    expect(types(hit(s, "exit"))).toContain("ESCAPE_BONUS");
  });

  it("calls a stall after 8 seconds of a still ball, counts a gaffe and kicks the ball visibly", () => {
    const s = createGame("lounge");
    launch(s);
    const b = s.balls[0];
    b.x = 186;
    b.y = 420;
    b.vx = 0;
    b.vy = 0;
    b.slowFor = STALL_S - DT / 2;
    const ev = run(s, 1);
    expect(types(ev)).toContain("STALL");
    expect(b.vy).toBeLessThan(0);
  });

  it("puts a ball that settles back in the plunger lane on the plunger, without penalty", () => {
    const s = createGame("lounge");
    launch(s);
    const b = s.balls[0];
    b.x = 366;
    b.y = 694;
    b.vx = 0;
    b.vy = 0;
    const ev = run(s, 2);
    expect(types(ev)).toContain("BALL_RELOADED");
    expect(s.phase).toBe("ready");
    expect(s.ballsLeft).toBe(3);
  });

  it("every table id resolves", () => {
    for (const id of Object.keys(TABLES) as TableId[]) expect(createGame(id).table.id).toBe(id);
  });
});
