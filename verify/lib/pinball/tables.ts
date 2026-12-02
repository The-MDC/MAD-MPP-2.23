/**
 * GAFFE-O-MATIC tables, as data. A new table is a new entry here, not new logic
 * (the "tables are data" trait the design keeps from the scanned engines; the
 * geometry below is our own).
 *
 * Coordinates: a 400 x 720 logical playfield, y pointing down. The plunger lane is
 * the strip right of `laneX`; the playfield is between x = 20 and `laneX`.
 *
 * The cast is fictional on purpose (MASTER Workstream P guardrails): no real
 * names, brands or logos on any table.
 */

export interface Vec {
  x: number;
  y: number;
}

/** A thin wall. `kick` makes it a slingshot face; `oneWay` is the unit normal of the only side it blocks. */
export interface Wall {
  a: Vec;
  b: Vec;
  kick?: number;
  oneWay?: Vec;
}

export interface BumperDef {
  id: string;
  x: number;
  y: number;
  r: number;
}

/**
 * star  = Prediction target (any order; all lit starts multiball)
 * scale = Conviction target (in order 1, 2, 3; completes a sequence)
 * heart = Affliction hazard (a cracked heart; hitting it is a gaffe)
 * rug   = Rug Pull Alley's R-U-G set (all lit opens the trapdoor)
 * exit  = the target that pays the escape bonus after the trapdoor
 */
export type TargetKind = "star" | "scale" | "heart" | "rug" | "exit";

export interface TargetDef {
  id: string;
  kind: TargetKind;
  x: number;
  y: number;
  r: number;
  order?: number;
  label?: string;
}

/** Rectangular pass-through sensors: the multiplier lanes and the two ends of the orbit loop. */
export interface SensorDef {
  id: string;
  kind: "lane" | "orbitL" | "orbitR";
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface FlipperDef {
  side: "L" | "R";
  pivot: Vec;
  length: number;
}

export interface TrapdoorDef {
  x: number;
  y: number;
  r: number;
  exitAt: Vec;
  exitV: Vec;
}

export type TableId = "tavern" | "lounge" | "alley" | "forest";

export interface TableDef {
  id: TableId;
  name: string;
  blurb: string;
  /** Tutorial hints are shown for this table (the Top-Hat Tavern). */
  tutorial: boolean;
  gravity: number;
  /** The multiplier at which the Bot Swarm (chaos mode) wakes. */
  chaosAt: number;
  walls: Wall[];
  bumpers: BumperDef[];
  targets: TargetDef[];
  sensors: SensorDef[];
  flippers: [FlipperDef, FlipperDef];
  plunger: Vec;
  laneX: number;
  drainY: number;
  multiballSpawn: { at: Vec; v: Vec };
  trapdoor?: TrapdoorDef;
}

/** The fictional cast and what each one is on every table. */
export const CAST = {
  bumpers: "Senator Windbag",
  multiplier: "Chad Leverage",
  lightShow: "The Influencer",
  drain: "VC Bro",
  tilt: "The Regulator",
  chaos: "The Bot Swarm",
} as const;

const W = 400;
const MID = 186; // centre of the playfield between x = 20 and the lane wall at 352
const mirrorX = (x: number) => 2 * MID - x;

/** The parts every table shares: outer walls, the top arch, the plunger lane and its one-way gate. */
function shell(): Wall[] {
  const arch: Vec[] = [
    { x: 20, y: 150 }, { x: 34, y: 96 }, { x: 64, y: 58 }, { x: 110, y: 32 }, { x: 160, y: 20 },
    { x: 212, y: 18 }, { x: 262, y: 24 }, { x: 310, y: 40 }, { x: 350, y: 70 }, { x: 374, y: 106 }, { x: 380, y: 150 },
  ];
  const walls: Wall[] = [];
  for (let i = 0; i < arch.length - 1; i++) walls.push({ a: arch[i], b: arch[i + 1] });
  walls.push(
    { a: { x: 20, y: 150 }, b: { x: 20, y: 720 } }, // left wall, down past the left outlane
    { a: { x: 380, y: 150 }, b: { x: 380, y: 704 } }, // plunger lane, outer wall
    { a: { x: 352, y: 704 }, b: { x: 380, y: 704 } }, // plunger lane floor
    { a: { x: 352, y: 200 }, b: { x: 352, y: 720 } }, // plunger lane inner wall, and the right outlane's outer wall
    // One-way gate at the top of the lane: a ball coming down from the playfield is
    // turned back into play; a launched ball coming up the lane passes underneath it.
    { a: { x: 352, y: 200 }, b: { x: 380, y: 176 }, oneWay: { x: -0.6508, y: -0.7593 } },
    // Inlane guides down to the flipper pivots. Outside them, between the post and the
    // wall, are the outlanes: VC Bro's drain lanes. A ball that goes down one is gone.
    { a: { x: 44, y: 566 }, b: { x: 112, y: 626 } },
    { a: { x: mirrorX(44), y: 566 }, b: { x: 260, y: 626 } },
  );
  return walls;
}

/**
 * Two slingshots above the flippers, closed behind so a ball cannot get trapped
 * inside them. The back of each one is also the post between its outlane and inlane.
 */
function slings(kick: number): Wall[] {
  const left: Wall[] = [
    { a: { x: 60, y: 496 }, b: { x: 100, y: 578 }, kick },
    { a: { x: 44, y: 488 }, b: { x: 60, y: 496 } },
    { a: { x: 44, y: 488 }, b: { x: 44, y: 566 } },
    { a: { x: 100, y: 578 }, b: { x: 100, y: 615 } },
  ];
  const right: Wall[] = left.map((w) => ({
    a: { x: mirrorX(w.a.x), y: w.a.y },
    b: { x: mirrorX(w.b.x), y: w.b.y },
    kick: w.kick,
  }));
  return [...left, ...right];
}

/** The multiplier lanes under the arch (Chad Leverage). All three lit doubles the multiplier. */
function multiplierLanes(): { walls: Wall[]; sensors: SensorDef[] } {
  const xs = [130, MID, 242];
  const labels = ["N", "G", "U"]; // Number Go Up
  return {
    walls: [
      { a: { x: 158, y: 74 }, b: { x: 158, y: 112 } },
      { a: { x: 214, y: 74 }, b: { x: 214, y: 112 } },
    ],
    sensors: xs.map((x, i) => ({ id: `lane-${labels[i]}`, kind: "lane" as const, x: x - 12, y: 80, w: 24, h: 30, label: labels[i] })),
  };
}

/** The orbit: through the left side high, then the right side, inside the window is a loop. */
function orbit(): SensorDef[] {
  return [
    { id: "orbit-left", kind: "orbitL", x: 22, y: 130, w: 34, h: 40 },
    { id: "orbit-right", kind: "orbitR", x: 316, y: 130, w: 34, h: 40 },
  ];
}

const FLIPPERS = (length: number): [FlipperDef, FlipperDef] => [
  { side: "L", pivot: { x: 118, y: 640 }, length },
  { side: "R", pivot: { x: mirrorX(118), y: 640 }, length },
];

const COMMON = {
  plunger: { x: 366, y: 690 },
  laneX: 352,
  drainY: 760,
  multiballSpawn: { at: { x: 300, y: 128 }, v: { x: -230, y: 30 } },
};

function predictionStars(x: number): TargetDef[] {
  return [300, 345, 390].map((y, i) => ({ id: `star-${i + 1}`, kind: "star" as const, x, y, r: 9 }));
}

function convictionScales(x: number): TargetDef[] {
  return [300, 345, 390].map((y, i) => ({ id: `scale-${i + 1}`, kind: "scale" as const, x, y, r: 9, order: i + 1, label: String(i + 1) }));
}

const lanes = multiplierLanes();

/** Hub and tutorial. Gentle: one bumper, no hazards, hints on screen. The MADHAT'r bust looms over it. */
const TAVERN: TableDef = {
  id: "tavern",
  name: "Top-Hat Tavern",
  blurb: "Hub and tutorial. The MADHAT'r bust looms over it. Learn the flippers, the plunger and the nudge.",
  tutorial: true,
  gravity: 820,
  chaosAt: 8,
  walls: [...shell(), ...slings(260), ...lanes.walls],
  bumpers: [{ id: "bumper-1", x: MID, y: 250, r: 26 }],
  targets: [...predictionStars(40), ...convictionScales(332)],
  sensors: [...lanes.sensors, ...orbit()],
  flippers: FLIPPERS(56),
  ...COMMON,
};

/** Starter table. Forgiving, lots of mission targets. */
const LOUNGE: TableDef = {
  id: "lounge",
  name: "Exit Liquidity Lounge",
  blurb: "The starter table. Gentle, forgiving, lots of mission targets.",
  tutorial: false,
  gravity: 900,
  chaosAt: 8,
  walls: [...shell(), ...slings(320), ...lanes.walls],
  bumpers: [
    { id: "bumper-1", x: 130, y: 250, r: 22 },
    { id: "bumper-2", x: 240, y: 235, r: 22 },
    { id: "bumper-3", x: MID, y: 320, r: 22 },
  ],
  targets: [
    ...predictionStars(40),
    ...convictionScales(332),
    { id: "heart-1", kind: "heart", x: 84, y: 450, r: 10 },
    { id: "heart-2", kind: "heart", x: mirrorX(84), y: 450, r: 10 },
  ],
  sensors: [...lanes.sensors, ...orbit()],
  flippers: FLIPPERS(52),
  ...COMMON,
};

/** The underworld table: light R-U-G, the trapdoor opens, fall in, claw your way out for a bonus. */
const ALLEY: TableDef = {
  id: "alley",
  name: "Rug Pull Alley",
  blurb: "Light R-U-G and the trapdoor opens. Fall in, then hit EXIT within 8 seconds to escape the rug.",
  tutorial: false,
  gravity: 920,
  chaosAt: 8,
  walls: [...shell(), ...slings(320), ...lanes.walls],
  bumpers: [
    { id: "bumper-1", x: 120, y: 240, r: 21 },
    { id: "bumper-2", x: 252, y: 240, r: 21 },
  ],
  targets: [
    ...predictionStars(40),
    ...convictionScales(332),
    { id: "rug-R", kind: "rug", x: 140, y: 400, r: 9, label: "R" },
    { id: "rug-U", kind: "rug", x: MID, y: 420, r: 9, label: "U" },
    { id: "rug-G", kind: "rug", x: 232, y: 400, r: 9, label: "G" },
    { id: "exit", kind: "exit", x: MID, y: 190, r: 11, label: "EXIT" },
    { id: "heart-1", kind: "heart", x: 84, y: 470, r: 10 },
  ],
  sensors: [...lanes.sensors, ...orbit()],
  flippers: FLIPPERS(52),
  trapdoor: { x: MID, y: 330, r: 16, exitAt: { x: 60, y: 180 }, exitV: { x: 260, y: 120 } },
  ...COMMON,
};

/** Harder: more bots, two hazards, shorter flippers, heavier gravity, and the swarm wakes at x4. */
const FOREST: TableDef = {
  id: "forest",
  name: "The Dark Forest",
  blurb: "Harder. Bots everywhere, narrow lanes, fast multiball. The swarm wakes at x4.",
  tutorial: false,
  gravity: 1050,
  chaosAt: 4,
  walls: [...shell(), ...slings(380), ...lanes.walls],
  bumpers: [
    { id: "bumper-1", x: 110, y: 230, r: 18 },
    { id: "bumper-2", x: 262, y: 230, r: 18 },
    { id: "bumper-3", x: MID, y: 280, r: 18 },
    { id: "bumper-4", x: 140, y: 340, r: 16 },
    { id: "bumper-5", x: 232, y: 340, r: 16 },
  ],
  targets: [
    ...predictionStars(40),
    ...convictionScales(332),
    { id: "heart-1", kind: "heart", x: 84, y: 440, r: 10 },
    { id: "heart-2", kind: "heart", x: mirrorX(84), y: 440, r: 10 },
    { id: "heart-3", kind: "heart", x: MID, y: 420, r: 10 },
  ],
  sensors: [...lanes.sensors, ...orbit()],
  flippers: FLIPPERS(48),
  ...COMMON,
};

export const TABLES: Record<TableId, TableDef> = {
  tavern: TAVERN,
  lounge: LOUNGE,
  alley: ALLEY,
  forest: FOREST,
};

export const TABLE_ORDER: TableId[] = ["tavern", "lounge", "alley", "forest"];

export const PLAYFIELD = { width: W, height: 720, left: 20, mid: MID } as const;

export function isTableId(value: unknown): value is TableId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TABLES, value);
}
