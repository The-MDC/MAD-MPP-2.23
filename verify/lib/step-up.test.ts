import { describe, expect, it } from "vitest";
import { SESSION_MAX_AGE } from "@/lib/session";
import { STEP_UP_MAX_AGE_S } from "@/lib/gambits/economy";
import { isFreshSession, sessionAgeSeconds } from "@/lib/step-up";

const NOW = 1_800_000_000;
const sessionSignedInAgo = (s: number) => ({ address: "0x1234567890123456789012345678901234567890" as const, chainId: 42170, exp: NOW - s + SESSION_MAX_AGE });

describe("step-up re-authentication", () => {
  it("measures a session's age from its expiry", () => {
    expect(sessionAgeSeconds(sessionSignedInAgo(0), NOW)).toBe(0);
    expect(sessionAgeSeconds(sessionSignedInAgo(600), NOW)).toBe(600);
  });

  it("lets a swap or purchase through only within 15 minutes of signing in", () => {
    expect(STEP_UP_MAX_AGE_S).toBe(900);
    expect(isFreshSession(sessionSignedInAgo(0), STEP_UP_MAX_AGE_S, NOW)).toBe(true);
    expect(isFreshSession(sessionSignedInAgo(900), STEP_UP_MAX_AGE_S, NOW)).toBe(true);
    expect(isFreshSession(sessionSignedInAgo(901), STEP_UP_MAX_AGE_S, NOW)).toBe(false);
    expect(isFreshSession(sessionSignedInAgo(7 * 3600), STEP_UP_MAX_AGE_S, NOW)).toBe(false);
  });
});
