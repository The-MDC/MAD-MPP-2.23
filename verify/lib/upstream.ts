/**
 * `callUpstream`: one wrapper for every outbound call, so a slow or failing dependency cannot hold a function open or take
 * its neighbours with it. A timeout on each attempt, a bounded retry budget with backoff, and a circuit breaker per key
 * that fails fast while a dependency is down and lets one trial through to see whether it has recovered.
 * MASTER S19, structure rule 4 and the "shared fate" table (no circuit breaker existed in `lib` or `app`).
 *
 * The clock, the sleeper and the jitter source are injectable, so the whole state machine is tested without real waiting.
 */
export type UpstreamFailure = "timeout" | "open" | "failed";

export class UpstreamError extends Error {
  readonly kind: UpstreamFailure;
  readonly key: string;
  constructor(kind: UpstreamFailure, key: string, message: string) {
    super(message);
    this.name = "UpstreamError";
    this.kind = kind;
    this.key = key;
  }
}

export interface UpstreamOptions {
  /** Per-attempt timeout in ms. Default 8000. */
  readonly timeoutMs?: number;
  /** Extra attempts after the first. Default 1. */
  readonly retries?: number;
  /** First backoff in ms; doubles each retry. Default 200. */
  readonly backoffMs?: number;
  /** Consecutive failures that open the breaker. Default 5. */
  readonly failureThreshold?: number;
  /** How long the breaker stays open before one trial call, ms. Default 30000. */
  readonly openMs?: number;
}

export interface UpstreamDeps {
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
  readonly random: () => number;
}

const realDeps: UpstreamDeps = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  random: () => Math.random(),
};

interface Breaker {
  failures: number;
  openedAt: number | null;
  trialInFlight: boolean;
}

const breakers = new Map<string, Breaker>();

export type BreakerState = "closed" | "open" | "half_open";

export function breakerState(key: string, openMs = 30_000, now: () => number = () => Date.now()): BreakerState {
  const b = breakers.get(key);
  if (!b || b.openedAt === null) return "closed";
  return now() - b.openedAt >= openMs ? "half_open" : "open";
}

export function resetBreakers(): void {
  breakers.clear();
}

function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      // Reject FIRST: aborting runs the caller's abort listener synchronously, and if that rejects the attempt's own
      // promise first, the race would report a generic failure instead of a timeout.
      reject(new UpstreamError("timeout", "", `timed out after ${ms}ms`));
      ctl.abort();
    }, ms);
  });
  return Promise.race([fn(ctl.signal), timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

export async function callUpstream<T>(
  key: string,
  fn: (signal: AbortSignal) => Promise<T>,
  opts: UpstreamOptions = {},
  deps: UpstreamDeps = realDeps,
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 8_000;
  const retries = Math.max(0, opts.retries ?? 1);
  const backoff = opts.backoffMs ?? 200;
  const threshold = Math.max(1, opts.failureThreshold ?? 5);
  const openMs = opts.openMs ?? 30_000;

  let b = breakers.get(key);
  if (!b) {
    b = { failures: 0, openedAt: null, trialInFlight: false };
    breakers.set(key, b);
  }

  if (b.openedAt !== null) {
    const waited = deps.now() - b.openedAt;
    if (waited < openMs || b.trialInFlight) {
      throw new UpstreamError("open", key, `circuit open for ${key}`);
    }
    b.trialInFlight = true; // half-open: exactly one trial call
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const out = await withTimeout(fn, timeoutMs);
      b.failures = 0;
      b.openedAt = null;
      b.trialInFlight = false;
      return out;
    } catch (e) {
      lastErr = e;
      if (attempt < retries && b.openedAt === null) {
        const jitter = 0.5 + deps.random() * 0.5;
        await deps.sleep(backoff * Math.pow(2, attempt) * jitter);
      }
    }
  }

  b.failures += 1;
  b.trialInFlight = false;
  if (b.failures >= threshold || b.openedAt !== null) b.openedAt = deps.now();
  if (lastErr instanceof UpstreamError && lastErr.kind === "timeout") {
    throw new UpstreamError("timeout", key, `${key} timed out after ${timeoutMs}ms`);
  }
  throw new UpstreamError("failed", key, `${key} failed`);
}
