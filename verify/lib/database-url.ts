const FALLBACK_DATABASE_URL_KEYS = [
  // Set by the Supabase integration on Vercel (POSTGRES_URL is the transaction pooler).
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
] as const;

export function getDatabaseUrl(): string | undefined {
  return process.env.DATABASE_URL || FALLBACK_DATABASE_URL_KEYS.map((key) => process.env[key]).find(Boolean);
}

export function hasDatabaseUrl(): boolean {
  return Boolean(getDatabaseUrl());
}

/**
 * Keep `process.env.DATABASE_URL` checks working when only the integration's names are set.
 */
export function ensureDatabaseUrlEnv(): string | undefined {
  const url = getDatabaseUrl();
  if (url && !process.env.DATABASE_URL) process.env.DATABASE_URL = url;
  return url;
}
