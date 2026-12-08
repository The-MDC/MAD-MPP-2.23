/**
 * WebMCP tools: what a browser agent may ask this page to do (https://developer.chrome.com/docs/ai/webmcp).
 *
 * READ ONLY, on purpose. No tool places a trade, moves a balance or creates anything: an agent that can be steered by
 * text it reads (market titles are written by users) must not hold a money action. Each tool calls a GET route the page
 * already uses, with the visitor's own session, so it can see nothing they could not.
 *
 * Nothing happens in a browser without `modelContext`.
 */
import { quote, type BookState } from "@/lib/lmsr-book";

export interface WebMcpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: true; untrustedContentHint: boolean };
  execute(input: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<string>;
}

export type Fetcher = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface ModelContextLike {
  registerTool(tool: WebMcpTool, options?: { signal?: AbortSignal }): unknown;
}

const MARKET_ID = /^[A-Za-z0-9_.:-]{1,128}$/;

async function read(fetcher: Fetcher, url: string, signal?: AbortSignal): Promise<Record<string, unknown> | null> {
  const res = await fetcher(url, { signal });
  if (!res.ok) return null;
  return (await res.json()) as Record<string, unknown>;
}

/** The chance of YES implied by the two decimal odds, with the margin removed. Null if the odds are unusable. */
function yesChance(yes: number, no: number): number | null {
  if (!(yes > 0) || !(no > 0)) return null;
  return Math.round((1000 / yes / (1 / yes + 1 / no))) / 1000;
}

export function webMcpTools(fetcher: Fetcher): WebMcpTool[] {
  return [
    {
      name: "list_open_markets",
      description: "List the prediction markets that are open now, with the current chance of YES and the volume traded.",
      inputSchema: {
        type: "object",
        properties: { limit: { type: "integer", minimum: 1, maximum: 50, description: "How many to return (default 20)." } },
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      async execute(input, options) {
        const limit = Math.max(1, Math.min(50, Math.floor(Number(input?.limit) || 20)));
        const data = await read(fetcher, `/api/v1/markets?status=open&limit=${limit}`, options?.signal);
        if (!data || data.source !== "live") return "No live market data is available right now.";
        const markets = (data.markets as Record<string, unknown>[]).map((m) => ({
          id: m.id,
          title: m.title,
          category: m.category,
          chanceOfYes: yesChance(Number(m.yesOdds), Number(m.noOdds)),
          volumeMadx: m.volume,
        }));
        return JSON.stringify({ markets });
      },
    },
    {
      name: "preview_bet",
      description:
        "Work out what a bet on one market would buy and pay back, using the same calculation as the trade itself. It does not place the bet.",
      inputSchema: {
        type: "object",
        properties: {
          marketId: { type: "string", description: "The id from list_open_markets." },
          side: { type: "string", enum: ["YES", "NO"] },
          amount: { type: "number", exclusiveMinimum: 0, description: "How much MADx to preview." },
        },
        required: ["marketId", "side", "amount"],
      },
      annotations: { readOnlyHint: true, untrustedContentHint: false },
      async execute(input, options) {
        const { marketId, side, amount } = input ?? {};
        if (typeof marketId !== "string" || !MARKET_ID.test(marketId)) return "That is not a market id.";
        if (side !== "YES" && side !== "NO") return "side must be YES or NO.";
        if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return "amount must be a number above 0.";
        const data = await read(fetcher, `/api/v1/markets/${encodeURIComponent(marketId)}/book`, options?.signal);
        if (!data || data.source !== "live") return "This market has no live book, so there is nothing to preview.";
        const book = data.book as BookState;
        const fill = quote(book, book.outcomes.indexOf(side), amount);
        if (!fill) return "That bet cannot be priced.";
        return JSON.stringify({
          side,
          spendMadx: fill.spend,
          feeMadx: fill.fee,
          paysIfRightMadx: fill.shares,
          paysIfWrongMadx: 0,
          losesEvenIfRight: fill.shares < fill.spend,
          chanceBefore: fill.priceBefore,
          chanceAfter: fill.priceAfter,
          note: "Preview only. Nothing was bought, and the price can move before a trade.",
        });
      },
    },
  ];
}

/** Register the tools if this browser offers WebMCP. Returns the function that removes them. */
export function registerWebMcpTools(context: ModelContextLike | undefined, fetcher: Fetcher): () => void {
  if (!context || typeof context.registerTool !== "function") return () => {};
  const controller = new AbortController();
  for (const tool of webMcpTools(fetcher)) {
    // An experimental API: a refusal must never break the page.
    try {
      Promise.resolve(context.registerTool(tool, { signal: controller.signal })).catch(() => {});
    } catch {}
  }
  return () => controller.abort();
}
