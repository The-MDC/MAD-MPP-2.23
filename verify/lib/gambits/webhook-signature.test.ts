import { describe, expect, it } from "vitest";
import { WEBHOOK_TOLERANCE_S, signWebhook, verifyWebhookSignature } from "@/lib/gambits/webhook-signature";

const SECRET = "s".repeat(40);
const BODY = JSON.stringify({ purchaseId: "00000000-0000-4000-8000-000000000001", status: "paid", provider: "test", providerRef: "pay_1" });
const T = 1_800_000_000;

describe("purchase webhook signature", () => {
  it("accepts a correct signature", () => {
    expect(verifyWebhookSignature(SECRET, signWebhook(SECRET, BODY, T), BODY, T)).toBe(true);
    expect(verifyWebhookSignature(SECRET, signWebhook(SECRET, BODY, T), BODY, T + WEBHOOK_TOLERANCE_S)).toBe(true);
  });

  it("refuses a tampered body, the wrong secret, and a missing or malformed header", () => {
    const h = signWebhook(SECRET, BODY, T);
    expect(verifyWebhookSignature(SECRET, h, BODY.replace("paid", "PAID"), T)).toBe(false);
    expect(verifyWebhookSignature("z".repeat(40), h, BODY, T)).toBe(false);
    expect(verifyWebhookSignature(SECRET, null, BODY, T)).toBe(false);
    expect(verifyWebhookSignature(SECRET, "", BODY, T)).toBe(false);
    expect(verifyWebhookSignature(SECRET, "t=abc,v1=zz", BODY, T)).toBe(false);
    expect(verifyWebhookSignature(SECRET, `t=${T}`, BODY, T)).toBe(false);
    expect(verifyWebhookSignature(SECRET, `t=${T},v1=${"0".repeat(64)}`, BODY, T)).toBe(false);
  });

  it("refuses a replay outside the 5-minute window, old or from the future", () => {
    const h = signWebhook(SECRET, BODY, T);
    expect(verifyWebhookSignature(SECRET, h, BODY, T + WEBHOOK_TOLERANCE_S + 1)).toBe(false);
    expect(verifyWebhookSignature(SECRET, h, BODY, T - WEBHOOK_TOLERANCE_S - 1)).toBe(false);
  });

  it("a timestamp swapped into the header does not reuse an old signature", () => {
    const old = signWebhook(SECRET, BODY, T);
    const forged = old.replace(`t=${T}`, `t=${T + 100}`);
    expect(verifyWebhookSignature(SECRET, forged, BODY, T + 100)).toBe(false);
  });
});
