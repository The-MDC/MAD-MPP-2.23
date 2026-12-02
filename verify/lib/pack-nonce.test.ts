import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { derivePackNonce } from "@/lib/pack-nonce";

const OWNER = "0x1234567890123456789012345678901234567890";

// The nonce is keyed by PACK_NONCE_SECRET, then SESSION_SECRET. Other test files set
// SESSION_SECRET on process.env directly, so every case here pins both explicitly
// rather than inheriting whatever an earlier file left behind.
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("derivePackNonce (no secret: tests and local dev only)", () => {
  beforeEach(() => {
    vi.stubEnv("PACK_NONCE_SECRET", "");
    vi.stubEnv("SESSION_SECRET", "");
  });

  it("is pinned to known values — sha256(`<owner lower-cased>:<count>`), first four bytes, big-endian", () => {
    // Literals, computed once outside this repo. `expect(f(x)).toBe(f(x))` passes for ANY
    // deterministic function — including one that reads the clock on every call and
    // happens to be evaluated within the same millisecond — so it said nothing about
    // the value. This nonce decides which pack a wallet gets; it is the fairness
    // property open-pack leans on, so the value is pinned, not just its repeatability.
    expect(derivePackNonce(OWNER, 0)).toBe(1041793604);
    expect(derivePackNonce(OWNER, 1)).toBe(435005797);
    expect(derivePackNonce(OWNER, 2)).toBe(2977184083);
    expect(derivePackNonce("0xabcdefabcdefabcdefabcdefabcdefabcdefabcd", 1)).toBe(1761025761);
  });

  it("does not depend on the wallet's letter case — a checksummed and a lower-cased address are one wallet", () => {
    const mixed = "0xAbCdEfAbCdEfAbCdEfAbCdEfAbCdEfAbCdEfAbCd";
    expect(derivePackNonce(mixed, 1)).toBe(derivePackNonce(mixed.toLowerCase(), 1));
    expect(derivePackNonce(mixed, 1)).toBe(1761025761);
  });

  it("is a uint32 — it feeds a seeded generator, not a float", () => {
    for (let count = 0; count < 50; count++) {
      const n = derivePackNonce(OWNER, count);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(0xffffffff);
    }
  });

  it("advances to a different nonce as the counter advances — no free reroll", () => {
    // This is the regression case: a client that could once send the same
    // userNonce twice to get the same pack now can't, because retrying
    // open-pack always consumes the next counter value, not the same one.
    const nonces = new Set([1, 2, 3, 4, 5].map((count) => derivePackNonce(OWNER, count)));
    expect(nonces.size).toBe(5);
  });

  it("does not collide across wallets at the same counter value", () => {
    const other = "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";
    expect(derivePackNonce(OWNER, 1)).not.toBe(derivePackNonce(other, 1));
  });
});

describe("derivePackNonce (keyed: production, where sign-in exists)", () => {
  beforeEach(() => {
    vi.stubEnv("PACK_NONCE_SECRET", "");
    vi.stubEnv("SESSION_SECRET", "");
  });

  it("is HMAC-SHA256(secret, `<owner>:<count>`), pinned, so a player cannot compute it", () => {
    // Literals computed outside this repo with Node's crypto.createHmac.
    vi.stubEnv("PACK_NONCE_SECRET", "test-pack-secret");
    expect(derivePackNonce(OWNER, 1)).toBe(719330553);
    expect(derivePackNonce(OWNER, 2)).toBe(698163713);
    // The unkeyed value for the same input is 435005797: the one anyone could compute.
    expect(derivePackNonce(OWNER, 1)).not.toBe(435005797);
  });

  it("changes with the secret", () => {
    vi.stubEnv("PACK_NONCE_SECRET", "other-secret");
    expect(derivePackNonce(OWNER, 1)).toBe(2624329614);
  });

  it("falls back to SESSION_SECRET, which is set wherever a user can sign in", () => {
    vi.stubEnv("SESSION_SECRET", "test-pack-secret");
    expect(derivePackNonce(OWNER, 1)).toBe(719330553);
  });

  it("prefers PACK_NONCE_SECRET over SESSION_SECRET", () => {
    vi.stubEnv("SESSION_SECRET", "other-secret");
    vi.stubEnv("PACK_NONCE_SECRET", "test-pack-secret");
    expect(derivePackNonce(OWNER, 1)).toBe(719330553);
  });

  it("keeps the no-reroll and case-insensitivity properties when keyed", () => {
    vi.stubEnv("PACK_NONCE_SECRET", "test-pack-secret");
    const nonces = new Set([1, 2, 3, 4, 5].map((count) => derivePackNonce(OWNER, count)));
    expect(nonces.size).toBe(5);
    const mixed = "0xAbCdEfAbCdEfAbCdEfAbCdEfAbCdEfAbCdEfAbCd";
    expect(derivePackNonce(mixed, 1)).toBe(derivePackNonce(mixed.toLowerCase(), 1));
  });
});
