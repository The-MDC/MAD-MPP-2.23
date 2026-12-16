import { describe, expect, it } from "vitest";
import {
  DRAFT_MAX_AGE_MS, DRAFT_VERSION, closePresets, creatorDashboard, decodeDraft, encodeDraft, isBlankDraft,
  ownVolumeOn, parseSnapshot, questionHints, shareMessage, sinceLastLook, snapshotOf, titleSimilarity,
  type CreateDraft,
} from "./creator-tools";
import { CREATOR_SHARE_BASE_BPS, PLATFORM, splitFee } from "./gambit-game-math";
import type { OMMarket } from "./open-markets";

const NOW = Date.UTC(2026, 11, 13, 12, 0, 0);

function market(id: string, patch: Partial<OMMarket> = {}): OMMarket {
  return {
    id, cls: "prediction", origin: "open", title: `Market ${id}?`, category: "Culture", emoji: "🎯",
    closesAt: NOW + 40 * 86_400_000, resolution: "Official results page", creator: "You", b: 1200,
    outcomes: [{ id: `${id}-0`, label: "Yes", q: 0 }, { id: `${id}-1`, label: "No", q: 0 }],
    volume: 0, traders: 0, createdAt: NOW, history: [[0.5, 0.5]],
    ...patch,
  };
}

describe("creatorDashboard", () => {
  it("pays the rung's cut through splitFee, split between other traders and your own trades", () => {
    const m = market("a", { volume: 10_000, traders: 9 });
    const out = creatorDashboard({
      markets: [m], createdIds: ["a"], positions: [{ marketId: "a", stake: 1_000 }], closed: [],
    });
    const rung = { shareBps: CREATOR_SHARE_BASE_BPS };
    expect(out.rung.shareBps).toBe(rung.shareBps);
    expect(out.rows[0].ownVolume).toBe(1_000);
    expect(out.rows[0].earnedFromOthers).toBeCloseTo(splitFee(9_000, rung.shareBps).creatorCut, 10);
    expect(out.rows[0].earnedFromSelf).toBeCloseTo(splitFee(1_000, rung.shareBps).creatorCut, 10);
    // The two halves add back up to the cut on the whole volume.
    expect(out.rows[0].earnedFromOthers + out.rows[0].earnedFromSelf).toBeCloseTo(splitFee(10_000, rung.shareBps).creatorCut, 10);
  });

  it("only counts markets you made on the open floor", () => {
    const out = creatorDashboard({
      markets: [market("mine", { volume: 500 }), market("theirs", { volume: 900 }), market("house", { origin: "platform", volume: 700 })],
      createdIds: ["mine", "house"], positions: [], closed: [],
    });
    expect(out.rows.map((r) => r.id)).toEqual(["mine"]);
    expect(out.totals.volume).toBe(500);
  });

  it("never lets your own volume exceed the market's, and backs out the fee on cash-outs", () => {
    const fee = PLATFORM.FEE_BPS / 10_000;
    const own = ownVolumeOn("a", [{ marketId: "a", stake: 100 }], [{ marketId: "a", stake: 50, proceeds: 60 * (1 - fee) }]);
    expect(own).toBeCloseTo(210, 10);
    const out = creatorDashboard({ markets: [market("a", { volume: 120 })], createdIds: ["a"], positions: [{ marketId: "a", stake: 500 }], closed: [] });
    expect(out.rows[0].ownVolume).toBe(120);
    expect(out.rows[0].earnedFromOthers).toBe(0);
  });

  it("pays by followers (2026-12-15): 28.8% under 25,000, 40% from 25,000, whatever the traction", () => {
    const start = creatorDashboard({ markets: [], createdIds: [], positions: [], closed: [], tractionedMarkets: 40, followers: 1_000 });
    expect(start.rung.status).toBe("CR8TR"); // status still comes from traction (40 markets, followers ≥ 888)
    expect(start.rung.shareBps).toBe(2880);
    expect(start.next?.shareBps).toBe(4000);
    expect(start.next?.followersToGo).toBe(24_000);
    const top = creatorDashboard({ markets: [], createdIds: [], positions: [], closed: [], tractionedMarkets: 0, followers: 25_000 });
    expect(top.rung.shareBps).toBe(4000);
    expect(top.next).toBeNull();
  });

  it("reads the leading outcome from the book", () => {
    const m = market("a", { outcomes: [{ id: "y", label: "Yes", q: 0 }, { id: "n", label: "No", q: 1200 }] });
    const row = creatorDashboard({ markets: [m], createdIds: ["a"], positions: [], closed: [] }).rows[0];
    expect(row.leader?.label).toBe("No");
    expect(row.leader?.p).toBeCloseTo(Math.E / (1 + Math.E), 10);
  });
});

describe("sinceLastLook", () => {
  const rows = [{ id: "a", volume: 300, traders: 5 }, { id: "b", volume: 80, traders: 2 }, { id: "c", volume: 10, traders: 1 }];

  it("shows nothing on a first visit", () => {
    expect(sinceLastLook(rows, null)).toBeNull();
  });

  it("counts growth per market and a market made since in full, biggest first", () => {
    const d = sinceLastLook(rows, { at: NOW - 3_600_000, markets: { a: { volume: 100, traders: 2 }, b: { volume: 80, traders: 2 } } });
    expect(d?.newVolume).toBe(210);
    expect(d?.newTraders).toBe(4);
    expect(d?.moved.map((m) => m.id)).toEqual(["a", "c"]);
  });

  it("never reports a negative change after a demo reset", () => {
    const d = sinceLastLook([{ id: "a", volume: 0, traders: 0 }], { at: NOW, markets: { a: { volume: 900, traders: 9 } } });
    expect(d).toEqual({ since: NOW, newTraders: 0, newVolume: 0, moved: [] });
  });

  it("round-trips a snapshot and refuses a corrupt one", () => {
    const snap = snapshotOf(rows, NOW);
    expect(parseSnapshot(JSON.stringify(snap))).toEqual(snap);
    expect(parseSnapshot("{oops")).toBeNull();
    expect(parseSnapshot(JSON.stringify({ at: "yesterday", markets: {} }))).toBeNull();
    expect(parseSnapshot(null)).toBeNull();
  });
});

describe("questionHints", () => {
  const level = (hints: ReturnType<typeof questionHints>, id: string) => hints.find((h) => h.id === id)?.level;

  it("passes a clear, dated, sourced question", () => {
    const hints = questionHints({
      title: "Will the film win Best Picture at the 2027 Academy Awards?",
      resolution: "oscars.org winners page",
      closesAt: NOW + 90 * 86_400_000,
    });
    expect(hints.every((h) => h.level === "ok")).toBe(true);
    expect(hints.map((h) => h.id).sort()).toEqual(["anchor", "compound", "duplicate", "length", "source", "vague"]);
  });

  it("flags vague words, a missing time anchor, a thin source and a compound question", () => {
    const close = Date.UTC(2027, 2, 31);
    const hints = questionHints({ title: "Will the band blow up soon? And will they tour?", resolution: "news", closesAt: close });
    expect(level(hints, "vague")).toBe("warn");
    expect(level(hints, "anchor")).toBe("tip");
    expect(hints.find((h) => h.id === "anchor")?.text).toContain("before March 31, 2027");
    expect(level(hints, "source")).toBe("warn");
    expect(level(hints, "compound")).toBe("warn");
  });

  it("points at a near-duplicate already on the floor", () => {
    const hints = questionHints(
      { title: "Will the new phone sell out on launch day 2027?", resolution: "Apple newsroom page", closesAt: null },
      [{ id: "x", title: "Will the new phone sell out on launch day?" }, { id: "y", title: "Will it rain in Toronto this weekend?" }],
    );
    const dup = hints.find((h) => h.id === "duplicate");
    expect(dup?.level).toBe("warn");
    expect(dup?.marketId).toBe("x");
  });

  it("scores word overlap, not letters", () => {
    expect(titleSimilarity("Will X win?", "Will X win?")).toBe(1);
    expect(titleSimilarity("Will the dog bark?", "Will the cat sleep?")).toBe(0);
    expect(titleSimilarity("", "anything")).toBe(0);
  });
});

describe("closePresets", () => {
  it("gives four future days, and rolls 'End of year' forward in December", () => {
    const dec = closePresets(NOW);
    expect(dec.map((p) => p.label)).toEqual(["1 week", "1 month", "3 months", "End of year"]);
    expect(dec[3].day).toBe("2027-12-31");
    expect(dec.every((p) => Date.parse(`${p.day}T00:00:00Z`) > NOW)).toBe(true);
    expect(closePresets(Date.UTC(2027, 4, 2))[3].day).toBe("2027-12-31");
  });
});

describe("create-form drafts", () => {
  const draft: CreateDraft = {
    kind: "prediction", title: "Will the sequel open above the original?", category: "Culture", closes: "2027-03-01",
    resolution: "Box office tracker", prob: 55, side: "forward", root: "", branches: ["", "", ""],
  };

  it("round-trips", () => {
    expect(decodeDraft(encodeDraft(draft, NOW), NOW + 1000)).toEqual({ draft, savedAt: NOW });
  });

  it("drops a draft that is stale, from another version, corrupt or blank", () => {
    expect(decodeDraft(encodeDraft(draft, NOW), NOW + DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(decodeDraft(JSON.stringify({ v: DRAFT_VERSION + 1, at: NOW, d: draft }), NOW)).toBeNull();
    expect(decodeDraft("not json", NOW)).toBeNull();
    expect(decodeDraft(JSON.stringify({ v: DRAFT_VERSION, at: NOW, d: { ...draft, kind: "casino" } }), NOW)).toBeNull();
    expect(decodeDraft(encodeDraft({ ...draft, title: " ", resolution: "" }, NOW), NOW)).toBeNull();
    expect(isBlankDraft({ ...draft, title: "", resolution: "" })).toBe(true);
  });

  it("clamps what a hand-edited entry could push into the form", () => {
    const raw = JSON.stringify({ v: DRAFT_VERSION, at: NOW, d: { ...draft, prob: 400, branches: ["a", 7, "c"] } });
    const out = decodeDraft(raw, NOW);
    expect(out?.draft.prob).toBe(98);
    expect(out?.draft.branches).toEqual(["a", "", "c"]);
  });
});

describe("shareMessage", () => {
  it("states the market, the current lean and the link", () => {
    const m = market("a", { title: " Will it snow in Toronto on Christmas Day 2027? ", outcomes: [{ id: "y", label: "Yes", q: 1200 }, { id: "n", label: "No", q: 0 }] });
    expect(shareMessage(m, "https://example.test/m/a")).toBe(
      "Will it snow in Toronto on Christmas Day 2027? The floor says Yes at 73%. Take a side on MAD Gambit: https://example.test/m/a",
    );
  });
});
