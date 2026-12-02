import { createHash, createHmac } from "node:crypto";

/**
 * Derives the pack-generation nonce server-side from wallet identity plus a
 * persisted, monotonic per-wallet counter (customer_accounts.pack_open_count)
 * — never from client input. The counter only moves forward and each value
 * is consumed once, so retrying open-pack advances to a new nonce instead of
 * rerolling the same one for free.
 *
 * KEYED, SO NO ONE OUTSIDE THE SERVER CAN COMPUTE IT. Unkeyed, the nonce was
 * sha256(`<wallet>:<count>`): anyone could work out any wallet's next pack before
 * paying for it, and because beta credits transfer freely, screen fresh wallets
 * and open packs only on those whose next roll is rare. With a server secret the
 * input is the same but the value is HMAC-SHA256, which needs the secret.
 *
 * The secret is PACK_NONCE_SECRET, falling back to SESSION_SECRET (always set
 * wherever a user can sign in, and open-pack requires a session). With neither
 * set, it is the unkeyed hash: that only happens in tests and local dev, where
 * no one can sign in to buy a pack anyway.
 *
 * Still NOT the VRF work (MASTER Part V Phase 3): the operator can compute the
 * value, so this is not provable fairness to a user. It closes prediction by
 * players, not trust in the house.
 */
function packNonceSecret(): string | undefined {
  return process.env.PACK_NONCE_SECRET || process.env.SESSION_SECRET || undefined;
}

export function derivePackNonce(owner: string, packOpenCount: number): number {
  const input = `${owner.toLowerCase()}:${packOpenCount}`;
  const secret = packNonceSecret();
  const digest = secret
    ? createHmac("sha256", secret).update(input).digest()
    : createHash("sha256").update(input).digest();
  return digest.readUInt32BE(0);
}
