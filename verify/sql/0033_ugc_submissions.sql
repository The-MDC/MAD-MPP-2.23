-- 0033 — UGC submissions: the record a post-numbers market will be resolved against (sprint S13a, schema only).
-- Nothing in the app reads or writes these yet. The rules are held by the database, not by whoever calls it:
--   * a submission never changes and is never deleted; a correction is a NEW row pointing at the old one
--   * it carries a platform id or a content hash captured at submission
--   * the account that submitted a post cannot trade its market
--   * nothing trades before the post is live, by the platform's own timestamp
-- Idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS ugc_submissions (
  id               BIGSERIAL PRIMARY KEY,
  submitter_wallet VARCHAR(42) NOT NULL CHECK (submitter_wallet = lower(submitter_wallet)),
  platform         TEXT NOT NULL CHECK (length(platform) BETWEEN 1 AND 40),
  source_url       TEXT NOT NULL CHECK (source_url LIKE 'https://%'),
  platform_post_id TEXT,
  content_hash     TEXT CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  target_metric    TEXT NOT NULL CHECK (length(target_metric) BETWEEN 1 AND 40),
  threshold        NUMERIC NOT NULL CHECK (threshold > 0),
  window_hours     INTEGER NOT NULL CHECK (window_hours > 0),   -- counted from the moment the post is live
  replaces_id      BIGINT UNIQUE REFERENCES ugc_submissions (id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ugc_submissions_identity CHECK (platform_post_id IS NOT NULL OR content_hash IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_ugc_submissions_submitter ON ugc_submissions (submitter_wallet);

CREATE TABLE IF NOT EXISTS ugc_markets (
  market_id     TEXT PRIMARY KEY,                -- → markets.id (FK-free, like bets)
  submission_id BIGINT NOT NULL UNIQUE REFERENCES ugc_submissions (id),
  live_at       TIMESTAMPTZ NOT NULL,            -- the platform's publish timestamp
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION ugc_replacement_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.replaces_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ugc_submissions s WHERE s.id = NEW.replaces_id AND s.submitter_wallet = NEW.submitter_wallet
  ) THEN
    RAISE EXCEPTION 'only the submitter can replace a submission';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION ugc_link_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.bets b WHERE b.market_id = NEW.market_id) THEN
    RAISE EXCEPTION 'a submission must be linked before the market takes its first trade';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION ugc_trade_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE link RECORD;
BEGIN
  SELECT m.live_at, s.submitter_wallet INTO link
    FROM public.ugc_markets m JOIN public.ugc_submissions s ON s.id = m.submission_id
   WHERE m.market_id = NEW.market_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF lower(NEW.wallet_address) = link.submitter_wallet THEN
    RAISE EXCEPTION 'the submitter cannot trade on their own submission';
  END IF;
  IF link.live_at > now() THEN
    RAISE EXCEPTION 'nothing trades before the post is live';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS ugc_submissions_replacement ON ugc_submissions;
CREATE TRIGGER ugc_submissions_replacement BEFORE INSERT ON ugc_submissions
  FOR EACH ROW EXECUTE FUNCTION ugc_replacement_rules();

DROP TRIGGER IF EXISTS ugc_markets_link ON ugc_markets;
CREATE TRIGGER ugc_markets_link BEFORE INSERT ON ugc_markets
  FOR EACH ROW EXECUTE FUNCTION ugc_link_rules();

DROP TRIGGER IF EXISTS bets_ugc_rules ON bets;
CREATE TRIGGER bets_ugc_rules BEFORE INSERT ON bets
  FOR EACH ROW EXECUTE FUNCTION ugc_trade_rules();

/* ── Append-only, RLS on, nothing for the API roles ───────────────────────────────────────────────────────── */

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ugc_submissions', 'ugc_markets'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_append_only', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION forbid_mutation()', t || '_append_only', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_no_truncate', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation()', t || '_no_truncate', t);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON %I FROM anon', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON %I FROM authenticated', t); END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON SEQUENCE ugc_submissions_id_seq FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON SEQUENCE ugc_submissions_id_seq FROM authenticated; END IF;
END $$;
