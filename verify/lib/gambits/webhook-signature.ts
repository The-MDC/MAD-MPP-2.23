import { createHmac, timingSafeEqual } from "node:crypto";

/** A signature older or newer than this many seconds is refused (replay protection). */
export const WEBHOOK_TOLERANCE_S = 300;

/** The header a payment provider (or our relay in front of it) must send. */
export function signWebhook(secret: string, raw: string, t = Math.floor(Date.now() / 1000)): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex")}`;
}

/** Verify `x-gambits-signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`, in constant time. */
export function verifyWebhookSignature(secret: string, header: string | null, raw: string, nowS = Math.floor(Date.now() / 1000)): boolean {
  if (!header) return false;
  const parts: Record<string, string> = {};
  for (const kv of header.split(",")) {
    const i = kv.indexOf("=");
    if (i > 0) parts[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
  }
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(nowS - t) > WEBHOOK_TOLERANCE_S || !/^[0-9a-f]{64}$/.test(parts.v1 ?? "")) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex"));
  const got = Buffer.from(parts.v1);
  return want.length === got.length && timingSafeEqual(want, got);
}
