/**
 * Fee waterfall for the madgambit.io calculator.
 *
 * A line-for-line port of `splitFee` in verify/lib/gambit-game-math.ts (the code is the
 * implementation authority). verify/lib/site-fee-calc.test.ts runs both over a grid of inputs
 * and fails if they ever disagree, so the site cannot drift from the engine.
 *
 *   gross     = volume x 1.88%
 *   creator   = gross x creator share           (creator-made markets only; 0 for platform-run)
 *   net       = gross - creator
 *   community = net x 28.8%
 *   protocol  = net - community
 */
export const FEE_BPS = 188;
export const COMMUNITY_SHARE_BPS = 2880;
/**
 * Creator share of the 1.88% fee (revised 2026-12-15): 28.8% for every creator, 40% once the
 * creator has 25,000+ followers, 60% for a VIP seat (4,888 seats) or a Triple 8 Golden Ticket.
 * Mirrors creatorShareBps in verify/lib/gambit-game-math.ts.
 */
export const CREATOR_SHARE_FOLLOWING_MIN = 25_000;
export const CREATOR_RUNGS = [
  { id: "platform", label: "Platform-run market", bps: 0 },
  { id: "everyone", label: "Creator-made, every creator", bps: 2880 },
  { id: "following", label: "Creator-made, 25K+ followers", bps: 4000 },
  { id: "vip", label: "Creator-made, VIP seat or Triple 8 Golden Ticket", bps: 6000 },
];

const bpsToPct = (bps) => bps / 10_000;

export function splitFee(volume, creatorShareBps = 0) {
  const v = Number.isFinite(volume) && volume > 0 ? volume : 0;
  const grossFee = v * bpsToPct(FEE_BPS);
  const safeBps = Math.min(6000, Math.max(0, creatorShareBps));
  const creatorCut = grossFee * bpsToPct(safeBps);
  const platformNet = grossFee - creatorCut;
  const communityCut = platformNet * bpsToPct(COMMUNITY_SHARE_BPS);
  const protocolCut = platformNet - communityCut;
  return { grossFee, creatorCut, platformNet, communityCut, protocolCut };
}
