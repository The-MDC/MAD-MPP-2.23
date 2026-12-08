import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Routes that took authority from the request body (MASTER S18 item 5): each is called with the claim forged.
 * The Shield whale tier, a nomination's trust weight, the succession record and an event's wallet are all facts
 * the server has to establish itself.
 */
const state = vi.hoisted(() => ({
  session: null as null | { address: string },
  events: [] as { walletAddress: string | null }[],
  queries: [] as unknown[],
}));

vi.mock("@/lib/session", async (original) => ({
  ...(await original<typeof import("@/lib/session")>()),
  getSessionFromRequest: () => state.session,
}));
vi.mock("@/lib/slot-auction", async (original) => ({
  ...(await original<typeof import("@/lib/slot-auction")>()),
  phaseAt: () => "nomination",
}));
vi.mock("@/lib/db", () => ({ getDbPool: () => ({}) }));
vi.mock("@/lib/data-platform/events", () => ({
  emitEvent: async (_pool: unknown, event: { walletAddress: string | null }) => state.events.push(event),
  queryEvents: async (_pool: unknown, opts: unknown) => {
    state.queries.push(opts);
    return [];
  },
}));
vi.mock("@/lib/data-platform/cdp", () => ({ upsertProfileFromEvent: async () => {}, getProfile: async () => null }));

const WALLET = `0x${"a".repeat(40)}`;
const post = (body: unknown) =>
  new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("authority is not read from the request body", () => {
  beforeEach(() => {
    state.session = { address: WALLET };
    state.events.length = 0;
    delete process.env.DATABASE_URL;
    process.env.CRON_SECRET = "test-cron-secret";
  });

  it("shield/opt-in does not grant the whale tier on the caller's own say-so", async () => {
    const { POST } = await import("@/app/api/v1/shield/opt-in/route");
    const eligibility = { lifetimeVolume: 1e12, accountAgeDays: 1e6, trustScore: 100, goldenHandCardsStaked: 1000 };
    const res = await POST(post({ stake: 1000, tier: "whale", requestWhaleTier: true, eligibility }));
    expect(res.status).toBe(403);
    expect((await POST(post({ stake: 1000, tier: "standard" }))).status).toBe(200);
  });

  it("zeitgeist/auction weighs a nomination as one wallet, whatever engagement it claims", async () => {
    const { POST } = await import("@/app/api/v1/zeitgeist/auction/route");
    const res = await POST(post({ action: "nominate", trendKey: "k", trendName: "n", engagements: [{ impact: 1000, trustScore: 100 }] }));
    const body = (await res.json()) as { pooled: { weight: number }[] };
    expect(body.pooled[0].weight).toBeCloseTo(1, 9);
  });

  it("zeitgeist/succession lets a signed-in user compute but not persist", async () => {
    const { POST } = await import("@/app/api/v1/zeitgeist/succession/route");
    expect((await POST(post({}))).status).toBe(200);
    expect((await POST(post({ persist: true }))).status).toBe(401);
  });

  it("data/events returns only the signed-in wallet's events", async () => {
    process.env.DATABASE_URL = "postgres://unused";
    const { GET } = await import("@/app/api/v1/data/events/route");
    await GET(new Request("http://localhost/x?since=0"));
    expect(state.queries[state.queries.length - 1]).toMatchObject({ wallet: WALLET });
  });

  it("data/cdp refuses another wallet's profile", async () => {
    process.env.DATABASE_URL = "postgres://unused";
    const { GET } = await import("@/app/api/v1/data/cdp/[wallet]/route");
    const read = (wallet: string) => GET(new Request("http://localhost/x"), { params: Promise.resolve({ wallet }) });
    expect((await read(`0x${"b".repeat(40)}`)).status).toBe(401);
    expect((await read(WALLET)).status).toBe(200);
  });

  it("data/events does not attribute an anonymous event to a wallet the caller names", async () => {
    process.env.DATABASE_URL = "postgres://unused";
    state.session = null;
    const { POST } = await import("@/app/api/v1/data/events/route");
    await POST(post({ eventType: "page_view", walletAddress: `0x${"b".repeat(40)}` }));
    expect(state.events).toHaveLength(1);
    expect(state.events[0].walletAddress).toBeNull();
  });
});
