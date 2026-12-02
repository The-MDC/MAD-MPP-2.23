import { NextResponse } from "next/server";
import { isDenied, requireAdmin } from "@/lib/admin-guard";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { expireOffers } from "@/lib/p2p-store";

/** POST /api/admin/p2p { action: "expire" } — refund every open challenge past its 48 hours. */
export async function POST(req: Request) {
  const s = await requireAdmin(req, "p2p:settle");
  if (isDenied(s)) return s;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (body.action !== "expire") return NextResponse.json({ success: false, error: "action must be expire" }, { status: 400 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "P2P needs DATABASE_URL" }, { status: 503 });
  return NextResponse.json({ success: true, expired: await expireOffers(getDbPool()) });
}
