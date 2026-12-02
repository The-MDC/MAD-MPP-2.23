import { NextResponse } from "next/server";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { getPauseState } from "@/lib/registrar-queue";
import { acceptOffer, cancelOffer } from "@/lib/p2p-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** POST /api/v1/p2p/offers/<id> { action: "accept" | "cancel" } — take a challenge (escrowing your stake) or withdraw your own. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = requireMadxRouteAuth(req, "p2p-act", 20, 60_000);
  if (isAuthResponse(auth)) return auth;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ success: false, error: "unknown challenge" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (body.action !== "accept" && body.action !== "cancel") return NextResponse.json({ success: false, error: "action must be accept or cancel" }, { status: 400 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "P2P needs DATABASE_URL" }, { status: 503 });
  try {
    const pool = getDbPool();
    if (body.action === "accept") {
      const pause = await getPauseState(pool);
      if (pause.paused) return NextResponse.json({ success: false, error: "trading is halted", reason: pause.reason }, { status: 503 });
    }
    const r = body.action === "accept" ? await acceptOffer(pool, id, auth.owner) : await cancelOffer(pool, id, auth.owner);
    if (r.status === "not-found") return NextResponse.json({ success: false, error: "unknown challenge" }, { status: 404 });
    if (r.status === "refused") return NextResponse.json({ success: false, error: r.reason }, { status: r.reason === "insufficient-balance" ? 402 : 409 });
    return NextResponse.json({ success: true, offer: r.offer });
  } catch (e) {
    console.error("p2p/offers/[id] error:", e);
    return NextResponse.json({ success: false, error: "could not update the challenge" }, { status: 500 });
  }
}
