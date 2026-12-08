/**
 * One card image from Vercel AI Gateway (OpenAI-compatible images endpoint). In a deployment the function's own OIDC
 * token authenticates and pays, so no key is stored. The NVIDIA key is deliberately not used here: NVIDIA's API trial
 * terms bar using generated content in production.
 */
export const CARD_WIDTH = 832;
export const CARD_HEIGHT = 1216;
export const DEFAULT_MODEL = "bfl/flux-2-klein-4b";
const ENDPOINT = "https://ai-gateway.vercel.sh/v1/images/generations";

type Env = Record<string, string | undefined>;

export const cardArtModel = (env: Env = process.env): string => env.CARD_ART_MODEL?.trim() || DEFAULT_MODEL;

export const gatewayToken = (headers: Headers, env: Env = process.env): string | null =>
  env.AI_GATEWAY_API_KEY?.trim() || headers.get("x-vercel-oidc-token") || env.VERCEL_OIDC_TOKEN?.trim() || null;

/** Images per UTC day. The default of 10 is about $0.14 a day on the default model. */
export const cardArtDailyCap = (env: Env = process.env): number => {
  const raw = env.CARD_ART_DAILY_CAP?.trim();
  const n = Math.floor(Number(raw));
  return raw && Number.isFinite(n) && n >= 0 ? n : 10;
};

export const DRAFT_PREFIX = "card-art/drafts/";
/** A draft image's pathname in the private store. Anchored, so a URL or another folder never passes. */
export const DRAFT_FILE = /^card-art\/drafts\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_-]+\.(jpg|png)$/;

export const dayPrefix = (now: Date): string => `${DRAFT_PREFIX}${now.toISOString().slice(0, 10)}/`;

export const draftStem = (faction: string, rarity: string, now: Date, rand: string): string =>
  `${dayPrefix(now)}${faction}_${rarity.replace(/ /g, "")}_${now.toISOString().slice(11, 19).replace(/:/g, "")}_${rand}`;

export interface CardImage {
  bytes: Buffer;
  contentType: "image/jpeg" | "image/png";
  ext: "jpg" | "png";
}

function imageType(b: Buffer): Pick<CardImage, "contentType" | "ext"> | null {
  if (b[0] === 0xff && b[1] === 0xd8) return { contentType: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { contentType: "image/png", ext: "png" };
  return null;
}

export async function generateCardImage(prompt: string, token: string, model: string, fetchImpl: typeof fetch = fetch): Promise<CardImage> {
  const res = await fetchImpl(ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      prompt,
      n: 1,
      size: `${CARD_WIDTH}x${CARD_HEIGHT}`,
      response_format: "b64_json",
      providerOptions: { blackForestLabs: { width: CARD_WIDTH, height: CARD_HEIGHT, outputFormat: "jpeg" } },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`AI Gateway answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { data?: { b64_json?: string }[] };
  const bytes = Buffer.from(json.data?.[0]?.b64_json ?? "", "base64");
  const type = imageType(bytes);
  if (!type) throw new Error("AI Gateway returned no image");
  return { bytes, ...type };
}
