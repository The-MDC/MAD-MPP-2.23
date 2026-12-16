/**
 * MAD Gambit — creator quality-of-life helpers for the open-market floor.
 *
 * Pure functions only (no React, no storage, no clock unless passed in), so every rule a creator sees on
 * /profile and /open-markets/create is tested in lib/creator-tools.test.ts:
 *
 *   creatorDashboard   what each market you made has earned you, split into other traders' trades and
 *                      your own, priced through splitFee() so the numbers cannot drift from the engine
 *   sinceLastLook      what changed since you last opened your profile (the "you earned X since" line)
 *   questionHints      a pre-mint checklist: vague words, no time anchor, a thin source, a near-duplicate
 *   closePresets       one-tap close dates
 *   encodeDraft /      a create-form draft that survives a closed tab: versioned, expiring, and never
 *   decodeDraft        able to crash the form if it is stale or corrupt
 *   shareMessage       the text a creator shares to pull traders into a new market
 *
 * Patterns follow public creator guidance from Manifold (falsifiable question, "before <date>" wording,
 * named source, unique-trader bonuses that exclude your own trades) and the usual draft-autosave
 * failure list; the code is written here, nothing is copied.
 */
import { CREATOR_SHARE_FOLLOWING_BPS, CREATOR_SHARE_FOLLOWING_MIN, PLATFORM, creatorShareBps, creatorStatus, splitFee } from "./gambit-game-math";
import type { OMMarket, OMPosition } from "./open-markets";

/* ── Earnings ────────────────────────────────────────────────────────────── */

/** A cashed-out position, as the demo store keeps it. */
export interface ClosedLike {
  marketId: string;
  stake: number;
  /** Net proceeds after the fee. */
  proceeds: number;
}

export interface CreatorMarketRow {
  id: string;
  title: string;
  emoji: string;
  cls: OMMarket["cls"];
  volume: number;
  traders: number;
  /** Volume that came from your own trades on your own market. */
  ownVolume: number;
  /** Your rung's cut of the fee on other traders' volume. */
  earnedFromOthers: number;
  /** Your rung's cut of the fee on your own volume. */
  earnedFromSelf: number;
  /** Leading outcome and its share of the book, for the row's one-line read. */
  leader: { label: string; p: number } | null;
  closesAt: number | null;
  createdAt: number;
}

export interface CreatorDashboard {
  rows: CreatorMarketRow[];
  totals: { markets: number; volume: number; traders: number; earnedFromOthers: number; earnedFromSelf: number };
  rung: { status: string; shareBps: number };
  /** The next profit-share step (40% at 25,000 followers) and how far away it is, or null once reached. */
  next: { status: string; shareBps: number; marketsToGo: number; followersToGo: number } | null;
}

const FEE_RATE = PLATFORM.FEE_BPS / 10_000;

function lmsrPrices(m: Pick<OMMarket, "outcomes" | "b">): number[] {
  const z = m.outcomes.map((o) => o.q / m.b);
  const top = Math.max(...z);
  const e = z.map((v) => Math.exp(v - top));
  const sum = e.reduce((a, v) => a + v, 0);
  return e.map((v) => v / sum);
}

/** Volume you put through a market yourself: stakes in, and the gross of what you cashed out. */
export function ownVolumeOn(marketId: string, positions: Pick<OMPosition, "marketId" | "stake">[], closed: ClosedLike[]): number {
  const open = positions.filter((x) => x.marketId === marketId).reduce((a, x) => a + x.stake, 0);
  const shut = closed
    .filter((c) => c.marketId === marketId)
    .reduce((a, c) => a + c.stake + (c.proceeds > 0 ? c.proceeds / (1 - FEE_RATE) : 0), 0);
  return open + shut;
}

export function creatorDashboard(input: {
  markets: OMMarket[];
  createdIds: string[];
  positions: Pick<OMPosition, "marketId" | "stake">[];
  closed: ClosedLike[];
  tractionedMarkets?: number;
  followers?: number;
}): CreatorDashboard {
  const tractioned = Math.max(0, input.tractionedMarkets ?? 0);
  const followers = Math.max(0, input.followers ?? 0);
  // Status comes from the traction ladder; pay comes from the 2026-12-15 share rule (followers, VIP, Triple 8).
  const rung = { status: creatorStatus(tractioned, followers).status, shareBps: creatorShareBps({ followers }) };
  const mine = input.markets.filter((m) => input.createdIds.indexOf(m.id) !== -1 && m.origin === "open");

  const rows: CreatorMarketRow[] = mine.map((m) => {
    const volume = Math.max(0, m.volume);
    const ownVolume = Math.min(volume, ownVolumeOn(m.id, input.positions, input.closed));
    const others = volume - ownVolume;
    const p = lmsrPrices(m);
    let lead = -1;
    p.forEach((v, i) => { if (lead < 0 || v > p[lead]) lead = i; });
    return {
      id: m.id,
      title: m.title,
      emoji: m.emoji,
      cls: m.cls,
      volume,
      traders: m.traders,
      ownVolume,
      earnedFromOthers: splitFee(others, rung.shareBps).creatorCut,
      earnedFromSelf: splitFee(ownVolume, rung.shareBps).creatorCut,
      leader: lead >= 0 ? { label: m.outcomes[lead].label, p: p[lead] } : null,
      closesAt: m.closesAt,
      createdAt: m.createdAt,
    };
  });
  rows.sort((a, b) => b.earnedFromOthers + b.earnedFromSelf - (a.earnedFromOthers + a.earnedFromSelf) || b.createdAt - a.createdAt);

  return {
    rows,
    totals: {
      markets: rows.length,
      volume: rows.reduce((a, r) => a + r.volume, 0),
      traders: rows.reduce((a, r) => a + r.traders, 0),
      earnedFromOthers: rows.reduce((a, r) => a + r.earnedFromOthers, 0),
      earnedFromSelf: rows.reduce((a, r) => a + r.earnedFromSelf, 0),
    },
    rung: { status: rung.status, shareBps: rung.shareBps },
    next:
      rung.shareBps < CREATOR_SHARE_FOLLOWING_BPS
        ? {
            status: "25K+ following",
            shareBps: CREATOR_SHARE_FOLLOWING_BPS,
            marketsToGo: 0,
            followersToGo: Math.max(0, CREATOR_SHARE_FOLLOWING_MIN - followers),
          }
        : null,
  };
}

/* ── Since you last looked ───────────────────────────────────────────────── */

/** What the profile remembers between visits: volume and traders per market, and when. */
export interface LookSnapshot {
  at: number;
  markets: Record<string, { volume: number; traders: number }>;
}

export function snapshotOf(rows: Pick<CreatorMarketRow, "id" | "volume" | "traders">[], now: number): LookSnapshot {
  const markets: LookSnapshot["markets"] = {};
  rows.forEach((r) => { markets[r.id] = { volume: r.volume, traders: r.traders }; });
  return { at: now, markets };
}

export interface LookDelta {
  since: number;
  newTraders: number;
  newVolume: number;
  /** Markets that moved, most volume first. */
  moved: { id: string; volume: number; traders: number }[];
}

/**
 * The change since the last snapshot. A market missing from the snapshot counts in full (it was made since);
 * a market whose numbers went down (demo reset) counts as zero, never negative. Null when there is no
 * usable snapshot, so the first visit shows nothing rather than "everything is new".
 */
export function sinceLastLook(rows: Pick<CreatorMarketRow, "id" | "volume" | "traders">[], snap: LookSnapshot | null): LookDelta | null {
  if (!snap || !Number.isFinite(snap.at) || !snap.markets || typeof snap.markets !== "object") return null;
  const moved = rows
    .map((r) => {
      const was = snap.markets[r.id];
      return {
        id: r.id,
        volume: Math.max(0, r.volume - (was ? was.volume : 0)),
        traders: Math.max(0, r.traders - (was ? was.traders : 0)),
      };
    })
    .filter((d) => d.volume > 0 || d.traders > 0)
    .sort((a, b) => b.volume - a.volume);
  return {
    since: snap.at,
    newTraders: moved.reduce((a, d) => a + d.traders, 0),
    newVolume: moved.reduce((a, d) => a + d.volume, 0),
    moved,
  };
}

export function parseSnapshot(raw: string | null): LookSnapshot | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as LookSnapshot;
    if (!v || typeof v.at !== "number" || !v.markets || typeof v.markets !== "object") return null;
    return v;
  } catch {
    return null;
  }
}

/* ── Pre-mint checklist ──────────────────────────────────────────────────── */

export type HintLevel = "ok" | "tip" | "warn";
export interface Hint {
  id: "vague" | "anchor" | "source" | "duplicate" | "compound" | "length";
  level: HintLevel;
  text: string;
  /** For a near-duplicate: the market it resembles. */
  marketId?: string;
}

const VAGUE = /\b(soon|significant(?:ly)?|a lot|lots of|many|major|huge|massive|big|probably|likely|eventually|some(?:time|day)|kind of|sort of|basically|go viral|blow up|trend(?:ing)?)\b/i;
const ANCHOR = /\b(by|before|on|until|in)\s+(?:the\s+end\s+of\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|q[1-4]|\d{4}|\d{1,2}[/-]\d{1,2})/i;
const YEAR = /\b20\d{2}\b/;
const STOP = new Set(["will", "the", "a", "an", "of", "to", "in", "on", "by", "before", "for", "be", "is", "and", "or", "at", "it", "its", "this", "that", "with", "than", "more", "least", "any", "end"]);

function tokens(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((t) => t.length > 1 && !STOP.has(t));
}

/** Jaccard overlap of content words, 0..1. "Will X win?" and "Will X win the award?" score high. */
export function titleSimilarity(a: string, b: string): number {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((t) => { if (B.has(t)) inter++; });
  return inter / (A.size + B.size - inter);
}

export const DUPLICATE_THRESHOLD = 0.6;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "December 31, 2027" in UTC — the wording a time anchor suggests. */
export function longDay(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/**
 * Advice, never a block: validatePrediction() and the server's creatorSpec() stay the only gates. Each hint
 * says what to change, in one line. Returns every check, passed ones as "ok", so the form can show a
 * checklist rather than a wall of warnings.
 */
export function questionHints(
  d: { title: string; resolution: string; closesAt: number | null },
  existing: Pick<OMMarket, "id" | "title">[] = [],
): Hint[] {
  const title = d.title.trim();
  const out: Hint[] = [];

  const vague = title.match(VAGUE);
  out.push(vague
    ? { id: "vague", level: "warn", text: `"${vague[0]}" can be argued either way. Swap it for a number or a named event.` }
    : { id: "vague", level: "ok", text: "Plain, checkable wording." });

  const anchored = ANCHOR.test(title) || YEAR.test(title);
  out.push(anchored || !d.closesAt
    ? { id: "anchor", level: "ok", text: "The question names when." }
    : { id: "anchor", level: "tip", text: `Say when in the question, for example "…before ${longDay(d.closesAt)}?"` });

  const src = d.resolution.trim();
  const named = /https?:\/\/|\.[a-z]{2,}\b/i.test(src) || src.split(/\s+/).filter(Boolean).length >= 3;
  out.push(named
    ? { id: "source", level: "ok", text: "A source traders can check." }
    : { id: "source", level: "warn", text: "Name who reports the result: a publisher, an official page or a link." });

  const compound = (title.match(/\?/g) || []).length > 1 || /\bwill\b[^?]*\b(and|or)\s+will\b/i.test(title);
  out.push(compound
    ? { id: "compound", level: "warn", text: "Ask one thing. Two questions in one market resolve badly." }
    : { id: "compound", level: "ok", text: "One question." });

  out.push(title.length > 140
    ? { id: "length", level: "tip", text: `${title.length} characters. Under 140 reads in full on a market card.` }
    : { id: "length", level: "ok", text: "Fits on a market card." });

  let best: { id: string; title: string; s: number } | null = null;
  if (title.length >= 12) {
    for (const m of existing) {
      const s = titleSimilarity(title, m.title);
      if (s >= DUPLICATE_THRESHOLD && (!best || s > best.s)) best = { id: m.id, title: m.title, s };
    }
  }
  out.push(best
    ? { id: "duplicate", level: "warn", text: `Close to an open market: "${best.title}". Trade that one, or make yours different.`, marketId: best.id }
    : { id: "duplicate", level: "ok", text: "No near-duplicate on the floor." });

  return out;
}

/* ── Close-date presets ──────────────────────────────────────────────────── */

export interface ClosePreset { label: string; day: string }

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** One-tap closes. "End of year" rolls to next year inside the last month so it is never a few days away. */
export function closePresets(now: number): ClosePreset[] {
  const d = new Date(now);
  const y = d.getUTCMonth() === 11 ? d.getUTCFullYear() + 1 : d.getUTCFullYear();
  return [
    { label: "1 week", day: isoDay(now + 7 * 86_400_000) },
    { label: "1 month", day: isoDay(now + 30 * 86_400_000) },
    { label: "3 months", day: isoDay(now + 91 * 86_400_000) },
    { label: "End of year", day: `${y}-12-31` },
  ];
}

/* ── Create-form draft ───────────────────────────────────────────────────── */

export const DRAFT_KEY = "mg_create_draft";
export const DRAFT_VERSION = 1;
export const DRAFT_MAX_AGE_MS = 30 * 86_400_000;

export interface CreateDraft {
  kind: "prediction" | "conviction";
  title: string;
  category: string;
  closes: string;
  resolution: string;
  prob: number;
  side: "forward" | "counterfactual";
  root: string;
  branches: string[];
}

/** True when there is nothing worth keeping (an untouched form). */
export function isBlankDraft(d: CreateDraft): boolean {
  return !d.title.trim() && !d.resolution.trim() && !d.root.trim() && d.branches.every((b) => !b.trim());
}

export function encodeDraft(d: CreateDraft, now: number): string {
  return JSON.stringify({ v: DRAFT_VERSION, at: now, d });
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : null);

/**
 * A stored draft, or null if it is missing, from another version, older than 30 days or the wrong shape.
 * Every field is re-checked, so a hand-edited or half-written entry cannot crash the form.
 */
export function decodeDraft(raw: string | null, now: number): { draft: CreateDraft; savedAt: number } | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  const o = v as { v?: unknown; at?: unknown; d?: unknown };
  if (o.v !== DRAFT_VERSION || typeof o.at !== "number" || !Number.isFinite(o.at) || !o.d || typeof o.d !== "object") return null;
  if (now - o.at > DRAFT_MAX_AGE_MS || o.at - now > 60_000) return null;
  const d = o.d as Record<string, unknown>;
  const kind = d.kind === "conviction" ? "conviction" : d.kind === "prediction" ? "prediction" : null;
  const side = d.side === "counterfactual" ? "counterfactual" : d.side === "forward" ? "forward" : null;
  const title = str(d.title, 400), category = str(d.category, 40), closes = str(d.closes, 10), resolution = str(d.resolution, 400), root = str(d.root, 400);
  const prob = typeof d.prob === "number" && Number.isFinite(d.prob) ? Math.min(98, Math.max(2, Math.round(d.prob))) : null;
  const branches = Array.isArray(d.branches) ? d.branches.slice(0, 8).map((b) => (typeof b === "string" ? b.slice(0, 200) : "")) : null;
  if (!kind || !side || title === null || category === null || closes === null || resolution === null || root === null || prob === null || !branches) return null;
  const draft: CreateDraft = { kind, title, category, closes, resolution, prob, side, root, branches };
  return isBlankDraft(draft) ? null : { draft, savedAt: o.at };
}

/* ── Sharing ─────────────────────────────────────────────────────────────── */

/** The line a creator posts. Plain text, no tracking parameters, the current lean in whole percent. */
export function shareMessage(m: Pick<OMMarket, "title" | "outcomes" | "b">, url: string): string {
  const p = lmsrPrices(m);
  let lead = 0;
  p.forEach((v, i) => { if (v > p[lead]) lead = i; });
  const lean = m.outcomes.length ? ` The floor says ${m.outcomes[lead].label} at ${Math.round(p[lead] * 100)}%.` : "";
  return `${m.title.trim()}${lean} Take a side on MAD Gambit: ${url}`;
}
