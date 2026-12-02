import { beforeEach, describe, expect, it, vi } from "vitest";

const WALLET = "0x1234567890123456789012345678901234567890";
const RUN = "0f8fad5b-d9cb-469f-a165-70867728950e";

async function sessionCookie(): Promise<string> {
  const { createSession, SESSION_COOKIE } = await import("@/lib/session");
  return `${SESSION_COOKIE}=${encodeURIComponent(createSession(WALLET, 42170)!)}`;
}

const post = (url: string, body: unknown, cookie?: string) =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

describe("pinball routes", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.SESSION_SECRET = "test-session-secret";
    delete process.env.DATABASE_URL;
  });

  it("refuses to start a run without a session (the wallet never comes from the body)", async () => {
    const { POST } = await import("@/app/api/v1/pinball/runs/route");
    const res = await POST(post("http://localhost/api/v1/pinball/runs", { tableId: "lounge", wallet: WALLET }));
    expect(res.status).toBe(401);
  });

  it("refuses to finish a run without a session", async () => {
    const { POST } = await import("@/app/api/v1/pinball/runs/[id]/finish/route");
    const res = await POST(post(`http://localhost/api/v1/pinball/runs/${RUN}/finish`, { log: [], ticks: 10, claimedScore: 9_999_999 }), {
      params: Promise.resolve({ id: RUN }),
    });
    expect(res.status).toBe(401);
  });

  it("with a session: an unknown table is a 400, and without a database the game falls back to practice (503)", async () => {
    const cookie = await sessionCookie();
    const { POST } = await import("@/app/api/v1/pinball/runs/route");
    const bad = await POST(post("http://localhost/api/v1/pinball/runs", { tableId: "casino" }, cookie));
    expect(bad.status).toBe(400);
    const ok = await POST(post("http://localhost/api/v1/pinball/runs", { tableId: "lounge" }, cookie));
    expect(ok.status).toBe(503);
    await expect(ok.json()).resolves.toMatchObject({ practice: true });
  });

  it("with a session: a malformed run id is a 404 and a malformed log is refused before any replay", async () => {
    const cookie = await sessionCookie();
    const { POST } = await import("@/app/api/v1/pinball/runs/[id]/finish/route");
    const notUuid = await POST(post("http://localhost/api/v1/pinball/runs/x/finish", { log: [], ticks: 10 }, cookie), {
      params: Promise.resolve({ id: "x" }),
    });
    expect(notUuid.status).toBe(404);
    const badLog = await POST(post(`http://localhost/api/v1/pinball/runs/${RUN}/finish`, { log: [[5, 1], [2, 0]], ticks: 10 }, cookie), {
      params: Promise.resolve({ id: RUN }),
    });
    expect(badLog.status).toBe(400);
    await expect(badLog.json()).resolves.toMatchObject({ error: "bad input log: not-increasing" });
  });
});
