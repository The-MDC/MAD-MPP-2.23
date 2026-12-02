/**
 * Lightweight fixed-window rate limiter.
 *
 * In-memory and therefore per-instance — best-effort on serverless (each Vercel
 * instance keeps its own counters). It meaningfully throttles abuse from a
 * single warm instance and is a safe first layer; for hard multi-instance
 * guarantees, back the counter with Vercel KV / Upstash or a Postgres upsert.
 * (Replay protection does NOT rely on this — that's the single-use nonce.)
 */
const windows = new Map<string, { count: number; resetAt: number }>();

// Every distinct IP and bucket adds a key, and nothing ever removed one, so a warm
// instance's map only grew. Once it passes this size, expired windows are swept
// (at most once a second). Live windows are kept, so no limit is weakened.
const SWEEP_AT = 10_000;
let lastSweep = 0;

function sweepExpired(now: number): void {
  if (windows.size < SWEEP_AT || now - lastSweep < 1_000) return;
  lastSweep = now;
  for (const [key, rec] of windows) {
    if (now > rec.resetAt) windows.delete(key);
  }
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweepExpired(now);
  const rec = windows.get(key);
  if (!rec || now > rec.resetAt) {
    const resetAt = now + windowMs;
    windows.set(key, { count: 1, resetAt });
    return { ok: true, remaining: limit - 1, resetAt };
  }
  if (rec.count >= limit) {
    return { ok: false, remaining: 0, resetAt: rec.resetAt };
  }
  rec.count += 1;
  return { ok: true, remaining: limit - rec.count, resetAt: rec.resetAt };
}

/** How many windows this instance is tracking. For tests and monitoring. */
export function trackedWindowCount(): number {
  return windows.size;
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'unknown';
}

/** 429 helper: apply a limit and return a Response when exceeded, else null. */
export function enforceRateLimit(
  req: Request,
  bucket: string,
  limit: number,
  windowMs: number,
): Response | null {
  const { ok, resetAt } = rateLimit(`${bucket}:${clientIp(req)}`, limit, windowMs);
  if (ok) return null;
  const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  return new Response(JSON.stringify({ success: false, error: 'rate limited' }), {
    status: 429,
    headers: { 'content-type': 'application/json', 'retry-after': String(retryAfter) },
  });
}
