/**
 * The vault's cryptography: a tamper-evident hash chain over the GamBits journal, and encrypted memos.
 *
 * What "encrypted, admin-only vault" means here, precisely:
 *   1. ACCESS: the vault's balance and history are served only by admin routes behind `requireAdmin(req,
 *      "gambits:vault")`; no public route reads them.
 *   2. INTEGRITY: every journal entry carries HMAC-SHA256(key, previous hash + the entry), so editing, deleting or
 *      reordering any past entry breaks every hash after it; `verifyChain` finds the first break. The table is also
 *      append-only by trigger.
 *   3. CONFIDENTIALITY: memos (who, why) are AES-256-GCM encrypted with a key derived from the same secret, so a
 *      database dump does not reveal them. Amounts and account ids stay in the clear on purpose: the database must
 *      enforce "no wallet below zero" and "vault + wallets = 10 billion" itself, atomically, and it cannot do that
 *      over ciphertext. The database's own encryption at rest covers the rest.
 *
 * The key is GAMBITS_VAULT_KEY (at least 32 characters). Without it every GamBits write fails closed.
 */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

export const GENESIS_PREV_HASH = "0".repeat(64);

export function vaultKey(env: Record<string, string | undefined> = process.env): string | null {
  const k = env.GAMBITS_VAULT_KEY;
  return k && k.length >= 32 ? k : null;
}

export interface ChainEntry {
  entryUid: string;
  debitAccount: string;
  creditAccount: string;
  amount: number;
  kind: string;
  rule: string | null;
  ref: string | null;
  createdAt: string; // ISO 8601, fixed by the application before hashing
}

/** Canonical form: a fixed field order, so the same entry always hashes the same. */
export function canonical(e: ChainEntry): string {
  return JSON.stringify([e.entryUid, e.debitAccount, e.creditAccount, e.amount, e.kind, e.rule, e.ref, e.createdAt]);
}

export function chainHash(key: string, prevHash: string, e: ChainEntry): string {
  return createHmac("sha256", key).update(prevHash).update("\n").update(canonical(e)).digest("hex");
}

/** Index of the first entry whose hash does not follow from the one before, or null when the chain is whole. */
export function verifyChain(key: string, rows: Array<ChainEntry & { prevHash: string; chainHash: string }>): number | null {
  let prev = GENESIS_PREV_HASH;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.prevHash !== prev) return i;
    if (chainHash(key, prev, r) !== r.chainHash) return i;
    prev = r.chainHash;
  }
  return null;
}

function memoKey(key: string): Buffer {
  return Buffer.from(hkdfSync("sha256", key, "mad-gambit", "gambits-memo-v1", 32));
}

/** AES-256-GCM, a fresh 12-byte IV each time. Output: v1.<iv>.<ciphertext>.<tag>, base64url. */
export function encryptMemo(key: string, plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", memoKey(key), iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), ct.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

/** Null when the memo was tampered with or the key is wrong (GCM authenticates). */
export function decryptMemo(key: string, sealed: string | null): string | null {
  if (!sealed) return null;
  const parts = sealed.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", memoKey(key), Buffer.from(parts[1], "base64url"));
    decipher.setAuthTag(Buffer.from(parts[3], "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(parts[2], "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
