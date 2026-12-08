import { describe, it, expect } from "vitest";
import { FACTION_ART, RARITY_FRAME, buildCardPrompt, isFaction, isRarity, subjectProblem } from "./card-art-prompt";
import { DRAFT_FILE, cardArtDailyCap, draftStem, gatewayToken, generateCardImage } from "./card-art-generate";
import { FACTION_CANONICAL_IDS, RARITY_ORDER } from "./gambit-game-math";

describe("card art canon", () => {
  it("uses the app's factions, by id and display name", () => {
    expect(Object.fromEntries(Object.entries(FACTION_ART).map(([id, f]) => [id, f.display]))).toEqual(FACTION_CANONICAL_IDS);
  });
  it("has one frame per rarity, in order", () => {
    expect(Object.keys(RARITY_FRAME)).toEqual(RARITY_ORDER);
  });
});

describe("archetypes only", () => {
  it("accepts every example and an ordinary role", () => {
    for (const f of Object.values(FACTION_ART)) for (const e of f.examples) expect(subjectProblem(e), e).toBeNull();
    expect(subjectProblem("A founder in a hoodie")).toBeNull();
  });
  it("refuses names and likenesses", () => {
    for (const s of [
      "a portrait of Elon Musk",
      "Taylor Swift on stage",
      "a banker on Wall Street",
      "a tech founder who looks like a famous one",
      "a singer that resembles a pop star",
      "a man in the likeness of a president",
      "based on the real senator",
      "a real celebrity at a gala",
    ]) expect(subjectProblem(s), s).not.toBeNull();
  });
  it("refuses empty, short and oversized input", () => {
    for (const s of [undefined, 7, "", "a man", "a ".repeat(200)]) expect(subjectProblem(s)).not.toBeNull();
  });
});

describe("prompt and request", () => {
  it("carries the subject, faction style and rarity frame", () => {
    const p = buildCardPrompt("  a founder in a hoodie ", "disruptors", "Legendary");
    expect(p).toContain("a founder in a hoodie");
    expect(p).toContain(FACTION_ART.disruptors.style);
    expect(p).toContain(RARITY_FRAME.Legendary);
  });
  it("only knows real factions and rarities", () => {
    expect(isFaction("degens")).toBe(true);
    expect(isFaction("toString")).toBe(false);
    expect(isRarity("Golden Hand")).toBe(true);
    expect(isRarity("Ultra")).toBe(false);
  });

  const fake = (status: number, body: unknown, seen?: { init?: RequestInit }) =>
    (async (_url: unknown, init?: RequestInit) => {
      if (seen) seen.init = init;
      return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;

  it("asks for a portrait image and returns it", async () => {
    const seen: { init?: RequestInit } = {};
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString("base64");
    const img = await generateCardImage("p", "tok", "m", fake(200, { data: [{ b64_json: jpeg }] }, seen));
    expect(img.ext).toBe("jpg");
    expect((seen.init?.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(String(seen.init?.body))).toMatchObject({ model: "m", prompt: "p", size: "832x1216" });
  });
  it("fails loudly on an error or a non-image", async () => {
    await expect(generateCardImage("p", "t", "m", fake(402, { error: "no credit" }))).rejects.toThrow("402");
    await expect(generateCardImage("p", "t", "m", fake(200, { data: [] }))).rejects.toThrow("no image");
  });
});

describe("limits and storage names", () => {
  it("prefers an explicit key, then the deployment's token", () => {
    const h = new Headers({ "x-vercel-oidc-token": "oidc" });
    expect(gatewayToken(h, { AI_GATEWAY_API_KEY: "key" })).toBe("key");
    expect(gatewayToken(h, {})).toBe("oidc");
    expect(gatewayToken(new Headers(), {})).toBeNull();
  });
  it("caps at ten a day unless told otherwise", () => {
    expect(cardArtDailyCap({})).toBe(10);
    expect(cardArtDailyCap({ CARD_ART_DAILY_CAP: "" })).toBe(10);
    expect(cardArtDailyCap({ CARD_ART_DAILY_CAP: "0" })).toBe(0);
    expect(cardArtDailyCap({ CARD_ART_DAILY_CAP: "3" })).toBe(3);
  });
  it("accepts its own draft paths and nothing else", () => {
    const stem = draftStem("mad-council", "Golden Hand", new Date("2026-12-07T10:11:12Z"), "a1b2c3");
    expect(stem).toBe("card-art/drafts/2026-12-07/mad-council_GoldenHand_101112_a1b2c3");
    expect(DRAFT_FILE.test(`${stem}.jpg`)).toBe(true);
    for (const bad of [`${stem}.json`, "card-art/drafts/2026-12-07/../x.jpg", "https://example.com/card-art/drafts/2026-12-07/x.jpg", "uploads/x.jpg"]) {
      expect(DRAFT_FILE.test(bad), bad).toBe(false);
    }
  });
});
