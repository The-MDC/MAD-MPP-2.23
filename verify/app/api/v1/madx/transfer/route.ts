import { NextResponse } from "next/server";
import { isAuthResponse, requireMadxRouteAuth } from "@/lib/madx-route-auth";

/**
 * POST /api/v1/madx/transfer — refused. Beta points are not transferable (founder, 2026-12-15): points sent
 * wallet to wallet would be a bearer instrument. The route stays so old clients get a clear answer.
 */
export async function POST(req: Request) {
  const auth = requireMadxRouteAuth(req, "madx-transfer", 30, 60_000);
  if (isAuthResponse(auth)) return auth;
  return NextResponse.json({ success: false, error: "Beta points are not transferable" }, { status: 403 });
}
