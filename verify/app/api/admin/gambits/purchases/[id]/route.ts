import { NextResponse } from "next/server";
import { isDenied, requireAdmin } from "@/lib/admin-guard";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { closePurchase, confirmPurchase } from "@/lib/gambits-store";

/** POST /api/admin/gambits/purchases/<id> { action: "confirm", providerRef } | { action: "fail" | "cancel" } — for payments confirmed outside the webhook. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireAdmin(req, "gambits:manage");
  if (isDenied(s)) return s;
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  const pool = getDbPool();
  if (body.action === "confirm") {
    const providerRef = String(body.providerRef ?? "").slice(0, 200);
    if (!providerRef) return NextResponse.json({ success: false, error: "providerRef required (the payment's reference)" }, { status: 400 });
    const r = await confirmPurchase(pool, { purchaseId: id, provider: `admin:${s.sub}`.slice(0, 40), providerRef });
    return NextResponse.json({ success: r.status === "credited", ...r }, { status: r.status === "not-found" ? 404 : 200 });
  }
  if (body.action === "fail" || body.action === "cancel") {
    const ok = await closePurchase(pool, id, body.action === "fail" ? "failed" : "cancelled", `${s.role}:${s.sub}`);
    return NextResponse.json({ success: ok });
  }
  return NextResponse.json({ success: false, error: "action must be confirm, fail or cancel" }, { status: 400 });
}
