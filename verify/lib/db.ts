import { Pool } from 'pg';
import { ensureDatabaseUrlEnv } from '@/lib/database-url';
import { tlsFor } from '@/lib/db-tls';

import { poolOptionsFromEnv } from "./db-config";
let pool: Pool | undefined;

export function getDbPool() {
  if (!pool) {
    // Certificate verification is on for every host; lib/db-tls.ts explains why the TLS mode leaves the URL.
    // Serverless sizing: on Vercel each function instance holds its own pool, so keep it small (DB_POOL_MAX, default
    // 5) and use Supabase's transaction pooler (port 6543, which is what POSTGRES_URL points at).
    const raw = ensureDatabaseUrlEnv();
    pool = new Pool({
      ssl: { rejectUnauthorized: true },
      ...poolOptionsFromEnv(), // max, timeouts and the opt-in statement_timeout (lib/db-config.ts)
      ...(raw ? tlsFor(raw) : {}),
    });

    // A background error on an idle client (e.g. the pooler closing an idle
    // connection) must not crash the process — log it and let the pool recycle.
    pool.on('error', (err) => {
      console.error('[db] unexpected idle client error', err);
    });
  }
  return pool;
}
