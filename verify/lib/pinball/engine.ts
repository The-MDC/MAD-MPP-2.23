/**
 * GAFFE-O-MATIC, the MADHAT'r roast pinball: the game engine.
 *
 * Design of record: MASTER PART 0 §5, Workstream P (from "MAD Gambit pinball and
 * GamBits: complete document", 2026-11-12). This is our own code. The three pinball
 * repos scanned for the design are references only; nothing is copied from them.
 *
 * ONE ENGINE, TWO RUNTIMES. The browser plays with it, and the server replays the
 * player's input log through it (`replay.ts`) to compute the score itself, so a
 * score is never taken from the browser. For the two to agree bit for bit:
 *
 *   - a fixed timestep (`DT`) and fixed substeps, never the frame time;
 *   - no randomness anywhere in here;
 *   - only + - * / and Math.sqrt, min, max, abs, sign, floor, round on numbers.
 *     IEEE 754 rounds those exactly in every JavaScript engine. Math.sin, cos, exp
 *     and log are not specified to the last bit and can differ between browsers,
 *     so the flipper's rotation table is built by multiplying literal constants,
 *     not by calling Math.cos. `engine.test.ts` reads this file and fails if a
 *     transcendental call or Math.random appears.
 *
 * HONEST PHYSICS. Nothing here steers the ball, rigs a drain or manufactures a
 * near miss (design §6: near misses already happen in pinball by nature; never
 * engineer more). Every rule below is one the player can see and learn.
 */
import { TABLES, type FlipperDef, type TableDef, type TableId, type Vec, type Wall } from "./tables";

export const ENGINE_VERSION = 1;

export const DT = 1 / 120;
export const SUBSTEPS = 4;
const H = DT / SUBSTEPS;

export const BALL_R = 9;
export const MAX_SPEED = 1400;
export const MIN_BUMPER_KICK = 520;
export const CHAOS_KICK_BONUS = 160;
export const BALLS_PER_GAME = 3;
export const MAX_BALLS = 5;
export const MULTIPLIER_CAP = 32;
export const RETRY_WINDOW_S = 3;
export const GAFFE_DRAIN_WINDOW_S = 10;
export const STALL_SPEED = 18;
export const STALL_S = 8;
export const DIAMOND_HANDS_S = 3;
export const TILT_BUMPS = 3;
export const TILT_WINDOW_S = 2;
export const REDEMPTION_SAVE_S = 10;
export const CHAOS_S = 12;
export const UNDERWORLD_HOLD_S = 1.2;
export const ESCAPE_WINDOW_S = 8;
export const TRICK_SHOT_S = 5;
export const LOOP_WINDOW_S = 1.5;
export const LUCKY_WINDOW_S = 1;
export const MAX_GAFFES = 3;
/** The sequence award is 25,000 x completions this ball, the factor capped here. */
export const SEQUENCE_FACTOR_CAP = 5;
export const LAUNCH_MIN_CHARGE = 0.15;
const CHARGE_S = 1;
const LAUNCH_MIN_V = 900;
const LAUNCH_RANGE_V = 500;
const RELAUNCH_V = 1150;
const WALL_E = 0.5;
const TARGET_E = 0.6;
const FLIPPER_E = 0.3;
const BALL_E = 0.9;
const FLIPPER_RADIUS = 8;
const NUDGE_VX = 60;
const NUDGE_VY = 90;
const MULTIBALL_SPACING_S = 0.15;
const LANE_REST_SPEED = 30;
const LUCKY_LINE_Y = 690;
const LUCKY_RETURN_Y = 640;

/** Base points, before the multiplier. The first six are the design's scoring table. */
export const POINTS = {
  bumper: 500,
  trigger: 100,
  group: 2_500,
  sequence: 25_000,
  underworld: 10_000,
  escape: 25_000,
  loop: 1_000,
  trickShot: 5_000,
  lucky: 1_000,
  sling: 10,
} as const;

/* ── Flipper rotation, without trigonometry ─────────────────────────────────── */

export const FLIPPER_STEPS = 19;
const ROT_C = 0.9987502603949663; // cos(0.05 rad): a literal on purpose, see the header
const ROT_S = 0.04997916927067833; // sin(0.05 rad)

/**
 * Unit directions of the LEFT flipper, from rest (index 0: 0.5 rad below horizontal)
 * to fully up (index 19: 0.45 rad above). Each step turns 0.05 rad. The right
 * flipper is the mirror image, (-x, y).
 */
export const FLIPPER_DIRS: readonly Vec[] = (() => {
  const dirs: Vec[] = [];
  let x = 0.8775825618903728; // cos(0.5)
  let y = 0.479425538604203; // sin(0.5)
  for (let k = 0; k <= FLIPPER_STEPS; k++) {
    dirs.push({ x, y });
    const nx = x * ROT_C + y * ROT_S;
    const ny = y * ROT_C - x * ROT_S;
    const n = Math.sqrt(nx * nx + ny * ny);
    x = nx / n;
    y = ny / n;
  }
  return dirs;
})();

/** Angular speed of a flipper going up: one 0.05 rad step per substep (24 rad/s). Down is one step per two substeps. */
const FLIPPER_UP_OMEGA = 0.05 / H;
const FLIPPER_DOWN_OMEGA = FLIPPER_UP_OMEGA / 2;

/* ── Types ─────────────────────────────────────────────────────────────────── */

export type Phase = "ready" | "playing" | "gameOver";

export type Verdict = "NGMI" | "Mid" | "Respectable" | "WAGMI" | "Gigachad";

export type PinballEventType =
  | "LAUNCH"
  | "BALL_RELOADED"
  | "DRAIN"
  | "BALL_LOST"
  | "TRY_AGAIN"
  | "BALL_SAVED"
  | "BUMPER"
  | "SLING"
  | "TRIGGER"
  | "GROUP_COMPLETE"
  | "SEQUENCE_STEP"
  | "SEQUENCE_RESET"
  | "SEQUENCE_COMPLETE"
  | "TRICK_SHOT"
  | "MULTIPLIER"
  | "MULTIBALL"
  | "CHAOS"
  | "LOOP"
  | "GOT_LUCKY"
  | "UNDERWORLD_UNLOCKED"
  | "RUG_PULL"
  | "ESCAPE_BONUS"
  | "TILT_WARNING"
  | "TILT"
  | "HAZARD"
  | "STALL"
  | "DIAMOND_HANDS"
  | "GAFFE"
  | "REDEMPTION"
  | "MISSIONS_COMPLETE"
  | "GAME_OVER";

export interface PinballEvent {
  type: PinballEventType;
  /** Game time in seconds. */
  t: number;
  /** Points awarded by this event, multiplier included. */
  points?: number;
  /** The table element involved (a bumper, target or sensor id). */
  id?: string;
  /** Extra detail: a gaffe kind, the new multiplier, the verdict. */
  detail?: string;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Resting on the plunger, waiting for a launch. */
  held: boolean;
  /** Below the drain line and on its way out: set while it is still savable by a flipper. */
  lowSince: number;
  slowFor: number;
  holdFor: number;
  diamond: boolean;
  onRaised: boolean;
  /** In the underworld (captured by the trapdoor) until this time. */
  underworldUntil: number;
}

export interface FlipperState {
  side: "L" | "R";
  pivot: Vec;
  length: number;
  /** Step index, 0 = rest, FLIPPER_STEPS = up. */
  k: number;
  /** Signed angular velocity, used for the surface velocity of a moving flipper. */
  omega: number;
  pressed: boolean;
}

export interface Missions {
  group: boolean;
  sequence: boolean;
  multiball: boolean;
  x8: boolean;
}

export interface RunStats {
  /** Seconds spent with a ball in play (not on the plunger, not after game over). */
  activeSeconds: number;
  tilts: number;
  stalls: number;
  firstMultiball: boolean;
  firstSequence: boolean;
  firstX8: boolean;
  firstEscape: boolean;
}

export interface TickInput {
  left: boolean;
  right: boolean;
  launch: boolean;
  /** A nudge on this tick only: -1 left, 0 straight up, 1 right. */
  nudge?: -1 | 0 | 1 | null;
}

export interface GameState {
  table: TableDef;
  tick: number;
  t: number;
  phase: Phase;
  balls: Ball[];
  nextBallId: number;
  pendingBalls: number;
  nextReleaseAt: number;
  flippers: [FlipperState, FlipperState];
  substep: number;

  score: number;
  multiplier: number;
  ballNumber: number;
  ballsLeft: number;
  charge: number;
  launchedAt: number;

  mulliganUsed: boolean;
  gaffes: number;
  redemptionUsed: boolean;
  redemptionPending: boolean;
  ballSaveUntil: number;

  tilted: boolean;
  bumps: number[];

  lanesLit: Record<string, boolean>;
  starsLit: Record<string, boolean>;
  rugLit: Record<string, boolean>;
  seqProgress: number;
  seqStartedAt: number;
  seqCompletions: number;
  trapdoorOpen: boolean;
  escapeUntil: number;
  orbitLeftAt: number;
  chaosUntil: number;
  chaosFiredThisBall: boolean;
  missions: Missions;
  missionsAnnounced: boolean;

  cooldowns: Record<string, number>;
  stats: RunStats;
  events: PinballEvent[];
  verdict: Verdict | null;
}

/* ── Public API ────────────────────────────────────────────────────────────── */

export function verdictFor(score: number): Verdict {
  if (score < 5_000) return "NGMI";
  if (score < 20_000) return "Mid";
  if (score < 50_000) return "Respectable";
  if (score <= 500_000) return "WAGMI";
  return "Gigachad";
}

/** Multiplier doubling, capped. Resets to 1 each ball (in `loseBall`). */
export function doubleMultiplier(m: number): number {
  return Math.min(2 * m, MULTIPLIER_CAP);
}

export function createGame(tableId: TableId = "lounge"): GameState {
  const table = TABLES[tableId];
  const flipper = (def: FlipperDef): FlipperState => ({
    side: def.side,
    pivot: def.pivot,
    length: def.length,
    k: 0,
    omega: 0,
    pressed: false,
  });
  const s: GameState = {
    table,
    tick: 0,
    t: 0,
    phase: "ready",
    balls: [],
    nextBallId: 1,
    pendingBalls: 0,
    nextReleaseAt: 0,
    flippers: [flipper(table.flippers[0]), flipper(table.flippers[1])],
    substep: 0,
    score: 0,
    multiplier: 1,
    ballNumber: 1,
    ballsLeft: BALLS_PER_GAME,
    charge: 0,
    launchedAt: 0,
    mulliganUsed: false,
    gaffes: 0,
    redemptionUsed: false,
    redemptionPending: false,
    ballSaveUntil: 0,
    tilted: false,
    bumps: [],
    lanesLit: {},
    starsLit: {},
    rugLit: {},
    seqProgress: 0,
    seqStartedAt: 0,
    seqCompletions: 0,
    trapdoorOpen: false,
    escapeUntil: 0,
    orbitLeftAt: -1,
    chaosUntil: 0,
    chaosFiredThisBall: false,
    missions: { group: false, sequence: false, multiball: false, x8: false },
    missionsAnnounced: false,
    cooldowns: {},
    stats: {
      activeSeconds: 0,
      tilts: 0,
      stalls: 0,
      firstMultiball: false,
      firstSequence: false,
      firstX8: false,
      firstEscape: false,
    },
    events: [],
    verdict: null,
  };
  placeOnPlunger(s);
  return s;
}

/** Remove and return the events raised since the last call. */
export function drainEvents(s: GameState): PinballEvent[] {
  const out = s.events;
  s.events = [];
  return out;
}

/** Flipper tip and pivot, for drawing and for collisions. */
export function flipperSegment(f: FlipperState): { a: Vec; b: Vec } {
  const d = FLIPPER_DIRS[f.k];
  const dx = f.side === "L" ? d.x : -d.x;
  return { a: f.pivot, b: { x: f.pivot.x + dx * f.length, y: f.pivot.y + d.y * f.length } };
}

export const FLIPPER_THICKNESS = FLIPPER_RADIUS;

/** Advance the game by one fixed tick. Mutates and returns the state. */
export function step(s: GameState, input: TickInput): GameState {
  if (s.phase === "gameOver") return s;

  if (input.nudge !== undefined && input.nudge !== null) nudge(s, input.nudge);

  if (s.phase === "ready") {
    if (input.launch) {
      s.charge = Math.min(1, s.charge + DT / CHARGE_S);
    } else if (s.charge > 0) {
      if (s.charge >= LAUNCH_MIN_CHARGE) launch(s);
      s.charge = 0;
    }
  }

  for (const b of s.balls) b.onRaised = false;

  for (let k = 0; k < SUBSTEPS; k++) {
    s.substep++;
    moveFlippers(s, input);
    for (const b of s.balls) {
      if (b.held) {
        b.x = s.table.plunger.x;
        b.y = s.table.plunger.y;
        b.vx = 0;
        b.vy = 0;
        continue;
      }
      if (b.underworldUntil > 0) continue;
      b.vy += s.table.gravity * H;
      b.x += b.vx * H;
      b.y += b.vy * H;
      collideAll(s, b);
      capSpeed(b);
      sense(s, b);
    }
    collideBalls(s);
    for (const b of s.balls) capSpeed(b);
  }

  s.tick++;
  s.t = s.tick * DT;

  afterTick(s);
  return s;
}

/* ── Rules ─────────────────────────────────────────────────────────────────── */

function emit(s: GameState, type: PinballEventType, extra: Omit<PinballEvent, "type" | "t"> = {}): void {
  s.events.push({ type, t: s.t, ...extra });
}

function award(s: GameState, base: number, chaos = false): number {
  const pts = base * s.multiplier * (chaos ? 2 : 1);
  s.score += pts;
  return pts;
}

function cooled(s: GameState, key: string, seconds: number): boolean {
  const until = s.cooldowns[key];
  if (until !== undefined && s.t < until) return false;
  s.cooldowns[key] = s.t + seconds;
  return true;
}

function newBall(s: GameState, at: Vec, v: Vec, held: boolean): Ball {
  return {
    id: s.nextBallId++,
    x: at.x,
    y: at.y,
    vx: v.x,
    vy: v.y,
    held,
    lowSince: -1,
    slowFor: 0,
    holdFor: 0,
    diamond: false,
    onRaised: false,
    underworldUntil: 0,
  };
}

function placeOnPlunger(s: GameState): void {
  s.balls = [newBall(s, s.table.plunger, { x: 0, y: 0 }, true)];
  s.phase = "ready";
  s.charge = 0;
}

function launch(s: GameState): void {
  const b = s.balls.find((x) => x.held);
  if (!b) return;
  b.held = false;
  b.vx = 0;
  b.vy = -(LAUNCH_MIN_V + LAUNCH_RANGE_V * s.charge);
  s.phase = "playing";
  s.launchedAt = s.t;
  if (s.redemptionPending) {
    s.redemptionPending = false;
    s.multiplier = 2;
    s.ballSaveUntil = s.t + REDEMPTION_SAVE_S;
  }
  emit(s, "LAUNCH", { detail: s.charge.toFixed(2) });
}

function gaffe(s: GameState, kind: string): void {
  s.gaffes = Math.min(MAX_GAFFES, s.gaffes + 1);
  emit(s, "GAFFE", { detail: kind });
}

function nudge(s: GameState, dir: -1 | 0 | 1): void {
  if (s.phase !== "playing" || s.tilted) return;
  s.bumps = s.bumps.filter((t) => s.t - t < TILT_WINDOW_S);
  s.bumps.push(s.t);
  for (const b of s.balls) {
    if (b.held || b.underworldUntil > 0) continue;
    b.vx += dir * NUDGE_VX;
    b.vy -= NUDGE_VY;
  }
  if (s.bumps.length === TILT_BUMPS - 1) emit(s, "TILT_WARNING");
  if (s.bumps.length >= TILT_BUMPS) {
    s.tilted = true;
    s.stats.tilts++;
    emit(s, "TILT");
    gaffe(s, "tilt");
  }
}

function moveFlippers(s: GameState, input: TickInput): void {
  for (const f of s.flippers) {
    const pressed = !s.tilted && s.phase !== "gameOver" && (f.side === "L" ? input.left : input.right);
    f.pressed = pressed;
    const sign = f.side === "L" ? -1 : 1; // the left flipper's angle decreases going up; the right one's increases
    if (pressed && f.k < FLIPPER_STEPS) {
      f.k++;
      f.omega = sign * FLIPPER_UP_OMEGA;
    } else if (!pressed && f.k > 0 && s.substep % 2 === 0) {
      f.k--;
      f.omega = -sign * FLIPPER_DOWN_OMEGA;
    } else if (!pressed && f.k > 0) {
      f.omega = -sign * FLIPPER_DOWN_OMEGA;
    } else {
      f.omega = 0;
    }
  }
}

function capSpeed(b: Ball): void {
  const sp2 = b.vx * b.vx + b.vy * b.vy;
  if (sp2 > MAX_SPEED * MAX_SPEED) {
    const k = MAX_SPEED / Math.sqrt(sp2);
    b.vx *= k;
    b.vy *= k;
  }
}

/* ── Collisions ────────────────────────────────────────────────────────────── */

interface Contact {
  nx: number;
  ny: number;
  px: number;
  py: number;
}

/** Closest-point contact between the ball and a segment thickened by `radius`, or null. */
function contactSegment(b: Ball, a: Vec, c: Vec, radius: number): Contact | null {
  const abx = c.x - a.x;
  const aby = c.y - a.y;
  const len2 = abx * abx + aby * aby;
  let u = len2 > 0 ? ((b.x - a.x) * abx + (b.y - a.y) * aby) / len2 : 0;
  u = Math.max(0, Math.min(1, u));
  const px = a.x + abx * u;
  const py = a.y + aby * u;
  const dx = b.x - px;
  const dy = b.y - py;
  const R = BALL_R + radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= R * R) return null;
  const d = Math.sqrt(d2);
  if (d > 1e-9) return { nx: dx / d, ny: dy / d, px, py };
  // Centre exactly on the segment: push along the segment's normal.
  const l = Math.sqrt(len2) || 1;
  return { nx: -aby / l, ny: abx / l, px, py };
}

function resolve(b: Ball, c: Contact, radius: number, e: number, surface?: Vec): boolean {
  const R = BALL_R + radius;
  b.x = c.px + c.nx * R;
  b.y = c.py + c.ny * R;
  const svx = surface ? surface.x : 0;
  const svy = surface ? surface.y : 0;
  const rvx = b.vx - svx;
  const rvy = b.vy - svy;
  const vn = rvx * c.nx + rvy * c.ny;
  if (vn >= 0) return false;
  b.vx = rvx - (1 + e) * vn * c.nx + svx;
  b.vy = rvy - (1 + e) * vn * c.ny + svy;
  return true;
}

function collideWall(s: GameState, b: Ball, w: Wall): void {
  const c = contactSegment(b, w.a, w.b, 0);
  if (!c) return;
  if (w.oneWay) {
    const side = (b.x - w.a.x) * w.oneWay.x + (b.y - w.a.y) * w.oneWay.y;
    const vn = b.vx * w.oneWay.x + b.vy * w.oneWay.y;
    if (side <= 0 || vn >= 0) return; // only blocks a ball on the open side moving into it
    resolve(b, { ...c, nx: w.oneWay.x, ny: w.oneWay.y }, 0, WALL_E);
    return;
  }
  const hit = resolve(b, c, 0, WALL_E);
  if (hit && w.kick) {
    b.vx += c.nx * w.kick;
    b.vy += c.ny * w.kick;
    if (cooled(s, `sling:${w.a.x}:${w.a.y}:${b.id}`, 0.15)) emit(s, "SLING", { points: award(s, POINTS.sling) });
  }
}

function collideAll(s: GameState, b: Ball): void {
  const t = s.table;
  for (const w of t.walls) collideWall(s, b, w);

  const chaos = s.t < s.chaosUntil;
  for (const bp of t.bumpers) {
    const dx = b.x - bp.x;
    const dy = b.y - bp.y;
    const R = BALL_R + bp.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) continue;
    const d = Math.sqrt(d2) || 1;
    const nx = dx / d;
    const ny = dy / d;
    b.x = bp.x + nx * R;
    b.y = bp.y + ny * R;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= 2 * vn * nx;
      b.vy -= 2 * vn * ny;
    }
    // Never let a ball stall on a bumper: a guaranteed minimum escape speed.
    const kick = MIN_BUMPER_KICK + (chaos ? CHAOS_KICK_BONUS : 0);
    const out = b.vx * nx + b.vy * ny;
    if (out < kick) {
      b.vx += nx * (kick - out);
      b.vy += ny * (kick - out);
    }
    if (cooled(s, `${bp.id}:${b.id}`, 0.1)) emit(s, "BUMPER", { id: bp.id, points: award(s, POINTS.bumper, chaos) });
  }

  for (const tg of t.targets) {
    const dx = b.x - tg.x;
    const dy = b.y - tg.y;
    const R = BALL_R + tg.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) continue;
    const d = Math.sqrt(d2) || 1;
    const hit = resolve(b, { nx: dx / d, ny: dy / d, px: tg.x, py: tg.y }, tg.r, TARGET_E);
    if (hit && cooled(s, `${tg.id}:${b.id}`, tg.kind === "heart" ? 1 : 0.25)) hitTarget(s, tg.id);
  }

  for (const f of s.flippers) {
    const seg = flipperSegment(f);
    const c = contactSegment(b, seg.a, seg.b, FLIPPER_RADIUS);
    if (!c) continue;
    // Surface velocity of a rotating flipper at the contact point: omega x r.
    const rx = c.px - f.pivot.x;
    const ry = c.py - f.pivot.y;
    resolve(b, c, FLIPPER_RADIUS, FLIPPER_E, { x: -f.omega * ry, y: f.omega * rx });
    if (f.pressed && f.k === FLIPPER_STEPS) b.onRaised = true;
  }
}

function collideBalls(s: GameState): void {
  const live = s.balls.filter((b) => !b.held && b.underworldUntil === 0);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const c = live[j];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d2 = dx * dx + dy * dy;
      const R = 2 * BALL_R;
      if (d2 >= R * R || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const overlap = (R - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      c.x += nx * overlap;
      c.y += ny * overlap;
      const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
      if (rel >= 0) continue;
      const j2 = ((1 + BALL_E) * rel) / 2;
      a.vx += j2 * nx;
      a.vy += j2 * ny;
      c.vx -= j2 * nx;
      c.vy -= j2 * ny;
    }
  }
}

/* ── Targets, sensors and the trapdoor ─────────────────────────────────────── */

function allLit(lit: Record<string, boolean>, ids: string[]): boolean {
  return ids.length > 0 && ids.every((id) => lit[id]);
}

function hitTarget(s: GameState, id: string): void {
  const t = s.table;
  const tg = t.targets.find((x) => x.id === id);
  if (!tg) return;
  switch (tg.kind) {
    case "star": {
      s.starsLit[id] = true;
      emit(s, "TRIGGER", { id, points: award(s, POINTS.trigger) });
      const stars = t.targets.filter((x) => x.kind === "star").map((x) => x.id);
      if (allLit(s.starsLit, stars)) {
        s.starsLit = {};
        emit(s, "GROUP_COMPLETE", { id: "prediction", points: award(s, POINTS.group) });
        s.missions.group = true;
        startMultiball(s);
      }
      break;
    }
    case "scale": {
      const order = tg.order ?? 0;
      if (order === s.seqProgress + 1) {
        if (s.seqProgress === 0) s.seqStartedAt = s.t;
        s.seqProgress++;
        emit(s, "SEQUENCE_STEP", { id, detail: String(s.seqProgress), points: award(s, POINTS.trigger) });
        const total = t.targets.filter((x) => x.kind === "scale").length;
        if (s.seqProgress === total) {
          s.seqCompletions = Math.min(SEQUENCE_FACTOR_CAP, s.seqCompletions + 1);
          s.seqProgress = 0;
          emit(s, "SEQUENCE_COMPLETE", { id: "conviction", detail: String(s.seqCompletions), points: award(s, POINTS.sequence * s.seqCompletions) });
          s.missions.sequence = true;
          s.stats.firstSequence = true;
          if (s.t - s.seqStartedAt <= TRICK_SHOT_S) emit(s, "TRICK_SHOT", { points: award(s, POINTS.trickShot) });
        }
      } else {
        s.seqProgress = order === 1 ? 1 : 0;
        if (s.seqProgress === 1) s.seqStartedAt = s.t;
        emit(s, "SEQUENCE_RESET", { id, points: award(s, POINTS.trigger) });
      }
      break;
    }
    case "heart":
      emit(s, "HAZARD", { id });
      gaffe(s, "hazard");
      break;
    case "rug": {
      if (s.trapdoorOpen) {
        emit(s, "TRIGGER", { id, points: award(s, POINTS.trigger) });
        break;
      }
      s.rugLit[id] = true;
      emit(s, "TRIGGER", { id, points: award(s, POINTS.trigger) });
      const rug = t.targets.filter((x) => x.kind === "rug").map((x) => x.id);
      if (t.trapdoor && allLit(s.rugLit, rug)) {
        s.rugLit = {};
        s.trapdoorOpen = true;
        emit(s, "UNDERWORLD_UNLOCKED", { points: award(s, POINTS.underworld) });
      }
      break;
    }
    case "exit":
      if (s.t < s.escapeUntil) {
        s.escapeUntil = 0;
        s.stats.firstEscape = true;
        emit(s, "ESCAPE_BONUS", { points: award(s, POINTS.escape) });
      } else {
        emit(s, "TRIGGER", { id, points: award(s, POINTS.trigger) });
      }
      break;
  }
  checkMissions(s);
}

function sense(s: GameState, b: Ball): void {
  const t = s.table;
  for (const sn of t.sensors) {
    if (b.x < sn.x || b.x > sn.x + sn.w || b.y < sn.y || b.y > sn.y + sn.h) continue;
    if (!cooled(s, `${sn.id}:${b.id}`, 0.5)) continue;
    if (sn.kind === "lane") {
      if (!s.lanesLit[sn.id]) {
        s.lanesLit[sn.id] = true;
        emit(s, "TRIGGER", { id: sn.id, points: award(s, POINTS.trigger) });
      }
      const lanes = t.sensors.filter((x) => x.kind === "lane").map((x) => x.id);
      if (allLit(s.lanesLit, lanes)) {
        s.lanesLit = {};
        s.multiplier = doubleMultiplier(s.multiplier);
        emit(s, "MULTIPLIER", { detail: String(s.multiplier), points: award(s, POINTS.group) });
        if (s.multiplier >= 8) {
          s.missions.x8 = true;
          s.stats.firstX8 = true;
        }
        if (s.multiplier >= t.chaosAt && !s.chaosFiredThisBall) {
          s.chaosFiredThisBall = true;
          s.chaosUntil = s.t + CHAOS_S;
          emit(s, "CHAOS");
        }
        checkMissions(s);
      }
    } else if (sn.kind === "orbitL") {
      s.orbitLeftAt = s.t;
    } else if (sn.kind === "orbitR") {
      if (s.orbitLeftAt >= 0 && s.t - s.orbitLeftAt <= LOOP_WINDOW_S) {
        s.orbitLeftAt = -1;
        emit(s, "LOOP", { points: award(s, POINTS.loop) });
      }
    }
  }

  const td = t.trapdoor;
  if (td && s.trapdoorOpen) {
    const dx = b.x - td.x;
    const dy = b.y - td.y;
    if (dx * dx + dy * dy < td.r * td.r) {
      s.trapdoorOpen = false;
      b.underworldUntil = s.t + UNDERWORLD_HOLD_S;
      b.vx = 0;
      b.vy = 0;
      emit(s, "RUG_PULL");
    }
  }
}

function checkMissions(s: GameState): void {
  const m = s.missions;
  if (!s.missionsAnnounced && m.group && m.sequence && m.multiball && m.x8) {
    s.missionsAnnounced = true;
    emit(s, "MISSIONS_COMPLETE");
  }
}

function startMultiball(s: GameState): void {
  const live = s.balls.length + s.pendingBalls;
  const extra = Math.min(MAX_BALLS - live, 4);
  if (extra <= 0) return;
  s.pendingBalls += extra;
  s.nextReleaseAt = s.t;
  s.missions.multiball = true;
  s.stats.firstMultiball = true;
  emit(s, "MULTIBALL", { detail: String(live + extra) });
}

/* ── Once per tick ─────────────────────────────────────────────────────────── */

function afterTick(s: GameState): void {
  const t = s.table;

  if (s.phase === "playing") s.stats.activeSeconds += DT;

  // Multiball releases, 150 ms apart.
  while (s.pendingBalls > 0 && s.t >= s.nextReleaseAt && s.phase === "playing") {
    s.balls.push(newBall(s, t.multiballSpawn.at, t.multiballSpawn.v, false));
    s.pendingBalls--;
    s.nextReleaseAt += MULTIBALL_SPACING_S;
  }

  for (const b of s.balls) {
    if (b.held) continue;

    // The underworld: held below the table, then thrown back out with an escape window.
    if (b.underworldUntil > 0) {
      if (s.t >= b.underworldUntil && t.trapdoor) {
        b.underworldUntil = 0;
        b.x = t.trapdoor.exitAt.x;
        b.y = t.trapdoor.exitAt.y;
        b.vx = t.trapdoor.exitV.x;
        b.vy = t.trapdoor.exitV.y;
        s.escapeUntil = s.t + ESCAPE_WINDOW_S;
      }
      continue;
    }

    // Lucky: below the flipper line on the way out, then back in play.
    if (b.y > LUCKY_LINE_Y && b.x < t.laneX) {
      if (b.lowSince < 0) b.lowSince = s.t;
    } else if (b.lowSince >= 0 && b.y < LUCKY_RETURN_Y) {
      if (s.t - b.lowSince <= LUCKY_WINDOW_S) emit(s, "GOT_LUCKY", { points: award(s, POINTS.lucky) });
      b.lowSince = -1;
    }

    // Diamond hands (held on a raised flipper) and stalls.
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (b.onRaised && speed < 60) {
      b.holdFor += DT;
      b.slowFor = 0;
      if (b.holdFor >= DIAMOND_HANDS_S && !b.diamond) {
        b.diamond = true;
        emit(s, "DIAMOND_HANDS");
      }
    } else {
      b.holdFor = 0;
      b.slowFor = speed < STALL_SPEED ? b.slowFor + DT : 0;
      if (b.slowFor >= STALL_S) {
        b.slowFor = 0;
        s.stats.stalls++;
        emit(s, "STALL");
        gaffe(s, "stall");
        // Anti-stuck: a visible kick, never a hidden one.
        b.vy = -500;
        b.vx = b.x < s.table.laneX / 2 ? 150 : -150;
      }
    }
  }

  // A ball that rolls back down the plunger lane and settles there is put back on the plunger.
  for (const b of s.balls) {
    if (b.held || b.underworldUntil > 0) continue;
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (b.x > t.laneX && b.y > t.plunger.y - 30 && speed < LANE_REST_SPEED) {
      const others = s.balls.filter((x) => x !== b && !x.held).length + s.pendingBalls;
      if (others === 0) {
        s.balls = [newBall(s, t.plunger, { x: 0, y: 0 }, true)];
        s.phase = "ready";
        s.charge = 0;
        emit(s, "BALL_RELOADED");
        return;
      }
      b.x = t.plunger.x;
      b.y = t.plunger.y;
      b.vx = 0;
      b.vy = -RELAUNCH_V;
    }
  }

  // Drains.
  const drained = s.balls.filter((b) => !b.held && b.underworldUntil === 0 && b.y > t.drainY);
  if (drained.length === 0) return;
  s.balls = s.balls.filter((b) => !drained.includes(b));
  for (const b of drained) emit(s, "DRAIN", { id: String(b.id) });
  if (s.balls.length > 0 || s.pendingBalls > 0) return;

  if (s.t < s.ballSaveUntil && !s.tilted) {
    s.ballSaveUntil = 0;
    emit(s, "BALL_SAVED");
    placeOnPlunger(s);
    return;
  }
  if (s.ballNumber === 1 && !s.mulliganUsed && !s.tilted && s.t - s.launchedAt <= RETRY_WINDOW_S) {
    s.mulliganUsed = true;
    emit(s, "TRY_AGAIN");
    placeOnPlunger(s);
    return;
  }
  loseBall(s);
}

function loseBall(s: GameState): void {
  if (!s.tilted && s.t - s.launchedAt <= GAFFE_DRAIN_WINDOW_S) gaffe(s, "quick-drain");
  s.ballsLeft--;
  emit(s, "BALL_LOST", { detail: String(s.ballsLeft) });

  // Per ball: multiplier, tilt, chaos, lit lanes and in-progress sets reset.
  s.multiplier = 1;
  s.tilted = false;
  s.bumps = [];
  s.chaosUntil = 0;
  s.chaosFiredThisBall = false;
  s.lanesLit = {};
  s.starsLit = {};
  s.rugLit = {};
  s.seqProgress = 0;
  s.seqCompletions = 0;
  s.trapdoorOpen = false;
  s.escapeUntil = 0;
  s.ballSaveUntil = 0;
  s.missions = { group: false, sequence: false, multiball: false, x8: false };
  s.missionsAnnounced = false;

  if (s.ballsLeft <= 0) {
    s.phase = "gameOver";
    s.balls = [];
    s.verdict = verdictFor(s.score);
    emit(s, "GAME_OVER", { detail: s.verdict });
    return;
  }

  s.ballNumber++;
  // The Redemption Round: a full Gaffe Meter buys one comeback ball per game.
  if (s.gaffes >= MAX_GAFFES && !s.redemptionUsed) {
    s.redemptionUsed = true;
    s.redemptionPending = true;
    s.gaffes = 0;
    emit(s, "REDEMPTION");
  }
  placeOnPlunger(s);
}

/** A compact fingerprint of the state, for comparing a replay with a live run. */
export function fingerprint(s: GameState): string {
  const balls = s.balls.map((b) => `${b.id}:${b.x.toFixed(3)},${b.y.toFixed(3)}`).join(";");
  return `${s.tick}|${s.phase}|${s.score}|${s.ballsLeft}|${s.multiplier}|${s.gaffes}|${balls}`;
}
