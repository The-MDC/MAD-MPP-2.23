import { NextResponse } from "next/server";
import { isDenied, requireAdmin } from "@/lib/admin-guard";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { triageQueue } from "@/lib/bounty-store";
import type { BountyStatus } from "@/lib/gambits/bounty";

/** GET /api/admin/bounty?status=open|<status> — the triage queue. */
export async function GET(req: Request) {
  const s = await requireAdmin(req, "bounty:triage");
  if (isDenied(s)) return s;
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "the bounty needs DATABASE_URL" }, { status: 503 });
  const status = (new URL(req.url).searchParams.get("status") ?? "open") as BountyStatus | "open";
  return NextResponse.json({ success: true, reports: await triageQueue(getDbPool(), status) }, { headers: { "cache-control": "no-store" } });
}
