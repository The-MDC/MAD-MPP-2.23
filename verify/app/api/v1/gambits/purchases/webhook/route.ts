import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { closePurchase, confirmPurchase } from "@/lib/gambits-store";
import { verifyWebhookSignature } from "@/lib/gambits/webhook-signature";

/**
 * POST /api/v1/gambits/purchases/webhook — the payment provider's confirmation.
 * Body: { purchaseId, status: "paid" | "failed", provider, providerRef }.
 */
// PUBLIC-ROUTE: called by the payment provider, not a signed-in user. Its guard is an HMAC signature over the raw body with GAMBITS_PAYMENT_WEBHOOK_SECRET, a 5-minute timestamp window against replay, and a unique provider reference so a payment credits once.
// LEDGER-FREE: credits GamBits through lib/gambits-store.ts (its own journal); no $MADx moves.
export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "gambits-webhook", 120, 60_000);
  if (limited) return limited;
  const secret = process.env.GAMBITS_PAYMENT_WEBHOOK_SECRET;
  if (!secret || secret.length < 32) return NextResponse.json({ success: false, error: "webhook not configured" }, { status: 503 });
  const raw = await req.text();
  if (!verifyWebhookSignature(secret, req.headers.get("x-gambits-signature"), raw)) {
    return NextResponse.json({ success: false, error: "bad signature" }, { status: 401 });
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: "invalid JSON" }, { status: 400 });
  }
  const purchaseId = String(body.purchaseId ?? "");
  if (!/^[0-9a-f-]{36}$/.test(purchaseId)) return NextResponse.json({ success: false, error: "unknown purchase" }, { status: 404 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  const pool = getDbPool();
  if (body.status === "failed") {
    const closed = await closePurchase(pool, purchaseId, "failed", `provider:${String(body.provider ?? "unknown").slice(0, 40)}`);
    return NextResponse.json({ success: closed });
  }
  if (body.status !== "paid") return NextResponse.json({ success: false, error: "status must be paid or failed" }, { status: 400 });
  const providerRef = String(body.providerRef ?? "").slice(0, 200);
  if (!providerRef) return NextResponse.json({ success: false, error: "providerRef required" }, { status: 400 });
  try {
    const r = await confirmPurchase(pool, { purchaseId, provider: String(body.provider ?? "provider").slice(0, 40), providerRef });
    if (r.status === "not-found") return NextResponse.json({ success: false, error: "unknown purchase" }, { status: 404 });
    if (r.status === "refused") return NextResponse.json({ success: false, error: r.reason }, { status: 409 });
    return NextResponse.json({ success: true, ...r });
  } catch (e) {
    console.error("gambits/purchases/webhook error:", e);
    return NextResponse.json({ success: false, error: "could not confirm" }, { status: 500 });
  }
}
