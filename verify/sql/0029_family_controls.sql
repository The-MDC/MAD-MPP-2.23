-- 0029 — family controls: the two database facts the market-family modules need (MASTER S19, steps 3 and 7).
--
--   1. `regulatory_class` on every market and every perpetual market: whether the person using it is looking at an
--      entertainment engagement product (the stated lane) or an event contract (which needs a jurisdiction gate before
--      it opens). The 90-day research (R8) found operators and regulators moving toward individual-company outcomes;
--      a market must carry its class so a gate can read it. Default is the lane the product states.
--   2. `family_events`: an append-only record of every time a family's switch is flipped (live, frozen, off), with who
--      and why. A kill switch with no trace is an unaudited power; this is the trace. Same stance as the 0027 tables:
--      append-only by trigger, RLS on, nothing for the API roles.
--
-- Additive and idempotent. Depends on `forbid_mutation()` from 0027.

ALTER TABLE markets ADD COLUMN IF NOT EXISTS regulatory_class TEXT NOT NULL DEFAULT 'entertainment_engagement';
ALTER TABLE perp_markets ADD COLUMN IF NOT EXISTS regulatory_class TEXT NOT NULL DEFAULT 'entertainment_engagement';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'markets_regulatory_class_check') THEN
    ALTER TABLE markets ADD CONSTRAINT markets_regulatory_class_check
      CHECK (regulatory_class IN ('entertainment_engagement', 'event_contract'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'perp_markets_regulatory_class_check') THEN
    ALTER TABLE perp_markets ADD CONSTRAINT perp_markets_regulatory_class_check
      CHECK (regulatory_class IN ('entertainment_engagement', 'event_contract'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS family_events (
  id         BIGSERIAL PRIMARY KEY,
  family     TEXT NOT NULL CHECK (length(family) BETWEEN 1 AND 40),
  mode       TEXT NOT NULL CHECK (mode IN ('live', 'frozen', 'off')),
  actor      TEXT NOT NULL CHECK (length(actor) BETWEEN 1 AND 200),
  reason     TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  request_id TEXT,
  at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_family_events_family ON family_events (family, id);

DO $$
BEGIN
  EXECUTE 'DROP TRIGGER IF EXISTS family_events_append_only ON family_events';
  EXECUTE 'CREATE TRIGGER family_events_append_only BEFORE UPDATE OR DELETE ON family_events FOR EACH ROW EXECUTE FUNCTION forbid_mutation()';
  EXECUTE 'DROP TRIGGER IF EXISTS family_events_no_truncate ON family_events';
  EXECUTE 'CREATE TRIGGER family_events_no_truncate BEFORE TRUNCATE ON family_events FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation()';
  EXECUTE 'ALTER TABLE family_events ENABLE ROW LEVEL SECURITY';
END $$;

-- Lockdown, as in 0026 and 0027: RLS on, no policies, nothing for the API roles.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON family_events FROM anon';
    EXECUTE 'REVOKE ALL ON SEQUENCE family_events_id_seq FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON family_events FROM authenticated';
    EXECUTE 'REVOKE ALL ON SEQUENCE family_events_id_seq FROM authenticated';
  END IF;
END $$;
