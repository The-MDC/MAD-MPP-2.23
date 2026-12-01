import { NextResponse } from "next/server";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { ENGINE_VERSION } from "@/lib/pinball/engine";
import { isTableId } from "@/lib/pinball/tables";
import { dailyTable } from "@/lib/pinball/daily";
import { gamBitsLive, startRun } from "@/lib/pinball-store";

/**
 * POST /api/v1/pinball/runs { tableId } or { daily: true } — start a GAFFE-O-MATIC run
 * for the signed-in wallet. Returns the run id the finish call must quote. The wallet
 * comes from the session, never the body.
 *
 * Without a session or a database the game is still fully playable as practice; it
 * just records nothing (the client handles the 401 or 503).
 */
// LEDGER-FREE: records that a pinball run started; no $MADx moves. GamBits are a separate, not-yet-live points ledger (MASTER Workstream P).
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "pinball-run-start", 20, 60_000);
  if (isAuthResponse(auth)) return auth;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const daily = body.daily === true;
  const today = dailyTable();
  const tableId = daily ? today.tableId : body.tableId;
  if (!isTableId(tableId)) {
    return NextResponse.json({ success: false, error: "unknown table" }, { status: 400 });
  }
  if (!hasDatabaseUrl()) {
    return NextResponse.json({ success: false, error: "runs need DATABASE_URL", practice: true }, { status: 503 });
  }

  try {
    const runId = await startRun(getDbPool(), auth.owner, tableId, daily ? today.dateKey : null);
    return NextResponse.json({
      success: true,
      runId,
      tableId,
      daily,
      dateKey: daily ? today.dateKey : null,
      engineVersion: ENGINE_VERSION,
      gamBitsLive: gamBitsLive(),
    });
  } catch (e) {
    console.error("pinball/runs error:", e);
    return NextResponse.json({ success: false, error: "could not start a run" }, { status: 500 });
  }
}
