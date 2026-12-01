import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signWebhook } from "@/lib/gambits/webhook-signature";

const WALLET = "0x1234567890123456789012345678901234567890";
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

async function cookie(): Promise<string> {
  const { createSession, SESSION_COOKIE } = await import("@/lib/session");
  return `${SESSION_COOKIE}=${encodeURIComponent(createSession(WALLET, 42170)!)}`;
}
const req = (url: string, method: string, body?: unknown, c?: string, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(c ? { cookie: c } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const params = (id = ID) => ({ params: Promise.resolve({ id }) });

describe("GamBits, bug bounty and P2P routes", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.SESSION_SECRET = "test-session-secret";
    delete process.env.DATABASE_URL;
    delete process.env.GAMBITS_PAYMENT_WEBHOOK_SECRET;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("every user route refuses a caller with no session, and never takes the wallet from the body", async () => {
    const wallet = await import("@/app/api/v1/gambits/wallet/route");
    const presence = await import("@/app/api/v1/gambits/presence/route");
    const referral = await import("@/app/api/v1/gambits/referral/route");
    const swap = await import("@/app/api/v1/gambits/swap/route");
    const purchases = await import("@/app/api/v1/gambits/purchases/route");
    const bountyProfile = await import("@/app/api/v1/bounty/profile/route");
    const bountyReports = await import("@/app/api/v1/bounty/reports/route");
    const offers = await import("@/app/api/v1/p2p/offers/route");
    const offer = await import("@/app/api/v1/p2p/offers/[id]/route");
    const victim = { wallet: WALLET, walletAddress: WALLET, owner: WALLET };
    expect((await wallet.GET(req("/api/v1/gambits/wallet", "GET"))).status).toBe(401);
    expect((await presence.POST(req("/api/v1/gambits/presence", "POST", victim))).status).toBe(401);
    expect((await referral.POST(req("/api/v1/gambits/referral", "POST", { referrer: WALLET }))).status).toBe(401);
    expect((await swap.POST(req("/api/v1/gambits/swap", "POST", { ...victim, gamBits: 100_000 }))).status).toBe(401);
    expect((await purchases.GET(req("/api/v1/gambits/purchases", "GET"))).status).toBe(401);
    expect((await purchases.POST(req("/api/v1/gambits/purchases", "POST", { ...victim, usd: 10 }))).status).toBe(401);
    expect((await bountyProfile.POST(req("/api/v1/bounty/profile", "POST", { optedIn: true }))).status).toBe(401);
    expect((await bountyReports.GET(req("/api/v1/bounty/reports", "GET"))).status).toBe(401);
    expect((await bountyReports.POST(req("/api/v1/bounty/reports", "POST", {}))).status).toBe(401);
    expect((await offers.POST(req("/api/v1/p2p/offers", "POST", { ...victim, stake: 5 }))).status).toBe(401);
    expect((await offer.POST(req(`/api/v1/p2p/offers/${ID}`, "POST", { action: "accept" }), params())).status).toBe(401);
  });

  it("the admin routes refuse everyone without an admin session", async () => {
    const admin = await import("@/app/api/admin/gambits/route");
    const bounty = await import("@/app/api/admin/bounty/route");
    const bountyOne = await import("@/app/api/admin/bounty/[id]/route");
    const p2p = await import("@/app/api/admin/p2p/route");
    const p2pOne = await import("@/app/api/admin/p2p/[id]/route");
    const purchase = await import("@/app/api/admin/gambits/purchases/[id]/route");
    for (const res of [
      await admin.GET(req("/api/admin/gambits", "GET")),
      await admin.POST(req("/api/admin/gambits", "POST", { earningEnabled: true })),
      await bounty.GET(req("/api/admin/bounty", "GET")),
      await bountyOne.POST(req(`/api/admin/bounty/${ID}`, "POST", { to: "rewarded", rewardGamBits: 1 }), params()),
      await p2p.POST(req("/api/admin/p2p", "POST", { action: "expire" })),
      await p2pOne.POST(req(`/api/admin/p2p/${ID}`, "POST", { action: "void" }), params()),
      await purchase.POST(req(`/api/admin/gambits/purchases/${ID}`, "POST", { action: "confirm", providerRef: "x" }), params()),
    ]) {
      expect([401, 403, 503]).toContain(res.status);
    }
  });

  it("a swap or purchase from a session older than 15 minutes must sign in again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    const c = await cookie();
    vi.setSystemTime(new Date("2026-12-01T10:20:00Z"));
    const swap = await import("@/app/api/v1/gambits/swap/route");
    const purchases = await import("@/app/api/v1/gambits/purchases/route");
    const a = await swap.POST(req("/api/v1/gambits/swap", "POST", { gamBits: 100_000 }, c));
    expect(a.status).toBe(401);
    await expect(a.json()).resolves.toMatchObject({ error: "reauth-required" });
    const b = await purchases.POST(req("/api/v1/gambits/purchases", "POST", { usd: 10 }, c));
    expect(b.status).toBe(401);
    await expect(b.json()).resolves.toMatchObject({ error: "reauth-required" });
  });

  it("with a fresh session and no database, they report that GamBits are offline rather than guessing", async () => {
    const c = await cookie();
    const swap = await import("@/app/api/v1/gambits/swap/route");
    const purchases = await import("@/app/api/v1/gambits/purchases/route");
    const presence = await import("@/app/api/v1/gambits/presence/route");
    expect((await swap.POST(req("/api/v1/gambits/swap", "POST", { gamBits: 100_000 }, c))).status).toBe(503);
    expect((await purchases.POST(req("/api/v1/gambits/purchases", "POST", { usd: 10 }, c))).status).toBe(503);
    expect((await presence.POST(req("/api/v1/gambits/presence", "POST", {}, c))).status).toBe(503);
  });

  it("validates a referral and a P2P challenge before touching the database", async () => {
    const c = await cookie();
    const referral = await import("@/app/api/v1/gambits/referral/route");
    expect((await referral.POST(req("/api/v1/gambits/referral", "POST", { referrer: "bob" }, c))).status).toBe(400);
    const offer = await import("@/app/api/v1/p2p/offers/[id]/route");
    expect((await offer.POST(req("/api/v1/p2p/offers/x", "POST", { action: "accept" }, c), params("x"))).status).toBe(404);
    expect((await offer.POST(req(`/api/v1/p2p/offers/${ID}`, "POST", { action: "steal" }, c), params())).status).toBe(400);
    const bounty = await import("@/app/api/v1/bounty/profile/route");
    expect((await bounty.POST(req("/api/v1/bounty/profile", "POST", { optedIn: "yes" }, c))).status).toBe(400);
  });

  it("the purchase webhook is closed until it has a secret, and refuses a bad or stale signature", async () => {
    const webhook = await import("@/app/api/v1/gambits/purchases/webhook/route");
    const body = JSON.stringify({ purchaseId: ID, status: "paid", provider: "test", providerRef: "pay_1" });
    expect((await webhook.POST(req("/api/v1/gambits/purchases/webhook", "POST", body))).status).toBe(503);

    const secret = "w".repeat(40);
    process.env.GAMBITS_PAYMENT_WEBHOOK_SECRET = secret;
    const bad = await webhook.POST(req("/api/v1/gambits/purchases/webhook", "POST", body, undefined, { "x-gambits-signature": "t=1,v1=" + "0".repeat(64) }));
    expect(bad.status).toBe(401);
    const stale = await webhook.POST(req("/api/v1/gambits/purchases/webhook", "POST", body, undefined, { "x-gambits-signature": signWebhook(secret, body, 1_000) }));
    expect(stale.status).toBe(401);
    const none = await webhook.POST(req("/api/v1/gambits/purchases/webhook", "POST", body));
    expect(none.status).toBe(401);
    // A correctly signed call gets as far as the database, which is absent here.
    const good = await webhook.POST(req("/api/v1/gambits/purchases/webhook", "POST", body, undefined, { "x-gambits-signature": signWebhook(secret, body) }));
    expect(good.status).toBe(503);
  });
});
