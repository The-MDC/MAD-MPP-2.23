/**
 * The GamBits economy: the numbers and the pure rules (MASTER Workstream G$; founder, 2026-12-01).
 *
 * Founder's rules, as given:
 *   - 10,000,000,000 GamBits in reserve, in an admin-only vault. Every payout comes from it.
 *   - 100,000 GamBits = $10 worth of $MADx (so 10,000 GamBits = $1). The swap runs through the platform's own swap.
 *   - Earned through activity (pinball first, then time on platform, social activity and the rest of `EARN_RULES`).
 *   - Bought with fiat: at most 3 buys and $500 a month per profile, never transferable, and credited at 50%:
 *     $10 buys 50,000 GamBits, not 100,000. The buyer must accept that in writing first.
 *   - Buying can be switched off for the whole platform, and switched on per tier (User through Creator VIP).
 *   - Every fee on the platform is the 1.88% rake, P2P included. Converting GamBits is not a fee and has none.
 *   - US only (New Mexico LLC).
 *
 * Pure: no I/O. The database side is lib/gambits-store.ts.
 */
import { createHash } from "node:crypto";
import { PLATFORM } from "@/lib/gambit-game-math";
import type { TierId } from "@/lib/brand-symbols";

/* ── Supply and rates ──────────────────────────────────────────────────────────────────────────────────────── */

export const GAMBITS_RESERVE = 10_000_000_000;
/** 100,000 GamBits = $10 (founder, 2026-12-01). */
export const GAMBITS_PER_USD = 10_000;
export const VAULT_ACCOUNT = "vault:reserve";
export const walletAccount = (wallet: string) => `wallet:${wallet.trim().toLowerCase()}`;

/** Credited GamBits settle (become swappable) after this many days, so a flagged credit can be reversed first. */
export const COOLING_DAYS = 7;
/** Sensitive actions (a swap, a purchase) need a session signed in within this many seconds. */
export const STEP_UP_MAX_AGE_S = 15 * 60;
/** The $MADx price the swap uses must have been set within this many hours. */
export const PRICE_MAX_AGE_HOURS = 24;

export const isWallet = (w: unknown): w is string => typeof w === "string" && /^0x[0-9a-f]{40}$/.test(w.trim().toLowerCase());

export const usdForGamBits = (g: number): number => g / GAMBITS_PER_USD;

/* ── Swap: GamBits to $MADx ───────────────────────────────────────────────────────────────────────────────── */

export const SWAP_MIN_GAMBITS = 100_000;
export const SWAP_STEP_GAMBITS = 10_000;

export type SwapProblem = "not-a-whole-step" | "below-minimum" | "no-price" | "stale-price" | "bad-amount";

export interface SwapQuote {
  gamBits: number;
  usd: number;
  madx: number;
  madxUsdPrice: number;
}

/** $MADx for GamBits at the admin-set price, rounded DOWN to the $MADx ledger's 6 decimals. */
export function swapQuote(gamBits: number, madxUsdPrice: number | null, priceSetAt: Date | null, now = new Date()): SwapQuote | SwapProblem {
  if (!Number.isSafeInteger(gamBits) || gamBits <= 0) return "bad-amount";
  if (gamBits < SWAP_MIN_GAMBITS) return "below-minimum";
  if (gamBits % SWAP_STEP_GAMBITS !== 0) return "not-a-whole-step";
  if (madxUsdPrice === null || !(madxUsdPrice > 0)) return "no-price";
  if (!priceSetAt || now.getTime() - priceSetAt.getTime() > PRICE_MAX_AGE_HOURS * 3_600_000) return "stale-price";
  const usd = usdForGamBits(gamBits);
  const madx = Math.floor((usd / madxUsdPrice) * 1e6) / 1e6;
  return { gamBits, usd, madx, madxUsdPrice };
}

/* ── Purchases ────────────────────────────────────────────────────────────────────────────────────────────── */

export const PURCHASE_MAX_PER_MONTH = 3;
export const PURCHASE_MAX_USD_CENTS_PER_MONTH = 50_000;
export const PURCHASE_MIN_USD_CENTS = 500;
/** Purchased GamBits are credited at half their face value. */
export const PURCHASE_CREDIT_BPS = 5_000;
export const ALL_TIERS: TierId[] = ["user", "minor", "cr8tr", "vip", "creatorVip"];

export const PURCHASE_DISCLAIMER_VERSION = "2026-12-01";
export const PURCHASE_DISCLAIMER =
  "Buying GamBits gives you half of what earning the same value would. Every $10 you pay buys the face value of 100,000 " +
  "GamBits but credits 50,000 GamBits to your profile, which swap for $5 worth of $MADx. Earned GamBits swap at the full " +
  "rate (100,000 GamBits for $10 worth of $MADx). You can buy at most 3 times and $500 in total a calendar month (UTC). " +
  "GamBits cannot be transferred to anyone else, have no cash value outside the platform's swap, settle after 7 days, " +
  "and $MADx has a price that can fall. GamBits are not wages or an investment.";

export const disclaimerHash = (): string => createHash("sha256").update(`${PURCHASE_DISCLAIMER_VERSION}\n${PURCHASE_DISCLAIMER}`).digest("hex");

export interface PurchaseQuote {
  usdCents: number;
  faceGamBits: number;
  creditedGamBits: number;
  penaltyGamBits: number;
}

export function purchaseQuote(usdCents: number): PurchaseQuote {
  const faceGamBits = (usdCents * GAMBITS_PER_USD) / 100;
  const creditedGamBits = Math.floor((faceGamBits * PURCHASE_CREDIT_BPS) / 10_000);
  return { usdCents, faceGamBits, creditedGamBits, penaltyGamBits: faceGamBits - creditedGamBits };
}

export type PurchaseProblem =
  | "purchases-off"
  | "tier-not-eligible"
  | "country-not-allowed"
  | "disclaimer-not-accepted"
  | "not-whole-dollars"
  | "below-minimum"
  | "too-many-this-month"
  | "over-monthly-limit";

export interface PurchaseCheck {
  usdCents: number;
  purchasesEnabled: boolean;
  enabledTiers: string[];
  tier: TierId;
  country: string | null;
  allowedCountries: string[];
  disclaimerAccepted: { version: unknown; hash: unknown };
  monthCount: number;
  monthUsdCents: number;
}

/** Every rule a purchase must pass, in the order a buyer would want to hear them. */
export function purchaseProblem(c: PurchaseCheck): PurchaseProblem | null {
  if (!c.purchasesEnabled) return "purchases-off";
  if (!c.enabledTiers.includes(c.tier)) return "tier-not-eligible";
  if (!c.country || !c.allowedCountries.includes(c.country.toUpperCase())) return "country-not-allowed";
  if (c.disclaimerAccepted.version !== PURCHASE_DISCLAIMER_VERSION || c.disclaimerAccepted.hash !== disclaimerHash()) return "disclaimer-not-accepted";
  if (!Number.isSafeInteger(c.usdCents) || c.usdCents % 100 !== 0) return "not-whole-dollars";
  if (c.usdCents < PURCHASE_MIN_USD_CENTS) return "below-minimum";
  if (c.monthCount >= PURCHASE_MAX_PER_MONTH) return "too-many-this-month";
  if (c.monthUsdCents + c.usdCents > PURCHASE_MAX_USD_CENTS_PER_MONTH) return "over-monthly-limit";
  return null;
}

/** The calendar month a purchase counts against, UTC. */
export const monthKey = (d: Date = new Date()): string => d.toISOString().slice(0, 7);

/** Countries purchases are open to. US only by default (the company is a New Mexico LLC). */
export function allowedCountries(env: Record<string, string | undefined> = process.env): string[] {
  const raw = env.GAMBITS_PURCHASE_COUNTRIES ?? "US";
  return raw.split(",").map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z]{2}$/.test(s));
}

/* ── P2P: the 1.88% rake ──────────────────────────────────────────────────────────────────────────────────── */

export const P2P_ACCEPT_WINDOW_H = 48;
export const P2P_MIN_STAKE = 1;
export const P2P_MAX_STAKE = 5_000;

export interface P2PSettlement {
  pot: number;
  rake: number;
  winnerPayout: number;
}

/** A settled challenge pays the winner both stakes less the platform's 1.88% (FEE_BPS 188) on the pot. */
export function p2pSettlement(stake: number): P2PSettlement {
  // In whole micro-$MADx, so no float ever decides the rake: the rake rounds DOWN, the winner gets the rest.
  const potMicro = Math.round(stake * 2 * 1e6);
  const rakeMicro = Math.floor((potMicro * PLATFORM.FEE_BPS) / 10_000);
  return { pot: potMicro / 1e6, rake: rakeMicro / 1e6, winnerPayout: (potMicro - rakeMicro) / 1e6 };
}

export type P2PProblem = "bad-stake" | "stake-too-small" | "stake-too-large" | "self-challenge" | "bad-taker" | "bad-market" | "bad-side";

export function p2pOfferProblem(o: { maker: string; taker: unknown; marketId: unknown; side: unknown; stake: unknown }): P2PProblem | null {
  const stake = Number(o.stake);
  if (!Number.isFinite(stake) || stake <= 0) return "bad-stake";
  if (stake < P2P_MIN_STAKE) return "stake-too-small";
  if (stake > P2P_MAX_STAKE) return "stake-too-large";
  if (o.taker !== null && o.taker !== undefined && o.taker !== "") {
    if (!isWallet(o.taker)) return "bad-taker";
    if (String(o.taker).toLowerCase() === o.maker.toLowerCase()) return "self-challenge";
  }
  if (typeof o.marketId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(o.marketId)) return "bad-market";
  if (typeof o.side !== "string" || !/^[A-Za-z0-9 _-]{1,40}$/.test(o.side)) return "bad-side";
  return null;
}
