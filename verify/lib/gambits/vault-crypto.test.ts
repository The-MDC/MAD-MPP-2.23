import { describe, expect, it } from "vitest";
import { GENESIS_PREV_HASH, chainHash, decryptMemo, encryptMemo, vaultKey, verifyChain, type ChainEntry } from "@/lib/gambits/vault-crypto";

const KEY = "k".repeat(40);

function entry(i: number): ChainEntry {
  return {
    entryUid: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    debitAccount: "vault:reserve",
    creditAccount: "wallet:0x1234567890123456789012345678901234567890",
    amount: 1000 + i,
    kind: "earn",
    rule: "presence_minute",
    ref: `ref-${i}`,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, 0, i)).toISOString(),
  };
}

function chain(n: number) {
  const rows: Array<ChainEntry & { prevHash: string; chainHash: string }> = [];
  let prev = GENESIS_PREV_HASH;
  for (let i = 0; i < n; i++) {
    const e = entry(i);
    const h = chainHash(KEY, prev, e);
    rows.push({ ...e, prevHash: prev, chainHash: h });
    prev = h;
  }
  return rows;
}

describe("the vault's hash chain", () => {
  it("verifies an intact chain", () => {
    expect(verifyChain(KEY, chain(25))).toBeNull();
    expect(verifyChain(KEY, [])).toBeNull();
  });

  it("finds the first entry that was edited, deleted, reordered or forged", () => {
    const edited = chain(10);
    edited[4] = { ...edited[4], amount: edited[4].amount + 1 };
    expect(verifyChain(KEY, edited)).toBe(4);

    const deleted = chain(10);
    deleted.splice(3, 1);
    expect(verifyChain(KEY, deleted)).toBe(3);

    const reordered = chain(10);
    [reordered[5], reordered[6]] = [reordered[6], reordered[5]];
    expect(verifyChain(KEY, reordered)).toBe(5);

    expect(verifyChain("other-key-other-key-other-key-other", chain(3))).toBe(0);
  });

  it("is deterministic and depends on every field", () => {
    const e = entry(1);
    const h = chainHash(KEY, GENESIS_PREV_HASH, e);
    expect(chainHash(KEY, GENESIS_PREV_HASH, e)).toBe(h);
    for (const change of [{ amount: 9 }, { kind: "bounty" }, { rule: null }, { ref: "z" }, { debitAccount: "x" }, { creditAccount: "y" }, { createdAt: "2026-12-02T00:00:00.000Z" }]) {
      expect(chainHash(KEY, GENESIS_PREV_HASH, { ...e, ...change })).not.toBe(h);
    }
  });
});

describe("encrypted memos", () => {
  it("round-trips, and the ciphertext hides the text", () => {
    const sealed = encryptMemo(KEY, "Bug bounty reward for report 123");
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain("Bug bounty");
    expect(decryptMemo(KEY, sealed)).toBe("Bug bounty reward for report 123");
  });

  it("uses a fresh IV each time", () => {
    expect(encryptMemo(KEY, "same")).not.toBe(encryptMemo(KEY, "same"));
  });

  it("returns null for the wrong key or a tampered memo (GCM authenticates)", () => {
    const sealed = encryptMemo(KEY, "secret");
    expect(decryptMemo("z".repeat(40), sealed)).toBeNull();
    const parts = sealed.split(".");
    parts[2] = parts[2].slice(0, -2) + (parts[2].endsWith("AA") ? "BB" : "AA");
    expect(decryptMemo(KEY, parts.join("."))).toBeNull();
    expect(decryptMemo(KEY, "nonsense")).toBeNull();
    expect(decryptMemo(KEY, null)).toBeNull();
  });

  it("needs a key of at least 32 characters, or the vault stays locked", () => {
    expect(vaultKey({})).toBeNull();
    expect(vaultKey({ GAMBITS_VAULT_KEY: "short" })).toBeNull();
    expect(vaultKey({ GAMBITS_VAULT_KEY: KEY })).toBe(KEY);
  });
});
