-- MAD Gambit — what visitors thought of the concierge's replies (lib/concierge-bandit.ts).
--
-- concierge_votes   one thumbs up or down per person, reply arm and day. `voter` is the same peppered hash the
--                   concierge memory uses: no message text, wallet or IP. Rows older than 90 days are pruned.
-- Idempotent.

CREATE TABLE IF NOT EXISTS concierge_votes (
  voter      TEXT NOT NULL,
  arm        TEXT NOT NULL,
  day        DATE NOT NULL DEFAULT current_date,
  vote       SMALLINT NOT NULL CHECK (vote IN (-1, 1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (voter, arm, day)
);
CREATE INDEX IF NOT EXISTS concierge_votes_day ON concierge_votes (day, arm);

-- Lockdown, as in 0026: RLS on, no policies, nothing for the API roles.
DO $$
BEGIN
  EXECUTE 'ALTER TABLE concierge_votes ENABLE ROW LEVEL SECURITY';
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON concierge_votes FROM anon'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON concierge_votes FROM authenticated'; END IF;
END $$;
