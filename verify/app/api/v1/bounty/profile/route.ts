import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { getBountyProfile, setBountyProfile } from "@/lib/bounty-store";
import { BOUNTY_POLICY, BOUNTY_POLICY_VERSION, SEVERITY_BANDS, COMPONENTS } from "@/lib/gambits/bounty";

/** GET /api/v1/bounty/profile — your bug bounty opt-in, and the policy. */
export async function GET(req: Request) {
  const limited = enforceRateLimit(req, "bounty-profile-read", 30, 60_000);
  if (limited) return limited;
  const policy = { version: BOUNTY_POLICY_VERSION, rules: BOUNTY_POLICY, bands: SEVERITY_BANDS, components: COMPONENTS };
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ success: true, signedIn: false, policy });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "the bounty needs DATABASE_URL", policy }, { status: 503 });
  return NextResponse.json({ success: true, signedIn: true, profile: await getBountyProfile(getDbPool(), session.address), policy });
}

/** POST /api/v1/bounty/profile { optedIn, hallOfFame? } — opt in (accepting the current policy) or out. */
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "bounty-profile", 10, 60_000);
  if (isAuthResponse(auth)) return auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof body.optedIn !== "boolean") return NextResponse.json({ success: false, error: "optedIn must be true or false" }, { status: 400 });
  if (body.hallOfFame !== undefined && typeof body.hallOfFame !== "boolean") return NextResponse.json({ success: false, error: "hallOfFame must be true or false" }, { status: 400 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "the bounty needs DATABASE_URL" }, { status: 503 });
  const profile = await setBountyProfile(getDbPool(), auth.owner, { optedIn: body.optedIn, hallOfFame: body.hallOfFame as boolean | undefined });
  return NextResponse.json({ success: true, profile });
}
