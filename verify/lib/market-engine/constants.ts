/**
 * MΛĐ Gambit market engine — constants (spec S1, S14, S15, S16, S17, S10, S19).
 *
 * Two kinds of constant live here.
 *
 *   CANONICAL  — written in the spec. Implemented exactly, with the spec's symbol names.
 *   OPEN       — the spec says the value is not chosen. Each is `undefined`, carries a TODO quoting the open question,
 *                and every function that needs it throws `OpenConstantError` until a caller supplies a value. The engine
 *                therefore refuses to price or open anything that depends on an unchosen value: it fails closed rather
 *                than picking a default.
 *
 * Nothing in this folder reads the wall clock, cumulative volume, the lunar phase or any account attribute.
 * `market-engine.determinism.test.ts` scans these source files to keep it that way (S23, S27).
 */

/* ── S1. Rake ─────────────────────────────────────────────────────────────────────────────────────────────── */

/** r — the platform rake, 1.88% (canonical, never changes). */
export const r = 0.0188;

/* ── S15. GARCH(1,1) recalibration ───────────────────────────────────────────────────────────────────────── */

/**
 * ω after the S15 recalibration: 0.0001 → 0.00085, so the long-run variance is ω/(1−α−β) = 0.017 and σ mean-reverts to
 * ≈ 0.130, inside the (0.09, 0.68) band instead of pinned under the 0.09 floor. Mirrors PLATFORM.GARCH_OMEGA.
 */
export const GARCH_OMEGA = 0.00085;
/** α (reaction). Unchanged by S15. */
export const GARCH_ALPHA = 0.05;
/** β (persistence). Unchanged by S15. */
export const GARCH_BETA = 0.9;

/** σ band. The lower edge is a stated DESIGN CHOICE (the engine reads flat in calm regimes), not a property (S15). */
export const SIGMA_MIN = 0.09;
/** σ_max, the upper edge of the σ band. σ_max/4 = 0.17 is the constant in the S14 impact bound. */
export const SIGMA_MAX = 0.68;

/*
 * Fix 3 (Boardy F3), DECIDED 2026-12-16 by Nick (option 1): the σ clamp is a SAFETY RAIL ONLY, not a load-bearing
 * part of the pricing. Reasoning: α + β = 0.05 + 0.9 = 0.95 < 1, so the GARCH variance is stationary and mean-reverts;
 * long-run σ = √(ω/(1 − α − β)) = √0.017 ≈ 0.130, inside the band, so the [0.09, 0.68] edges rarely bind. The clamp
 * acts on σ, not σ². No code changed for this decision; `assertGarchStationary` keeps α + β < 1 enforced.
 */

/* ── S19. Correlated flow ─────────────────────────────────────────────────────────────────────────────────── */

/** λ = 1.099 = ln 3, the uncorrected value-of-information constant. Use λ_eff(κ) = λ·(1 − κ) instead (S19). */
export const LAMBDA = 1.099;

/* ── Numerical tolerance ─────────────────────────────────────────────────────────────────────────────────── */

/**
 * ε in the S11 and S27 assertions. The spec names ε but gives no value. This is a floating-point tolerance, not a policy
 * constant: 1e-9 relative to the scale of the quantity compared (see `withinBound`).
 */
export const EPSILON = 1e-9;

/* ── OPEN constants. Do not choose these here. ───────────────────────────────────────────────────────────── */

/**
 * k — the depth-map scale in b = k/σ (S14).
 * TODO(Nick): OPEN. "k is open and it sets the scale of every other number here." At k = 156 a 0.05 move caps fills
 * near 46 shares; 500-share fills need k ≈ 1,700.
 */
export const K: number | undefined = undefined;

/**
 * m_max — the maximum open books one account may hold on one subject (S16).
 * TODO(Nick): OPEN. "mmax open; 3 gives 2,206 at n = 2, b = 1,200."
 */
export const M_MAX: number | undefined = undefined;

/**
 * Ā — the per-account cumulative loss ceiling over an epoch (S17).
 * TODO(Nick): OPEN. "Ā = 2–3 × Lmax // open; size and publish."
 */
export const A_BAR: number | undefined = undefined;

/**
 * η — the inventory-skew coefficient in b_i = b·(1 − η·q_i/q̄) (S10).
 * TODO(Nick): OPEN. "η open: TODO constant."
 */
export const ETA: number | undefined = undefined;

/**
 * q̄ — the reference inventory in the S10 skew. The spec uses q̄ without defining it (mean of q? a fixed scale?).
 * TODO(Nick): OPEN (undefined in the spec, not listed as open there). Needed before S10 can run.
 */
export const Q_BAR: number | undefined = undefined;

/**
 * The σ mapping: whether σ feeds depth (b = k/σ, as S14 writes it), drift, or quantity.
 * TODO(Nick): OPEN. "whether σ feeds depth, drift or quantity. Setting those is yours." The engine implements the
 * S14 depth map as written and does not wire σ anywhere else until this is chosen.
 *
 * RESERVE CONSEQUENCE (founder, 2026-12-15): choose this with the reserve in mind, not only pricing.
 *   - σ feeds drift or quantity: b is fixed for the market's life, so b·ln n and L_max are fixed per market and the
 *     reserve is a known per-market cost.
 *   - σ feeds depth (b = k/σ): b moves with σ, so the reserve has to be sized on the SUPREMUM of b over the market's
 *     life (b_sup = k/σ_min = k/0.09 under the S15 clamp), not on b at any instant. That is the minimum. It may not be
 *     enough: changing b at a fixed q moves C(q), and that jump is a further loss term that b_sup·ln n does not
 *     cover. How b is re-based when σ moves needs its own proof before σ is wired to depth.
 */
export type SigmaMapping = "depth" | "drift" | "quantity";
export const SIGMA_MAPPING: SigmaMapping | undefined = undefined;

/**
 * Whether q_i < 0 is permitted, and with what normalisation.
 * TODO(Nick): OPEN. "whether q_i < 0 is permitted with what normalisation." Until this is set, any fill that would
 * leave q_i < 0 is refused with an OpenConstantError (refused because undecided, not because a default was chosen).
 */
export const ALLOW_NEGATIVE_Q: boolean | undefined = undefined;

/** Thrown when a function needs an OPEN constant that has not been supplied. */
export class OpenConstantError extends Error {
  readonly constant: string;
  constructor(constant: string, question: string) {
    super(`open constant ${constant} has not been chosen: ${question}`);
    this.name = "OpenConstantError";
    this.constant = constant;
  }
}

/** Return `v`, or throw OpenConstantError if it is still undefined. */
export function requireOpen<T>(name: string, v: T | undefined, question: string): T {
  if (v === undefined) throw new OpenConstantError(name, question);
  return v;
}
