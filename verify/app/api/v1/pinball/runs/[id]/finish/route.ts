import { NextResponse } from "next/server";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { validateLog, type InputLog } from "@/lib/pinball/replay";
import { finishRun } from "@/lib/pinball-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * POST /api/v1/pinball/runs/<id>/finish { log, ticks, claimedScore? }
 *
 * The server replays the input log through the same deterministic engine and keeps
 * ITS score. `claimedScore` is only compared, never used. A run that is not over,
 * expired, or finished faster than it could have been played is rejected.
 *
 * `withRouteGuard` does not thread Next's dynamic `params`, so the guard is called
 * directly here, as in markets/[id]/swap (rate limit, then session).
 */
// LEDGER-FREE: scores a pinball run; no $MADx moves. GamBits are credited through their own journal (lib/gambits-store.ts) while the admin has earning on.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = requireMadxRouteAuth(req, "pinball-run-finish", 20, 60_000);
  if (isAuthResponse(auth)) return auth;

  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ success: false, error: "unknown run" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ success: false, error: "invalid JSON" }, { status: 400 });

  const problem = validateLog(body.log, body.ticks);
  if (problem) return NextResponse.json({ success: false, error: `bad input log: ${problem}` }, { status: 400 });

  if (!hasDatabaseUrl()) {
    return NextResponse.json({ success: false, error: "runs need DATABASE_URL", practice: true }, { status: 503 });
  }

  const claimed = typeof body.claimedScore === "number" && Number.isSafeInteger(body.claimedScore) ? body.claimedScore : null;

  try {
    const result = await finishRun(getDbPool(), {
      runId: id,
      wallet: auth.owner,
      log: body.log as InputLog,
      totalTicks: body.ticks as number,
      claimedScore: claimed,
    });
    if (result.kind === "not-found") return NextResponse.json({ success: false, error: "unknown run" }, { status: 404 });
    if (result.kind === "rejected") {
      return NextResponse.json({ success: false, error: "run rejected", reason: result.reason, runId: result.runId }, { status: 409 });
    }
    return NextResponse.json({ success: true, ...result });
  } catch (e) {
    console.error("pinball/runs/[id]/finish error:", e);
    return NextResponse.json({ success: false, error: "could not finish the run" }, { status: 500 });
  }
}
