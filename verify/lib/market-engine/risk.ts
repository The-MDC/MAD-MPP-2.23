/**
 * S16–S19 and S28. Reserve sizing, the per-account loss ledger, viability, correlated flow, and what may be claimed.
 */
import { A_BAR, LAMBDA, M_MAX, r as RAKE, requireOpen } from "./constants";
import { withinBound } from "./gate";

/* ── S16. Reserve sizing ─────────────────────────────────────────────────────────────────────────────────── */

/** R_subject ≥ m_max · L_max(b, n, r). m_max is OPEN. */
export function reserveSubject(Lmax: number, mMax?: number): number {
  const m = requireOpen("M_MAX", mMax ?? M_MAX, "m_max: the maximum open books one account may hold on one subject (S16)");
  if (!(m >= 1) || !Number.isInteger(m)) throw new RangeError("m_max must be an integer ≥ 1");
  if (!(Lmax >= 0) || !Number.isFinite(Lmax)) throw new RangeError("L_max must be finite and ≥ 0");
  return m * Lmax;
}

/** R ≥ max( m_max·L_max , ES_99(P&L) + buffer ) (S16). ES_99 is a MEASURE input, never a guarantee. */
export function reserveRequired(p: { Lmax: number; es99: number; buffer: number; mMax?: number }): number {
  if (!Number.isFinite(p.es99) || !(p.buffer >= 0)) throw new RangeError("ES_99 must be finite and buffer ≥ 0");
  return Math.max(reserveSubject(p.Lmax, p.mMax), p.es99 + p.buffer);
}

/**
 * ES_99 of a P&L sample: the mean of the worst 1% of outcomes, reported as a positive loss. MEASURE (S16, S28).
 * Losses are negative P&L. Needs at least 100 observations so that the tail holds one.
 */
export function expectedShortfall99(pnl: readonly number[]): number {
  if (pnl.length < 100 || pnl.some((x) => !Number.isFinite(x))) throw new RangeError("ES_99 needs ≥ 100 finite P&L values");
  const sorted = pnl.slice().sort((a, b) => a - b);
  const tail = Math.max(1, Math.floor(sorted.length * 0.01));
  let s = 0;
  for (let i = 0; i < tail; i++) s += sorted[i];
  return -s / tail;
}

/* ── S17. Per-account loss ledger ─────────────────────────────────────────────────────────────────────────── */

export interface LossLedger {
  readonly account: string;
  readonly epoch: string;
  /** A — cumulative crystallised loss over the epoch. */
  readonly A: number;
}

export class LedgerRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LedgerRefusal";
  }
}

/**
 * Open a leg only if its worst case cannot take A above Ā (S17). The check is at leg open, so A_T ≤ Ā for every T by
 * construction and a per-leg bound becomes a lifetime bound. Ā is OPEN. Throws LedgerRefusal on refusal.
 */
export function assertCanOpenLeg(ledger: LossLedger, legWorstCase: number, aBar?: number): void {
  const cap = requireOpen("A_BAR", aBar ?? A_BAR, "Ā = 2–3 × Lmax, open; size and publish (S17)");
  if (!(legWorstCase >= 0) || !Number.isFinite(legWorstCase)) throw new RangeError("leg worst case must be finite and ≥ 0");
  if (!withinBound(ledger.A + legWorstCase, cap)) {
    throw new LedgerRefusal(`opening this leg could take A to ${ledger.A + legWorstCase}, above Ā = ${cap}`);
  }
}

/** Record a leg's crystallised loss (≥ 0; a gain records 0). It can never exceed the worst case checked at open. */
export function recordLegLoss(ledger: LossLedger, loss: number, legWorstCase: number): LossLedger {
  if (!Number.isFinite(loss)) throw new RangeError("loss must be finite");
  const l = Math.max(0, loss);
  if (!withinBound(l, legWorstCase)) throw new LedgerRefusal(`crystallised loss ${l} exceeds the leg's checked worst case ${legWorstCase}`);
  return { ...ledger, A: ledger.A + l };
}

/* ── S18. Viability ──────────────────────────────────────────────────────────────────────────────────────── */

/** Variant 1 (PUBLISH): φ ≤ r, dimensionless per unit notional. */
export function viablePerNotional(phi: number, rake: number = RAKE): boolean {
  return phi <= rake;
}

/** Variant 2 (MEASURE): φ ≤ r·p, per-share mispricing (0.94c at p = 0.5). */
export function viablePerShare(phi: number, p: number, rake: number = RAKE): boolean {
  return phi <= rake * p;
}

/** Variant 3 (RESERVE): r·p·N ≥ φ·A_S·Q, with N = Q. */
export function viableReserve(p: { phi: number; price: number; A_S: number; Q: number; rake?: number }): boolean {
  const rake = p.rake ?? RAKE;
  const N = p.Q;
  return rake * p.price * N >= p.phi * p.A_S * p.Q;
}
// The dimensionally inconsistent φ ≤ r·p/A_S is dropped entirely (S18) and must not be reintroduced.

/* ── S19. Correlated flow ────────────────────────────────────────────────────────────────────────────────── */

/** λ_eff(κ) = λ·(1 − κ), λ = 1.099, κ the Hawkes branching ratio in [0, 1] (S19). */
export function lambdaEff(kappa: number): number {
  if (!(kappa >= 0 && kappa <= 1)) throw new RangeError("κ must be in [0, 1]");
  return LAMBDA * (1 - kappa);
}

/* ── S28. What may be claimed ────────────────────────────────────────────────────────────────────────────── */

export type ClaimKind = "PUBLISH" | "MEASURE" | "DO_NOT_CLAIM";

/** The S28 register. A MEASURE item must never be described as a guarantee or moved into PUBLISH copy. */
export const CLAIMS: ReadonlyArray<{ id: string; kind: ClaimKind; text: string }> = [
  { id: "lmax", kind: "PUBLISH", text: "Net exposure = L_max(b, n, r), the worst case the rules permit" },
  { id: "gross", kind: "PUBLISH", text: "Gross exposure = b·ln n, the subsidy cap per market" },
  { id: "impact", kind: "PUBLISH", text: "|∂p/∂q| ≤ 0.17/k for every fill" },
  { id: "four-guarantees", kind: "PUBLISH", text: "The four guarantees" },
  { id: "preference-81", kind: "PUBLISH", text: "81% preference result (196 of 200)" },
  { id: "viability-v1", kind: "PUBLISH", text: "φ ≤ r" },
  { id: "madconv-four-term", kind: "PUBLISH", text: "M = f(t, c, d, ψ) · M_nft · L_θ" },
  { id: "brier-log", kind: "MEASURE", text: "Brier and log scores per class" },
  { id: "phi-realised", kind: "MEASURE", text: "Realised φ" },
  { id: "kappa", kind: "MEASURE", text: "κ per class" },
  { id: "es99", kind: "MEASURE", text: "ES_99" },
  { id: "viability-v2", kind: "MEASURE", text: "φ ≤ r·p" },
  { id: "category-depth", kind: "DO_NOT_CLAIM", text: "Category depth" },
  { id: "retention", kind: "DO_NOT_CLAIM", text: "Retention" },
  { id: "accuracy", kind: "DO_NOT_CLAIM", text: "Accuracy" },
  { id: "revenue", kind: "DO_NOT_CLAIM", text: "Any revenue figure" },
];
