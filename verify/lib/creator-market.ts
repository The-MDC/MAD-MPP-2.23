/**
 * The resolution rule for a creator-made market. The creator answers three things (the question, the day trading
 * closes, two websites that will show the result); everything else comes from the binary-event family defaults in
 * lib/resolution-spec.ts. SERVER ONLY.
 */
import { CREATOR_MARKET } from "./creator-market-limits";
import { buildSpec, validateResolutionSpec, type EvidenceSource, type ResolutionSpec } from "./resolution-spec";

export type CreatorSpec = { ok: true; spec: ResolutionSpec } | { ok: false; error: string };

const SECOND_LEVEL = new Set(["ac", "co", "com", "gov", "net", "org"]);

/** Who runs a hostname: `news.bbc.co.uk` and `bbc.co.uk` are one source, not two. */
function siteOf(host: string): string {
  const labels = host.split(".");
  const country = labels.length > 2 && labels[labels.length - 1].length === 2 && SECOND_LEVEL.has(labels[labels.length - 2]);
  return labels.slice(country ? -3 : -2).join(".");
}

/** An https link to a named website, or null. IP addresses and single-label hosts are refused. */
function parseSource(raw: unknown): EvidenceSource | null {
  if (typeof raw !== "string" || raw.length > 500) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (url.protocol !== "https:" || url.username || url.password || !/\.[a-z][a-z0-9-]*$/.test(host)) return null;
  const site = siteOf(host);
  return site.length > 80 ? null : { name: site, url: url.href, group: site };
}

/** The last second of a YYYY-MM-DD day in UTC, or null if that is not a real date. */
function endOfDay(day: unknown): Date | null {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const at = new Date(`${day}T23:59:59Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(day) ? at : null;
}

const no = (error: string): CreatorSpec => ({ ok: false, error });
const iso = (d: Date) => d.toISOString().replace(".000Z", "Z");

export function creatorSpec(input: { question: unknown; closesOn: unknown; sources: unknown }, now: Date = new Date()): CreatorSpec {
  const question = typeof input.question === "string" ? input.question.trim() : "";
  if (question.length < CREATOR_MARKET.QUESTION_MIN || question.length > CREATOR_MARKET.QUESTION_MAX) {
    return no(`Write the question in ${CREATOR_MARKET.QUESTION_MIN} to ${CREATOR_MARKET.QUESTION_MAX} characters.`);
  }

  const closes = endOfDay(input.closesOn);
  if (!closes) return no("Pick the day trading closes.");
  const days = (closes.getTime() - now.getTime()) / 86_400_000;
  if (days < 30 || days > CREATOR_MARKET.MAX_DAYS + 1) return no("Pick a close date between 31 days and a year from today.");

  const raw = Array.isArray(input.sources) ? input.sources : [];
  const first = parseSource(raw[0]);
  const second = parseSource(raw[1]);
  if (raw.length !== 2 || !first || !second) return no("Give two https links where anyone can check the result.");
  if (first.group === second.group) return no("The two links must be on different websites.");

  const spec = buildSpec("binary-event", {
    question,
    evidence: [first, second],
    predicate: {
      inputs: [first, second].map((s) => ({ name: `report from ${s.name}`, source: s.name, version: "1" })),
      expression: "YES when both sources report that the event in the question happened by the close date; otherwise NO",
    },
    boundaries: [
      { state: "The event happens after the close date", outcome: "NO" },
      { state: "The event is called off or can no longer happen as asked", outcome: "CANCEL" },
      { state: "Neither source reports a result by the deadline", outcome: "CANCEL" },
    ],
    closes_at: iso(closes),
    deadline: iso(new Date(closes.getTime() + CREATOR_MARKET.RESULT_WINDOW_DAYS * 86_400_000)),
  });
  const check = validateResolutionSpec(spec, { now });
  return check.ok ? { ok: true, spec } : no(check.errors.join("; "));
}
