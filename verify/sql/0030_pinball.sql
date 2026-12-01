-- 0030 — GAFFE-O-MATIC, the MADHAT'r roast pinball: runs and the GamBits ledger (MASTER PART 0 §5, Workstream P).
--
--   1. `pinball_runs`: one row per started game. The browser sends only its input log; the server replays it
--      through the same deterministic engine (lib/pinball/replay.ts) and writes the score itself. A score the
--      browser claims is kept beside it for comparison and never used.
--   2. `gambits_ledger`: append-only. At most one 'run' row per run (a unique index), so a replayed finish can
--      never credit twice. Credits settle after a cooling period (`settles_at`) so a flagged run can be reversed
--      (a new 'reversal' row, never an edit) before any value leaves. Nothing is written here unless the server
--      runs with PINBALL_GAMBITS_LIVE=true and a daily budget, which waits on the founder decisions in §3.
--
-- Additive and idempotent. Depends on `forbid_mutation()` from 0027. Same stance as 0027 and 0029: RLS on, no
-- policies, nothing for the API roles; the app reaches these tables through its own server connection only.

CREATE TABLE IF NOT EXISTS pinball_runs (
  id              UUID PRIMARY KEY,
  wallet          TEXT NOT NULL CHECK (wallet ~ '^0x[0-9a-f]{40}$'),
  table_id        TEXT NOT NULL CHECK (table_id IN ('tavern', 'lounge', 'alley', 'forest')),
  daily_key       TEXT CHECK (daily_key IS NULL OR daily_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  engine_version  INT  NOT NULL CHECK (engine_version > 0),
  status          TEXT NOT NULL DEFAULT 'started' CHECK (status IN ('started', 'finished', 'rejected')),
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at     TIMESTAMPTZ,
  ticks           INT CHECK (ticks IS NULL OR ticks >= 0),
  active_seconds  NUMERIC(10, 3) CHECK (active_seconds IS NULL OR active_seconds >= 0),
  paid_seconds    NUMERIC(10, 3) NOT NULL DEFAULT 0 CHECK (paid_seconds >= 0),
  score           BIGINT CHECK (score IS NULL OR score >= 0),
  claimed_score   BIGINT,
  verdict         TEXT CHECK (verdict IS NULL OR verdict IN ('NGMI', 'Mid', 'Respectable', 'WAGMI', 'Gigachad')),
  gambits_earned  INT NOT NULL DEFAULT 0 CHECK (gambits_earned >= 0),
  gambits_credited INT NOT NULL DEFAULT 0 CHECK (gambits_credited >= 0),
  credit_reason   TEXT,
  reject_reason   TEXT,
  stats           JSONB
);
CREATE INDEX IF NOT EXISTS idx_pinball_runs_wallet ON pinball_runs (wallet, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_pinball_runs_daily ON pinball_runs (daily_key, score DESC) WHERE status = 'finished';

CREATE TABLE IF NOT EXISTS gambits_ledger (
  id          BIGSERIAL PRIMARY KEY,
  wallet      TEXT NOT NULL CHECK (wallet ~ '^0x[0-9a-f]{40}$'),
  run_id      UUID REFERENCES pinball_runs (id),
  kind        TEXT NOT NULL CHECK (kind IN ('run', 'mastery', 'reversal', 'trade_in')),
  amount      INT  NOT NULL CHECK (amount <> 0),
  settles_at  TIMESTAMPTZ NOT NULL,
  note        TEXT CHECK (note IS NULL OR length(note) <= 500),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_gambits_ledger_run_credit ON gambits_ledger (run_id) WHERE kind = 'run';
CREATE INDEX IF NOT EXISTS idx_gambits_ledger_wallet ON gambits_ledger (wallet, created_at DESC);

DO $$
BEGIN
  EXECUTE 'DROP TRIGGER IF EXISTS gambits_ledger_append_only ON gambits_ledger';
  EXECUTE 'CREATE TRIGGER gambits_ledger_append_only BEFORE UPDATE OR DELETE ON gambits_ledger FOR EACH ROW EXECUTE FUNCTION forbid_mutation()';
  EXECUTE 'DROP TRIGGER IF EXISTS gambits_ledger_no_truncate ON gambits_ledger';
  EXECUTE 'CREATE TRIGGER gambits_ledger_no_truncate BEFORE TRUNCATE ON gambits_ledger FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation()';
  EXECUTE 'ALTER TABLE gambits_ledger ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE pinball_runs ENABLE ROW LEVEL SECURITY';
END $$;

-- Lockdown, as in 0026, 0027 and 0029: RLS on, no policies, nothing for the API roles.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON pinball_runs FROM anon';
    EXECUTE 'REVOKE ALL ON gambits_ledger FROM anon';
    EXECUTE 'REVOKE ALL ON SEQUENCE gambits_ledger_id_seq FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON pinball_runs FROM authenticated';
    EXECUTE 'REVOKE ALL ON gambits_ledger FROM authenticated';
    EXECUTE 'REVOKE ALL ON SEQUENCE gambits_ledger_id_seq FROM authenticated';
  END IF;
END $$;
