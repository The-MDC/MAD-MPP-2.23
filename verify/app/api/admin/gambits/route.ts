import { NextResponse } from "next/server";
import { isDenied, requireAdmin } from "@/lib/admin-guard";
import { can } from "@/lib/admin-auth";
import { hasDatabaseUrl } from "@/lib/database-url";
import { getDbPool } from "@/lib/db";
import { readSettings, settingsPatchProblem, updateSettings, vaultSummary, type SettingsPatch } from "@/lib/gambits-store";

/**
 * GET /api/admin/gambits — the switches, and (master only, perm gambits:vault) the reserve vault: its balance,
 * the conservation check (vault + wallets = 10,000,000,000), the whole hash chain verified, and the latest entries
 * with their memos decrypted.
 */
export async function GET(req: Request) {
  const s = await requireAdmin(req, "gambits:manage");
  if (isDenied(s)) return s;
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  const pool = getDbPool();
  const settings = await readSettings(pool);
  const vault = can(s.role, "gambits:vault") ? await vaultSummary(pool) : null;
  return NextResponse.json({ success: true, settings, vault }, { headers: { "cache-control": "no-store" } });
}

/** POST /api/admin/gambits { earningEnabled?, purchasesEnabled?, purchaseTiers?, swapsEnabled?, madxUsdPrice?, dailyBudget? } */
export async function POST(req: Request) {
  const s = await requireAdmin(req, "gambits:manage");
  if (isDenied(s)) return s;
  const body = (await req.json().catch(() => null)) as SettingsPatch | null;
  if (!body || typeof body !== "object") return NextResponse.json({ success: false, error: "invalid JSON" }, { status: 400 });
  const patch: SettingsPatch = {};
  for (const k of ["earningEnabled", "purchasesEnabled", "purchaseTiers", "swapsEnabled", "madxUsdPrice", "dailyBudget"] as const) {
    if (k in body) (patch as Record<string, unknown>)[k] = (body as Record<string, unknown>)[k];
  }
  const problem = settingsPatchProblem(patch);
  if (problem) return NextResponse.json({ success: false, error: problem }, { status: 400 });
  if (!hasDatabaseUrl()) return NextResponse.json({ success: false, error: "GamBits need DATABASE_URL" }, { status: 503 });
  const settings = await updateSettings(getDbPool(), patch, `${s.role}:${s.sub}`);
  return NextResponse.json({ success: true, settings });
}
