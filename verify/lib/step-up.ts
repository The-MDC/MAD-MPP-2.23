import { SESSION_MAX_AGE, type SessionPayload } from "@/lib/session";
import { STEP_UP_MAX_AGE_S } from "@/lib/gambits/economy";

/**
 * Re-authentication for sensitive actions (the 2025-10-04 Dev Scope's "force re-auth for sensitive actions"):
 * a GamBits swap or purchase needs a session signed in within the last 15 minutes. A session is minted with an
 * 8-hour expiry, so its sign-in time is `exp - SESSION_MAX_AGE`.
 */
export function sessionAgeSeconds(s: SessionPayload, nowS = Math.floor(Date.now() / 1000)): number {
  return nowS - (s.exp - SESSION_MAX_AGE);
}

export function isFreshSession(s: SessionPayload, maxAgeS = STEP_UP_MAX_AGE_S, nowS?: number): boolean {
  return sessionAgeSeconds(s, nowS) <= maxAgeS;
}

export const REAUTH_REQUIRED = {
  success: false,
  error: "reauth-required",
  message: "For your safety, sign in with your wallet again to do this (sessions older than 15 minutes cannot swap or buy).",
} as const;
