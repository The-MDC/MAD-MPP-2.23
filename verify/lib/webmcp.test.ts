import { describe, expect, it } from "vitest";
import { registerWebMcpTools, webMcpTools, type Fetcher, type WebMcpTool } from "./webmcp";
import { quote } from "./lmsr-book";

/** THIS FILE MUST STAY UNDER `lib/` — vitest's `include` is `lib/**\/*.test.ts`. */
function fake(body: unknown, ok = true) {
  const calls: { url: string; init: Record<string, unknown> }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    calls.push({ url, init: (init ?? {}) as Record<string, unknown> });
    return { ok, status: ok ? 200 : 401, json: async () => body };
  };
  return { calls, fetcher };
}
const tool = (fetcher: Fetcher, name: string): WebMcpTool => webMcpTools(fetcher).find((t) => t.name === name)!;
const BOOK = { outcomes: ["YES", "NO"], q: [100, 50], b: 1200, cumVolume: 5000 };

describe("WebMCP tools", () => {
  it("are read only: every tool says so, and none sends anything but a GET", async () => {
    const { calls, fetcher } = fake({ source: "live", markets: [], book: BOOK });
    for (const t of webMcpTools(fetcher)) {
      expect(t.annotations.readOnlyHint).toBe(true);
      await t.execute({ marketId: "mkt_1", side: "YES", amount: 10 });
    }
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call.init.method).toBeUndefined();
      expect(call.init.body).toBeUndefined();
    }
  });

  it("lists open markets with the chance of YES, marked as untrusted text", async () => {
    const { calls, fetcher } = fake({ source: "live", markets: [{ id: "mkt_1", title: "T", category: "c", yesOdds: 4, noOdds: 4 / 3, volume: 9 }] });
    const out = JSON.parse(await tool(fetcher, "list_open_markets").execute({ limit: 500 }));
    expect(calls[0]!.url).toBe("/api/v1/markets?status=open&limit=50");
    expect(out.markets[0]).toEqual({ id: "mkt_1", title: "T", category: "c", chanceOfYes: 0.25, volumeMadx: 9 });
    expect(tool(fetcher, "list_open_markets").annotations.untrustedContentHint).toBe(true);
  });

  it("previews a bet with the same calculation as the trade", async () => {
    const { fetcher } = fake({ source: "live", book: BOOK });
    const out = JSON.parse(await tool(fetcher, "preview_bet").execute({ marketId: "mkt_1", side: "YES", amount: 250 }));
    expect(out.paysIfRightMadx).toBeCloseTo(quote(BOOK, 0, 250)!.shares, 9);
    expect(out.losesEvenIfRight).toBe(false);
  });

  it("says there is nothing to show instead of inventing a market", async () => {
    const demo = fake({ source: "demo", markets: [], book: BOOK });
    expect(await tool(demo.fetcher, "list_open_markets").execute({})).toMatch(/No live market data/);
    expect(await tool(demo.fetcher, "preview_bet").execute({ marketId: "mkt_1", side: "NO", amount: 5 })).toMatch(/no live book/);
    const refused = fake({}, false);
    expect(await tool(refused.fetcher, "list_open_markets").execute({})).toMatch(/No live market data/);
  });

  it("rejects bad input without calling the server", async () => {
    const { calls, fetcher } = fake({});
    const preview = tool(fetcher, "preview_bet");
    for (const input of [
      { marketId: "../admin", side: "YES", amount: 1 },
      { marketId: "mkt_1", side: "MAYBE", amount: 1 },
      { marketId: "mkt_1", side: "YES", amount: -1 },
      { marketId: "mkt_1", side: "YES", amount: "5" },
    ]) {
      await preview.execute(input);
    }
    expect(calls).toHaveLength(0);
  });

  it("registers nothing without the API, and removes its tools on cleanup", () => {
    const { fetcher } = fake({});
    registerWebMcpTools(undefined, fetcher)();
    const signals: AbortSignal[] = [];
    const stop = registerWebMcpTools({ registerTool: (_t, o) => signals.push(o!.signal!) }, fetcher);
    expect(signals).toHaveLength(2);
    stop();
    expect(signals[0]!.aborted).toBe(true);
    registerWebMcpTools({ registerTool: () => { throw new Error("not allowed"); } }, fetcher)();
  });
});
