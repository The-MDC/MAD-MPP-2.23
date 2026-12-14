import { NextResponse } from "next/server";
import { isDenied, requireAdmin } from "@/lib/admin-guard";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { settleOffer } from "@/lib/p2p-store";
import { audit } from "@/lib/admin-store";

/**
 * POST /api/admin/p2p/<id> { action: "settle", winningSide } | { action: "void" } — settle a challenge on its market's
 * resolved outcome (until resolution is wired to P2P, MASTER S8, a resolver does this here), or void it.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireAdmin(req, "p2p:settle");
  if (isDenied(s)) return s;
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "P2P needs DATABASE_URL" }, { status: 503 });
  let r;
  if (body.action === "void") r = await settleOffer(getDbPool(), id, "void");
  else if (body.action === "settle" && typeof body.winningSide === "string" && body.winningSide) r = await settleOffer(getDbPool(), id, { winningSide: body.winningSide });
  else return NextResponse.json({ success: false, error: "action must be settle (with winningSide) or void" }, { status: 400 });
  if (r.status === "not-found") return NextResponse.json({ success: false, error: "unknown challenge" }, { status: 404 });
  if (r.status === "refused") return NextResponse.json({ success: false, error: r.reason }, { status: 409 });
  // Settling moves value, so it leaves an audit line like every other admin action that does.
  await audit(getDbPool(), s.sub, body.action === "void" ? "p2p-void" : "p2p-settle", `${id} ${body.action === "void" ? "void" : String(body.winningSide)} -> ${r.offer.winner ?? "refunded"}`);
  return NextResponse.json({ success: true, offer: r.offer });
}
