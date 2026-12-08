/**
 * Card-art prompt rules. Pure: no network, no storage, so the admin page and the route share them.
 *
 * ARCHETYPES ONLY. A card shows an invented character in a role ("a founder", "a politician"), never a real person's
 * name or likeness. The same rule the Z-Liar Meter follows: it prices a claim, never a speaker.
 */
import type { Rarity } from "./gambit-game-math";

/** Keyed by the canonical on-chain faction ids (FACTION_CANONICAL_IDS). Every example is an archetype. */
export const FACTION_ART = {
  disruptors: {
    display: "Disruptors",
    style: "futuristic, holographic, circuit-board patterns, glass office, cyan neon and chrome",
    examples: [
      "a founder in a hoodie with a unicorn horn growing from their head, stock ticker behind",
      "a robot executive holding an oversized phone, confetti made of notifications",
    ],
  },
  elites: {
    display: "Classics & Influencers",
    style: "selfie pose, ring light, velvet and rose gold, followers counter, old-money portraits",
    examples: [
      "an influencer inside a gilded picture frame, viral notifications exploding around them",
      "an aristocrat with a monocle and a teacup, scandal newspaper folded under one arm",
    ],
  },
  chaos: {
    display: "The Villains",
    style: "dark theatrical lighting, smoke, crimson and black onyx, dramatic cape, scheming grin",
    examples: [
      "a cartoon mastermind at an enormous desk, a trap door under their chair",
      "a corporate raider on a trading floor, money raining, a cigar the size of a baguette",
    ],
  },
  "drama-guild": {
    display: "Pop Icons",
    style: "stage lights, microphone, vinyl records, purple neon and platinum shimmer",
    examples: [
      "a pop star with oversized headphones and a sound-wave aura",
      "a rapper with a gold chain that spells out the beat drop",
    ],
  },
  degens: {
    display: "The Memes",
    style: "internet chaos, glitch art, pixel stars, orange glow, absurd proportions",
    examples: [
      "a frog in a tiny crown riding a rocket made of notifications",
      "a dog in sunglasses at a trading terminal, the chart going vertical",
    ],
  },
  royalists: {
    display: "Screen Gods",
    style: "glamorous, spotlight, red carpet, golden statue, dramatic shadows, magenta glow",
    examples: [
      "a leading actor frozen mid-gasp as paparazzi flashes burst around them",
      "a director with a megaphone and an ego that has its own spotlight",
    ],
  },
  masses: {
    display: "The Athletes",
    style: "athletic, stadium lights, trophy, sweat, intensity, green neon and bronze",
    examples: [
      "a champion hoisting an oversized trophy, a stadium roaring behind",
      "a sports agent in sunglasses holding a briefcase that is bigger than they are",
    ],
  },
  "mad-council": {
    display: "Politicos",
    style: "podium, flags, power suit, stern expression, crimson and silver",
    examples: [
      "a politician at a podium with an oversized gavel, courtroom drawn in the background",
      "campaign-trail chaos: confetti, a debate stage, a microphone on a very long boom",
    ],
  },
} as const;

export type FactionId = keyof typeof FACTION_ART;

/** Same order as RARITY_ORDER. Higher rarity, richer frame. */
export const RARITY_FRAME: Record<Rarity, string> = {
  Common: "plain steel frame",
  Uncommon: "bronze frame",
  Rare: "silver foil frame",
  Epic: "purple holographic frame",
  Legendary: "gold foil frame with engraved filigree",
  "Golden Hand": "molten gold frame, a gilded hand at the corner",
  Mythic: "one-of-one obsidian and gold frame, impossible to reproduce",
};

export const isFaction = (x: unknown): x is FactionId => typeof x === "string" && Object.hasOwn(FACTION_ART, x);
export const isRarity = (x: unknown): x is Rarity => typeof x === "string" && Object.hasOwn(RARITY_FRAME, x);

const LIKENESS = /\b(looks? like|resembl\w+|likeness|based on (?:the )?(?:real|actual)|real (?:person|politician|celebrity))\b/i;

/**
 * Why a description is refused, or null. Crude on purpose: a false refusal costs one rewrite, a false pass costs a
 * likeness. It cannot catch a name typed in lower case, so every draft is still reviewed by a person.
 */
export function subjectProblem(subject: unknown): string | null {
  if (typeof subject !== "string") return "Describe the character.";
  const s = subject.trim();
  if (s.length < 8) return "Describe the character in a few words.";
  if (s.length > 300) return "Keep the description under 300 characters.";
  if (/\p{Lu}/u.test(s.replace(/^(A|An|The)\b/, ""))) {
    return "Use lower case. Capital letters usually mean a name, and cards never depict a real person.";
  }
  if (LIKENESS.test(s)) return "Describe a role, not a likeness of a real person.";
  return null;
}

export function buildCardPrompt(subject: string, faction: FactionId, rarity: Rarity): string {
  return [
    "stylised 3D animated film render, satirical portrait of an invented cartoon character",
    subject.trim(),
    FACTION_ART[faction].style,
    "exaggerated features, oversized head, dramatic lighting, dark background #0A0A0F",
    `trading card, ${RARITY_FRAME[rarity]}`,
    "highly detailed, no lettering, no logos",
  ].join(", ");
}
