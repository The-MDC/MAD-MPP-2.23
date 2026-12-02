import { NextResponse } from "next/server";
import { isDenied, requireAdmin } from "@/lib/admin-guard";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { triage } from "@/lib/bounty-store";
import { SEVERITIES, type BountyStatus, type Severity } from "@/lib/gambits/bounty";

/** POST /api/admin/bounty/<id> { to, severityFinal?, rewardGamBits?, duplicateOf?, note? } — triage; "rewarded" pays GamBits from the vault. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireAdmin(req, "bounty:triage");
  if (isDenied(s)) return s;
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.to !== "string") return NextResponse.json({ success: false, error: "to is required" }, { status: 400 });
  if (body.severityFinal !== undefined && !SEVERITIES.includes(body.severityFinal as Severity)) {
    return NextResponse.json({ success: false, error: "unknown severity" }, { status: 400 });
  }
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "the bounty needs DATABASE_URL" }, { status: 503 });
  const r = await triage(getDbPool(), id, `${s.role}:${s.sub}`, {
    to: body.to as BountyStatus,
    severityFinal: body.severityFinal as Severity | undefined,
    rewardGamBits: body.rewardGamBits === undefined ? undefined : Number(body.rewardGamBits),
    duplicateOf: typeof body.duplicateOf === "string" ? body.duplicateOf : undefined,
    note: typeof body.note === "string" ? body.note : undefined,
  });
  if (r.status === "not-found") return NextResponse.json({ success: false, error: "unknown report" }, { status: 404 });
  if (r.status === "refused") return NextResponse.json({ success: false, error: r.reason }, { status: 409 });
  return NextResponse.json({ success: true, report: r.report });
}
