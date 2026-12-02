/**
 * The bug bounty programme: policy, severity bands, the triage state machine and report validation.
 * Pure; the database side is lib/bounty-store.ts.
 *
 * Profiles opt in (bounty_profiles) before they can report. Rewards are paid in GamBits from the reserve vault,
 * through the same journal as everything else, so every reward is traceable to its report.
 *
 * The 2025-10-04 Dev Scope priced a smart-contract bounty in dollars on Immunefi ($1K to $250K). That stays the
 * plan for contract-critical findings once real money is on-chain; this programme covers the platform and pays in
 * GamBits, IN ADDITION to any such cash bounty. Bands are proposed (the founder may change them here).
 */

export type Severity = "low" | "medium" | "high" | "critical";
export const SEVERITIES: Severity[] = ["low", "medium", "high", "critical"];

/** GamBits per severity, [min, max]. At $0.0001 a GamBit: $10-$50, $50-$250, $250-$1,000, $1,000-$5,000. */
export const SEVERITY_BANDS: Record<Severity, [number, number]> = {
  low: [100_000, 500_000],
  medium: [500_000, 2_500_000],
  high: [2_500_000, 10_000_000],
  critical: [10_000_000, 50_000_000],
};

export type BountyStatus = "submitted" | "triaged" | "accepted" | "duplicate" | "invalid" | "wont_fix" | "fixed" | "rewarded";

/** Who may move a report where. Terminal: duplicate, invalid, wont_fix, rewarded. */
export const TRANSITIONS: Record<BountyStatus, BountyStatus[]> = {
  submitted: ["triaged", "duplicate", "invalid"],
  triaged: ["accepted", "duplicate", "invalid", "wont_fix"],
  accepted: ["fixed", "rewarded"],
  fixed: ["rewarded"],
  duplicate: [],
  invalid: [],
  wont_fix: [],
  rewarded: [],
};

export const canTransition = (from: BountyStatus, to: BountyStatus): boolean => TRANSITIONS[from]?.includes(to) ?? false;

export const COMPONENTS = [
  "web-app",
  "api",
  "auth-session",
  "madx-ledger",
  "markets-book",
  "gambits",
  "pinball",
  "p2p",
  "cards-packs",
  "admin-suite",
  "smart-contracts",
  "infrastructure",
  "other",
] as const;
export type Component = (typeof COMPONENTS)[number];

export const BOUNTY_POLICY_VERSION = "2026-12-01";
export const BOUNTY_POLICY = [
  "Scope: madgambit.fun and its API, the $MADx beta ledger, GamBits, the P2P market, the admin suite and MAD Gambit's own contracts.",
  "Out of scope: denial of service, spam, social engineering of staff or players, physical attacks, third-party services, and findings that need a compromised device.",
  "Safe harbour: good-faith research inside these rules will not be pursued. Test only against your own accounts, never touch another player's data or balance, stop and report as soon as you see one.",
  "Report privately here. Do not disclose publicly until the fix ships and we agree a date.",
  "Rewards are GamBits from the reserve vault, by severity and impact, decided by the triage team; duplicates pay the first report only.",
  "One profile per person. Rewards are not transferable.",
];

export interface ReportInput {
  title: unknown;
  component: unknown;
  severity: unknown;
  description: unknown;
  steps?: unknown;
  impact?: unknown;
  attachments?: unknown;
}

export interface CleanReport {
  title: string;
  component: Component;
  severity: Severity;
  description: string;
  steps: string | null;
  impact: string | null;
  attachments: string[];
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Validates and normalises a report. Text is stored as text and always rendered as text, never as HTML. */
export function cleanReport(i: ReportInput): CleanReport | string {
  const title = str(i.title);
  if (title.length < 8 || title.length > 140) return "title must be 8 to 140 characters";
  const component = str(i.component) as Component;
  if (!COMPONENTS.includes(component)) return "unknown component";
  const severity = str(i.severity) as Severity;
  if (!SEVERITIES.includes(severity)) return "severity must be low, medium, high or critical";
  const description = str(i.description);
  if (description.length < 30 || description.length > 10_000) return "description must be 30 to 10,000 characters";
  const steps = str(i.steps);
  if (steps.length > 10_000) return "steps must be 10,000 characters or fewer";
  const impact = str(i.impact);
  if (impact.length > 5_000) return "impact must be 5,000 characters or fewer";
  const raw = Array.isArray(i.attachments) ? i.attachments : [];
  if (raw.length > 5) return "at most 5 attachment links";
  const attachments: string[] = [];
  for (const a of raw) {
    const s = str(a);
    let u: URL;
    try {
      u = new URL(s);
    } catch {
      return "attachments must be https links";
    }
    if (u.protocol !== "https:" || s.length > 500) return "attachments must be https links of 500 characters or fewer";
    attachments.push(u.toString());
  }
  return { title, component, severity, description, steps: steps || null, impact: impact || null, attachments };
}

/** A reward must sit inside the final severity's band. */
export function rewardProblem(severity: Severity, gamBits: number): string | null {
  const [lo, hi] = SEVERITY_BANDS[severity];
  if (!Number.isSafeInteger(gamBits)) return "reward must be a whole number of GamBits";
  if (gamBits < lo || gamBits > hi) return `a ${severity} reward is ${lo.toLocaleString("en-US")} to ${hi.toLocaleString("en-US")} GamBits`;
  return null;
}
