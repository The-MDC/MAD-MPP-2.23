import { NextRequest, NextResponse } from "next/server";
import { sameOrigin } from "@/lib/agent-defense";
import { clientKey } from "@/lib/agent-gate";
import { dbQuery } from "@/lib/admin-guard";
import { isKnownArm, recordVote } from "@/lib/concierge-bandit";
import { memorySubject } from "@/lib/concierge-memory";
import { hasDatabaseUrl } from "@/lib/database-url";
import { loadKnowledge } from "@/lib/madhatr-knowledge";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getSessionFromRequest } from "@/lib/session";

/** POST /api/concierge/feedback { arm, vote: 1 | -1 } — a visitor's thumbs up or down on one reply. */
// PUBLIC-ROUTE: guests rate the guest-facing concierge. Same-origin, rate-limited, only arms the server can issue,
// and one vote per person, arm and day, so one visitor cannot steer what everyone else hears.
export async function POST(req: NextRequest) {
    const limited = enforceRateLimit(req, "concierge-feedback", 30, 60_000);
    if (limited) return limited;
    if (!sameOrigin(req)) return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });

    const body = await req.json().catch(() => null);
    const arm = typeof body?.arm === "string" ? body.arm : "";
    const vote = body?.vote === 1 ? 1 : body?.vote === -1 ? -1 : null;
    if (vote === null || !isKnownArm(arm, loadKnowledge().sections.map((s) => s.title))) {
        return NextResponse.json({ success: false, error: "bad request" }, { status: 400 });
    }
    if (!hasDatabaseUrl()) return NextResponse.json({ success: false }, { status: 503 });
    try {
        const wallet = getSessionFromRequest(req)?.address?.toLowerCase() ?? null;
        await recordVote(dbQuery(), memorySubject(wallet ?? `anon:${clientKey(req)}`), arm, vote);
    } catch (error) {
        console.error("Concierge feedback error:", error);
        return NextResponse.json({ success: false }, { status: 503 });
    }
    return NextResponse.json({ success: true });
}
