import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseKnowledge, retrieve } from "@/lib/madhatr-knowledge";

const raw = readFileSync(join(__dirname, "..", "content", "madhatr", "knowledge.md"), "utf8");
const kb = parseKnowledge(raw);

describe("the December 2026 refresh routes to the right topic", () => {
  it.each([
    ["who is kalshi?", /prediction-market landscape/i],
    ["who are your competitors?", /prediction-market landscape/i],
    ["what is the CLARITY Act?", /^Crypto regulation/],
    ["what did the CFTC rule on event contracts say?", /state fights/i],
    ["what happened with the binance hack?", /digest/i],
  ])("%s", (q, topic) => {
    expect(retrieve(q, [], kb)?.topic, q).toMatch(topic);
  });

  it("does not let the new topics steal the older ones", () => {
    expect(retrieve("what's the fee?", [], kb)?.topic).toBe("Fees");
    expect(retrieve("where do the headlines come from?", [], kb)?.reply).toMatch(/RSS/);
  });

  it("keeps every topic small enough for a small model's prompt", () => {
    for (const chunk of raw.split(/^## /m).slice(1)) {
      expect(chunk.length, chunk.split("\n")[0]).toBeLessThanOrEqual(12_000);
    }
  });
});

describe("claims the audit corrected must not come back", () => {
  const spoken = kb.sections.flatMap((s) => [...s.say, ...s.facts]).join("\n");

  it("never calls the perps or the Paseome tradeable today", () => {
    expect(spoken).not.toMatch(/tradeable today|perps you can trade today/i);
  });

  it("never quotes a 60% Shield, or the superseded 35/25/10/30 split as current", () => {
    // Say lines are quoted word for word; a Facts line may name the figure only to forbid it.
    const quoted = kb.sections.flatMap((s) => s.say).join("\n");
    expect(quoted).not.toMatch(/60%\s+(mad\s+)?shield/i);
    expect(quoted).not.toMatch(/35\/25\/10\/30|35%.{0,40}operations/i);
    expect(spoken).toMatch(/Never mention a 60% Shield rung/);
  });

  it("never states the stale contract count, the old chain figure or the old database", () => {
    expect(spoken).not.toMatch(/1,943 lines|10 Solidity contracts|\$8\.86 billion|Neon Postgres/);
  });

  it("describes the VIP seat as bought, never as offered or invitation-only", () => {
    expect(spoken).not.toMatch(/a chair you're offered|invitation-only seat/i);
    expect(spoken).toMatch(/Golden Ticket/);
  });

  it("says the Furnace is a ceiling, and that the sale amount is not final", () => {
    expect(spoken).toMatch(/up to 4\.9% of supply per 30 days/);
    expect(spoken).toMatch(/never state 270M/);
  });
});
