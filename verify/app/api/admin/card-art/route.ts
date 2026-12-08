import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { del, get, list, put } from "@vercel/blob";
import { isDenied, requireAdmin } from "@/lib/admin-guard";
import { audit } from "@/lib/admin-store";
import { getDbPool } from "@/lib/db";
import { hasDatabaseUrl } from "@/lib/database-url";
import { enforceRateLimit } from "@/lib/rate-limit";
import { privateBlobToken } from "@/lib/private-blob";
import { FACTION_ART, buildCardPrompt, isFaction, isRarity, subjectProblem } from "@/lib/card-art-prompt";
import {
  DRAFT_FILE, DRAFT_PREFIX, cardArtDailyCap, cardArtModel, dayPrefix, draftStem, gatewayToken, generateCardImage,
} from "@/lib/card-art-generate";

export const maxDuration = 180;

const noStore = { "cache-control": "no-store" };
const fail = (status: number, error: string) => NextResponse.json({ success: false, error }, { status, headers: noStore });
const NO_STORAGE = "Private storage is not connected.";

const record = async (actor: string, action: string, file: string) => {
  if (hasDatabaseUrl()) await audit(getDbPool(), actor, action, file.slice(DRAFT_PREFIX.length)).catch(() => {});
};

/** GET /api/admin/card-art: the latest drafts, or with ?file=<pathname> one draft image. */
export async function GET(req: Request) {
  const s = await requireAdmin(req, "gambits:manage");
  if (isDenied(s)) return s;
  const token = privateBlobToken();
  if (!token) return fail(503, NO_STORAGE);
  const file = new URL(req.url).searchParams.get("file");
  try {
    if (file) {
      if (!DRAFT_FILE.test(file)) return fail(400, "Unknown draft.");
      const got = await get(file, { access: "private", token });
      if (!got?.stream) return fail(404, "Draft not found.");
      return new Response(got.stream, {
        headers: {
          "content-type": file.endsWith(".png") ? "image/png" : "image/jpeg",
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      });
    }
    const { blobs } = await list({ prefix: DRAFT_PREFIX, token, limit: 1000 });
    const drafts = blobs
      .filter((b) => DRAFT_FILE.test(b.pathname))
      .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
      .slice(0, 24)
      .map((b) => b.pathname);
    return NextResponse.json({ success: true, drafts }, { headers: noStore });
  } catch {
    return fail(503, "Could not read drafts.");
  }
}

/** POST /api/admin/card-art { faction, rarity, subject }: generate one draft. It costs money, so it is capped per day. */
export async function POST(req: Request) {
  const s = await requireAdmin(req, "gambits:manage");
  if (isDenied(s)) return s;
  const limited = enforceRateLimit(req, "admin-card-art", 6, 60_000);
  if (limited) return limited;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const { faction, rarity, subject } = body ?? {};
  if (!isFaction(faction) || !isRarity(rarity)) return fail(400, "Pick a faction and a rarity.");
  const problem = subjectProblem(subject);
  if (problem || typeof subject !== "string") return fail(400, problem ?? "Describe the character.");
  const blobToken = privateBlobToken();
  if (!blobToken) return fail(503, NO_STORAGE);
  const aiToken = gatewayToken(req.headers);
  if (!aiToken) return fail(503, "AI Gateway is not available: no Vercel token or AI_GATEWAY_API_KEY.");

  try {
    const now = new Date();
    const today = await list({ prefix: dayPrefix(now), token: blobToken, limit: 1000 });
    if (today.blobs.filter((b) => b.pathname.endsWith(".json")).length >= cardArtDailyCap()) {
      return fail(429, "Today's card-art limit is used up.");
    }
    const model = cardArtModel();
    const prompt = buildCardPrompt(subject, faction, rarity);
    const image = await generateCardImage(prompt, aiToken, model);
    const stem = draftStem(faction, rarity, now, randomBytes(3).toString("hex"));
    const file = `${stem}.${image.ext}`;
    const opts = { access: "private" as const, token: blobToken, addRandomSuffix: false };
    // The record goes first: an image can never exist without one, and the daily limit counts records.
    await put(
      `${stem}.json`,
      JSON.stringify({
        faction, faction_display: FACTION_ART[faction].display, rarity, prompt, model,
        generated_at: now.toISOString(), depicts_real_person: false,
      }, null, 2),
      { ...opts, contentType: "application/json" },
    );
    await put(file, image.bytes, { ...opts, contentType: image.contentType });
    await record(s.sub, "card-art-generate", file);
    return NextResponse.json({ success: true, file }, { headers: noStore });
  } catch (e) {
    console.error("[card-art]", e instanceof Error ? e.message : "generation failed");
    return fail(502, "The image could not be generated. Check the AI Gateway balance and the function logs.");
  }
}

/** DELETE /api/admin/card-art?file=: reject a draft. The image goes; its record stays, so the daily limit holds. */
export async function DELETE(req: Request) {
  const s = await requireAdmin(req, "gambits:manage");
  if (isDenied(s)) return s;
  const limited = enforceRateLimit(req, "admin-card-art-delete", 30, 60_000);
  if (limited) return limited;
  const token = privateBlobToken();
  if (!token) return fail(503, NO_STORAGE);
  const file = new URL(req.url).searchParams.get("file") ?? "";
  if (!DRAFT_FILE.test(file)) return fail(400, "Unknown draft.");
  try {
    await del(file, { token });
  } catch {
    return fail(503, "Could not delete the draft.");
  }
  await record(s.sub, "card-art-delete", file);
  return NextResponse.json({ success: true }, { headers: noStore });
}
