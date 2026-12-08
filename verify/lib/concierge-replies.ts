/**
 * MADHAT'r's banked lines, used when someone wants banter about a market and the knowledge file has nothing to quote.
 * ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 * House rules apply to every line (content/madhatr/knowledge.md): no advice on what to buy, sell or bet, and no
 * invented figures. Which line gets used is learned from visitors' votes (lib/concierge-bandit.ts). A line's id is its
 * position, so add new lines at the END of a list.
 */

export const TONES = ["Satirical", "Controversial", "Analytical"] as const;
export type Tone = (typeof TONES)[number];
export type Band = "low" | "high";

export const toneOf = (t: unknown): Tone => ((TONES as readonly unknown[]).includes(t) ? (t as Tone) : "Satirical");
export const bandOf = (risk: number): Band => (risk > 0.55 ? "high" : "low");

export const REPLIES: Record<Tone, Record<Band, string[]>> = {
  Satirical: {
    low: [
      "Eh, that market's got some spin on it — like meatballs, rolled just enough. Nothin' crazy though.",
      "Looks cleaner than my Sunday fedora from here. Still check the volume yourself; bot farms own hats too.",
      "Solid pick, kid. Won't make you a legend, but it won't embarrass you either.",
      "That one's about as spicy as a hospital cannoli. Which ain't nothin'. Read how it resolves before you fall in love.",
      "I've seen tamer markets, but they were farmers' markets. Selling radishes.",
      "Quiet little market. The kind that sits in the corner and turns out to own the building.",
      "The crowd's price is the headline. The resolution rule is the fine print, and the fine print is where hats go to cry.",
      "Respectable. Not a love story, not a power ballad. More of a hold-music situation.",
      "Free-play floor, kid: demo $MADx, real bragging rights. Embarrass yourself with confidence.",
      "Three fedoras out of five, strictly for entertainment. The fedoras don't pay out.",
    ],
    high: [
      "Now THAT'S a conviction play! The Shield exists for nights like this: 28.8% to 40% of the stake back if it loses, for a 2% to 4% premium.",
      "Fuhgeddaboudit. Better odds at the Sunday raffle. But hey, that's the degen life.",
      "Cap detected on that headline. Big cap. Somethin' smells off and it ain't the cannolis, so read the fine print before you get romantic.",
      "Oh, we're doing THAT tonight. Somebody dim the lights and cue the power ballad.",
      "That's a swing so big the Paseome just grew a branch to watch it.",
      "Bold. The last guy that bold wore two top hats at once.",
      "If this lands, you'll never shut up about it. If it don't, your card gets a scar and you get a great story.",
      "Volatility's doing the cha-cha and it did not ask who's leading.",
      "I smell drama, and for once it ain't my lunch.",
      "The Shield won't save your pride, only part of your stake. It's loss mitigation, not insurance.",
    ],
  },
  Controversial: {
    low: [
      "You want the truth? That market's a wokie fever dream dressed up as conviction. And I've seen the dress.",
      "I've seen more reliable predictions from a Magic 8-Ball, and the 8-Ball don't lie about it.",
      "Half the folks pricing this read the headline and skipped the article. The other half wrote the headline.",
      "Pundits are certain about it, which is the most worrying thing I've heard all week.",
      "Everybody's got a take. Takes don't get resolved; markets do.",
      "It's priced like the crowd's being polite. I ain't never been polite.",
      "The vibes are doing all the work here, and the vibes are unionised.",
      "I'd call it overhyped, but hype's got lawyers now.",
      "Somebody's very sure about this. Somebody was very sure about pagers, too.",
    ],
    high: [
      "South Park meets MAD Magazine take: this one's a punchline waiting to happen. I just hope you ain't the setup.",
      "This is either genius or a five-alarm dumpster fire. No in-between. You set the dial to MAX DEGEN, so I brought the extinguisher.",
      "That's not a market, that's a bar fight with a closing time.",
      "Somebody's about to look like a prophet and everybody else like they sell prophet hats.",
      "The experts already saved a draft that says nobody could have seen this coming.",
      "Spicy. Like arguing about battle rap at a funeral.",
      "The crowd's loud, which proves it has lungs and nothing else.",
      "Hot take: certainty is a costume. This market's wearing the whole wardrobe.",
      "I'd pay to watch this resolve. Lucky for me it's free-play, so I'm watching for nothing.",
    ],
  },
  Analytical: {
    low: [
      "Check two things behind the price: how much volatility the book is carrying, and how deep it is. A shallow book moves a long way on a small stake.",
      "A price is the crowd's implied probability, not a promise: a 61% market still goes the other way about four times in ten.",
      "Start with the resolution rule: what exactly counts, who decides, and by when. Surprises live there more often than in the odds.",
      "Read the price as a probability: 0.40 means the crowd puts it near 40%. The useful question is what evidence would move that number.",
      "The platform fee is 1.88%, so a difference of opinion smaller than the cost of expressing it is not much of an opinion.",
      "Base rates first: how often does this kind of thing happen at all? Then adjust for what is special this time.",
      "Separate the headline from the claim. A market resolves on the claim.",
      "Depth matters as much as price. A thin book can show a confident number that very little stake is holding up.",
      "Update in steps: new evidence should move an estimate by how surprising it is, not by how loud it is.",
    ],
    high: [
      "High conviction usually travels with high variance. Volatility-adjusted sizing is the idea that the same belief deserves a smaller stake when the price swings harder.",
      "A volume jump of a couple of standard deviations tells you something changed, not what changed. Tail risk lives in that gap.",
      "Fast price moves mix new information with crowd reflex. The first tells you something; the second tends to fade.",
      "High volatility widens the range of outcomes without telling you which side of it you are on.",
      "Correlated positions are one position in a bigger hat: if the same event sinks them all, count them together.",
      "The Kelly idea in one line: stake shrinks as edge shrinks, and with no edge it is zero.",
      "Shield maths: a 2% to 4% premium buys back 28.8% to 40% of a losing stake. It lifts the worst case and costs some of the best.",
      "A confident-sounding source is not evidence. Ask what it observed, when, and whether anyone independent saw it too.",
      "Variance is not edge. A long shot can pay big and still have been priced too high.",
    ],
  },
};

export const REGEN_ESCALATION = [
  "Yeah yeah, one more time — {line}",
  "Alright kid, you asked for it: {line} — and I ain't holdin' back this time.",
  "You keep pressing that button like it owes you money: {line}",
];

export const replyArm = (tone: Tone, band: Band, index: number): string => `bank:${tone}:${band}:${index}`;

export function bankFor(tone: Tone, risk: number): { arm: string; text: string }[] {
  const band = bandOf(risk);
  return REPLIES[tone][band].map((text, i) => ({ arm: replyArm(tone, band, i), text }));
}

export function withRegen(line: string, regenCount: number): string {
  if (regenCount < 1) return line;
  return REGEN_ESCALATION[Math.min(regenCount - 1, REGEN_ESCALATION.length - 1)].replace("{line}", () => line);
}

/** "What about this market?" and the like. Anything asking what to do with it is advice, and is not banter. */
export function isMarketBanter(text: string): boolean {
  if (/\bshould (i|we)\b|\bwould you\b/i.test(text)) return false;
  return /\b(this|that|my)\s+(market|bet|pick|play|position|call|one|headline|trade|line|prediction|odds)\b/i.test(text)
    || /\b(rate|roast|hype)\s+(this|that|my)\b/i.test(text);
}
