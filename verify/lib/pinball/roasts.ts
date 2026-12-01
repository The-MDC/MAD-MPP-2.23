/**
 * The MADHAT'r's roast lines for GAFFE-O-MATIC.
 *
 * Presentation only: a line never changes a score or an earning ("roast never
 * affects earning", guardrail 7). Canned lines need no network; a model is never
 * called per player or per event.
 *
 * The lines are the design's 46 (2026-11-12, Part 3 §5), copied as written, plus
 * the few events the design had no line for (Mid verdict, chaos, hazard, ball save,
 * all missions, falling into the rug, a mild stall line and a mild Gigachad line),
 * written here in the same voice and marked `// new`.
 *
 * Guardrails these lines are tested against (Part 3 §9): punch up and sideways,
 * never at a player's money, identity, body or background; no real people or
 * brands by name; 100 characters or fewer, the platform's roast-renderer limit.
 */
import type { PinballEvent } from "./engine";

export type Heat = "mild" | "spicy" | "scorched";

export const HEATS: Heat[] = ["mild", "spicy", "scorched"];

export type RoastEvent =
  | "FIRST_GAME"
  | "DRAIN"
  | "TRY_AGAIN"
  | "TILT_WARNING"
  | "TILT"
  | "MULTIPLIER"
  | "MULTIBALL"
  | "LOOP"
  | "TRICK_SHOT"
  | "GROUP_COMPLETE"
  | "UNDERWORLD_UNLOCKED"
  | "RUG_PULL"
  | "ESCAPE_BONUS"
  | "GOT_LUCKY"
  | "DIAMOND_HANDS"
  | "STALL"
  | "PERSONAL_BEST"
  | "REDEMPTION"
  | "CHAOS"
  | "HAZARD"
  | "BALL_SAVED"
  | "MISSIONS_COMPLETE"
  | "GAME_OVER_NGMI"
  | "GAME_OVER_MID"
  | "GAME_OVER_RESPECTABLE"
  | "GAME_OVER_WAGMI"
  | "GAME_OVER_GIGACHAD"
  | "DAILY_DONE";

export const MAX_ROAST_CHARS = 100;

type Lines = Partial<Record<Heat, readonly string[]>>;

export const ROASTS: Record<RoastEvent, Lines> = {
  FIRST_GAME: {
    mild: ["Welcome, honored guest! I roast, you flip. Try not to drain in under three seconds."],
  },
  DRAIN: {
    mild: ["Gravity: 1. You: 0. Whaddaya gonna do, sue it?", "Down the hole. Exit liquidity, y'know."],
    spicy: [
      "Straight down, like every 'guaranteed' crypto yield. Fuhgeddaboudit.",
      "That drain has a better track record than most hedge funds.",
    ],
    scorched: [
      "That wasn't a drain, that was a rug pull. And you wrote the contract. Beautiful.",
      "I've seen smoother exits from a Senate hearing. You okay, champ?",
    ],
  },
  TRY_AGAIN: {
    mild: ["Mulligan! First one's free. Don't tell the regulators.", "Oh, you're still here? Fine, free ball. I'm a softie."],
    spicy: ["Free retry. Even a lying politician gets a do-over. Don't push it."],
  },
  TILT_WARNING: {
    mild: ["Easy on the shaking, pal. This table's got feelings."],
    spicy: ["Two bumps. Third one and it's 'This Is Fine' o'clock."],
  },
  TILT: {
    mild: ["TILT! This is fine. Everything is fine. Fuhgeddaboudit."],
    spicy: ["You shook the table like it owed you money. It doesn't. Ball's gone."],
    scorched: ["Tilt. You bullied furniture and lost. Put that in your pitch deck."],
  },
  MULTIPLIER: {
    mild: ["Number go up! Number go up! Don't think about it, just enjoy."],
    spicy: ["Multiplier up. The line only goes up. In this one room. Briefly."],
    scorched: ["Multiplier doubled. Genius! Wait till the market, uh, ball, turns."],
  },
  MULTIBALL: {
    mild: ["Five balls! Look at you, a one-man liquidity event!"],
    spicy: ["Multiball: everybody's a genius in a bull market. Enjoy it, genius."],
    scorched: ["Five balls, zero plan. A hedge fund in its natural habitat."],
  },
  LOOP: {
    mild: ["Round and round! Like a Senate committee, but it gets somewhere."],
  },
  TRICK_SHOT: {
    mild: ["Trick shot! Skill issue? Not today. Who are you, and what'd you do with the player?"],
    scorched: ["Okay, that was actually good. I'm pretending I didn't see it."],
  },
  GROUP_COMPLETE: {
    mild: ["Set complete. The audit passes. Barely. Allegedly."],
    spicy: ["Group cleared. Your reward: the warm glow of a job half-done."],
  },
  UNDERWORLD_UNLOCKED: {
    mild: ["Trapdoor's open. That's a rug pull, but with a bonus. Go on, fall."],
  },
  RUG_PULL: {
    mild: ["Down the trapdoor! Now claw your way out. Hit EXIT, champ."], // new
    spicy: ["Welcome to the Underworld, where the yield is 4000% and the audit is 'trust me'."],
  },
  ESCAPE_BONUS: {
    mild: ["You escaped the rug! Frame this. Nobody else ever does."],
    spicy: ["Out of the rug pull with bonus points. Call the history books. Or a lawyer."],
  },
  GOT_LUCKY: {
    mild: ["Lucky! Even a stopped clock's right twice a day. Take the win."],
    scorched: ["That was luck, not skill. Please do not put 'trader' on your resume."],
  },
  DIAMOND_HANDS: {
    mild: ["Diamond hands, huh? Hold it. Hold it. ...Okay, you can let go now."],
  },
  STALL: {
    mild: ["Ball's taking a nap. I gave it a little kick. Flip something, champ."], // new
    spicy: ["Stalling? Even Congress moves faster than this. Flip something."],
  },
  PERSONAL_BEST: {
    mild: ["New personal best! Go ahead, tell your cat. I'll wait."],
    spicy: ["New high score. It's not a pump, it's just you finally getting good."],
  },
  REDEMPTION: {
    mild: ["Comeback ball! Double multiplier. The MADHAT'r believes in redemption arcs."],
    spicy: ["You gaffed hard enough to earn a bailout. Government-style. Use it wisely."],
  },
  CHAOS: {
    mild: ["The Bot Swarm is awake! Every bumper's live and paying double. Go!"], // new
    spicy: ["Bots everywhere. Finally, a market with honest volume. Twelve seconds."], // new
  },
  HAZARD: {
    mild: ["Cracked heart. Affliction stings. Steer clear, champ."], // new
  },
  BALL_SAVED: {
    mild: ["Ball save! The bailout window was still open. Don't get used to it."], // new
  },
  MISSIONS_COMPLETE: {
    mild: ["All four missions in one ball. The MADHAT'r is speechless. Briefly."], // new
  },
  GAME_OVER_NGMI: {
    mild: ["Final score: sure, why not. I've seen worse. Not often, but I have."],
    spicy: ["NGMI... this time. But hey, nobody ever gets good on the first ball."],
    scorched: ["Score so low the ball filed a complaint. Back in line, champ."],
  },
  GAME_OVER_MID: {
    mild: ["Mid. Not a rug, not a moon. Respectable is one good ball away."], // new
    spicy: ["Mid. Perfectly balanced, like a committee report nobody read."], // new
  },
  GAME_OVER_RESPECTABLE: {
    mild: ["Respectable! The kind of score you could bring home to Ma."],
    spicy: ["Solid. Not a legend, not a lawsuit. A comfortable middle."],
  },
  GAME_OVER_WAGMI: {
    mild: ["WAGMI! You earned that hat tip. Top-hat tip. Same thing."],
  },
  GAME_OVER_GIGACHAD: {
    mild: ["Gigachad! The MADHAT'r tips the top hat. Both hands. Tell no one."], // new
    spicy: ["Gigachad score. The MADHAT'r bows. Slightly. Don't make it weird."],
  },
  DAILY_DONE: {
    mild: ["Daily table cleared. Come back tomorrow, I'll have new headlines to abuse."],
  },
};

/** Which roast, if any, an engine event earns. Ball-by-ball drains in a multiball are not roasted; losing the ball is. */
export function roastEventFor(e: PinballEvent): RoastEvent | null {
  switch (e.type) {
    case "BALL_LOST":
      return "DRAIN";
    case "GAME_OVER":
      switch (e.detail) {
        case "NGMI":
          return "GAME_OVER_NGMI";
        case "Mid":
          return "GAME_OVER_MID";
        case "Respectable":
          return "GAME_OVER_RESPECTABLE";
        case "WAGMI":
          return "GAME_OVER_WAGMI";
        case "Gigachad":
          return "GAME_OVER_GIGACHAD";
        default:
          return null;
      }
    case "TRY_AGAIN":
    case "TILT_WARNING":
    case "TILT":
    case "MULTIPLIER":
    case "MULTIBALL":
    case "LOOP":
    case "TRICK_SHOT":
    case "GROUP_COMPLETE":
    case "UNDERWORLD_UNLOCKED":
    case "RUG_PULL":
    case "ESCAPE_BONUS":
    case "GOT_LUCKY":
    case "DIAMOND_HANDS":
    case "STALL":
    case "REDEMPTION":
    case "CHAOS":
    case "HAZARD":
    case "BALL_SAVED":
    case "MISSIONS_COMPLETE":
      return e.type;
    default:
      return null;
  }
}

/** Higher numbers win when two roasts are due at once. */
export function roastPriority(r: RoastEvent): number {
  if (r.startsWith("GAME_OVER")) return 5;
  if (r === "PERSONAL_BEST" || r === "REDEMPTION") return 4;
  if (r === "TILT" || r === "MULTIBALL" || r === "ESCAPE_BONUS" || r === "MISSIONS_COMPLETE") return 3;
  if (r === "DRAIN" || r === "TRY_AGAIN" || r === "BALL_SAVED" || r === "RUG_PULL" || r === "CHAOS") return 2;
  return 1;
}

/**
 * A line for the event at the chosen heat. Falls back to a lower heat, never
 * repeats the last line shown when another exists, and returns null only when the
 * event has no line at all.
 */
export function roastFor(event: RoastEvent, heat: Heat, lastShown?: string | null, rng: () => number = Math.random): string | null {
  const order: Heat[] = heat === "scorched" ? ["scorched", "spicy", "mild"] : heat === "spicy" ? ["spicy", "mild"] : ["mild"];
  for (const h of order) {
    const all = ROASTS[event]?.[h] ?? [];
    if (all.length === 0) continue;
    const pool = all.length > 1 ? all.filter((l) => l !== lastShown) : all;
    return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  }
  return null;
}
