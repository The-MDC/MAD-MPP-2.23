import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/v1/madx/buy/route";

describe("POST /api/v1/madx/buy", () => {
  afterEach(() => {
    delete process.env.MADX_PLACEHOLDER_BUY;
  });

  it("is off unless MADX_PLACEHOLDER_BUY=1, so free mints cannot drain the shared cap", async () => {
    const res = await POST(new Request("http://x/api/v1/madx/buy", { method: "POST", body: JSON.stringify({ amount: 100000 }) }));
    expect(res.status).toBe(404);
    expect((await res.json()).success).toBe(false);
  });
});
