import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { myReports, submitReport } from "@/lib/bounty-store";

/** GET /api/v1/bounty/reports — your reports and where each one stands. */
export async function GET(req: Request) {
  const limited = enforceRateLimit(req, "bounty-reports-read", 30, 60_000);
  if (limited) return limited;
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "the bounty needs DATABASE_URL" }, { status: 503 });
  return NextResponse.json({ success: true, reports: await myReports(getDbPool(), session.address) }, { headers: { "cache-control": "no-store" } });
}

/** POST /api/v1/bounty/reports { title, component, severity, description, steps?, impact?, attachments? } */
// LEDGER-FREE: files a bug report; any reward is GamBits paid later by triage, never $MADx.
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "bounty-report", 5, 60_000);
  if (isAuthResponse(auth)) return auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ success: false, error: "invalid JSON" }, { status: 400 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "the bounty needs DATABASE_URL" }, { status: 503 });
  try {
    const r = await submitReport(getDbPool(), auth.owner, {
      title: body.title,
      component: body.component,
      severity: body.severity,
      description: body.description,
      steps: body.steps,
      impact: body.impact,
      attachments: body.attachments,
    });
    if (r.status === "refused") return NextResponse.json({ success: false, error: r.reason }, { status: 400 });
    return NextResponse.json({ success: true, reportId: r.reportId });
  } catch (e) {
    console.error("bounty/reports error:", e);
    return NextResponse.json({ success: false, error: "could not file the report" }, { status: 500 });
  }
}
