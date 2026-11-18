/**
 * Pool options read from the environment, kept pure so they can be tested without a database.
 *
 * `DB_STATEMENT_TIMEOUT_MS` is OFF unless set: a slow query then holds a connection until it finishes, which is the
 * shared-fate risk in MASTER S19. Turn it on per environment once it has been tried against the pooler: on Supabase's
 * transaction pooler (port 6543) a startup parameter must be accepted by the pooler, so test it before relying on it.
 * Bounded to 120 s so a typo cannot disable the protection by being enormous.
 */
export interface PoolOptions {
  readonly max: number;
  readonly idleTimeoutMillis: number;
  readonly connectionTimeoutMillis: number;
  readonly statement_timeout?: number;
}

export function poolOptionsFromEnv(env: Record<string, string | undefined> = process.env): PoolOptions {
  const max = Math.max(1, Math.min(20, Number(env.DB_POOL_MAX) || 5));
  const stmt = Number(env.DB_STATEMENT_TIMEOUT_MS);
  const base = { max, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 };
  if (Number.isFinite(stmt) && stmt > 0) return { ...base, statement_timeout: Math.min(120_000, Math.floor(stmt)) };
  return base;
}
