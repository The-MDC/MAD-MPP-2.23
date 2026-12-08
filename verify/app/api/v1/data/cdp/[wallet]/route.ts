import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/session";
import { getDbPool } from "@/lib/db";
import { getProfile } from "@/lib/data-platform/cdp";
import { hasDatabaseUrl } from "@/lib/database-url";

/** GET /api/v1/data/cdp/<wallet> — the wallet's CDP profile. */
export async function GET(req: Request, { params }: { params: Promise<{ wallet: string }> }) {
  const { wallet } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet))
    return NextResponse.json({ success: false, error: "invalid wallet" }, { status: 400 });
  // A profile is its owner's: without this any visitor could read any wallet's activity.
  if (getSessionFromRequest(req)?.address.toLowerCase() !== wallet.toLowerCase())
    return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
  if (!hasDatabaseUrl())
    return NextResponse.json({ success: false, error: "DATABASE_URL not set" }, { status: 503 });

  try {
    const profile = await getProfile(getDbPool(), wallet);
    return NextResponse.json({ success: true, profile });
  } catch (e) {
    console.error("data/cdp GET error:", e);
    return NextResponse.json({ success: false, error: "Internal error" }, { status: 500 });
  }
}
