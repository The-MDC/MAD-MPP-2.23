-- 0031 — The GamBits economy, the bug bounty and the P2P market (MASTER PART 0 §5, Workstream G$; founder, 2026-12-01).
--
-- GamBits are a closed, non-transferable points currency with a FIXED supply: 10,000,000,000, all held at genesis
-- in one reserve vault. Every GamBit a profile ever holds came out of that vault through a journal entry; every
-- GamBit swapped for $MADx goes back into it. So, always:  vault + every wallet = 10,000,000,000.
--
--   gambits_settings     the admin switches: earning, purchases (globally and per tier), swaps, the $MADx price
--   gambits_accounts     one balance row per account: the reserve vault and one wallet per profile. A wallet can
--                        never go negative (CHECK) and there is no wallet-to-wallet path at all (not transferable)
--   gambits_journal      append-only, double-entry, HMAC hash-chained (tamper-evident), memos encrypted at the
--                        application layer (AES-256-GCM); the vault is readable only through the admin suite
--   gambits_earn_events  one row per credited activity, unique per idempotency key, so a retry never pays twice
--   gambits_purchases    fiat-to-GamBits buys: at most 3 a month and $500 a month per profile, credited at 50%
--   gambits_presence     verified active minutes per profile per day (the "time on platform" earn rule)
--   gambits_referrals    one referrer per profile, paid once when the referee has played an hour
--   bounty_profiles / bounty_reports / bounty_events   the bug bounty programme, opt-in per profile
--   p2p_offers           P2P challenges: escrowed $MADx through the one ledger (lib/madx-web2.ts), 1.88% rake
--
-- Additive and idempotent. Depends on `forbid_mutation()` from 0027. RLS on everywhere, nothing for the API roles.

/* ── Settings ──────────────────────────────────────────────────────────────────────────────────────────────── */

CREATE TABLE IF NOT EXISTS gambits_settings (
  id                 SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  earning_enabled    BOOLEAN NOT NULL DEFAULT false,
  purchases_enabled  BOOLEAN NOT NULL DEFAULT false,
  purchase_tiers     TEXT[]  NOT NULL DEFAULT '{}',
  swaps_enabled      BOOLEAN NOT NULL DEFAULT false,
  madx_usd_price     NUMERIC(24, 8) CHECK (madx_usd_price IS NULL OR madx_usd_price > 0),
  madx_price_set_at  TIMESTAMPTZ,
  daily_budget       BIGINT NOT NULL DEFAULT 0 CHECK (daily_budget >= 0),
  updated_by         TEXT,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO gambits_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS gambits_admin_events (
  id      BIGSERIAL PRIMARY KEY,
  actor   TEXT NOT NULL CHECK (length(actor) BETWEEN 1 AND 200),
  action  TEXT NOT NULL CHECK (length(action) BETWEEN 1 AND 80),
  detail  JSONB NOT NULL DEFAULT '{}',
  at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* ── Accounts and the journal ─────────────────────────────────────────────────────────────────────────────── */

CREATE TABLE IF NOT EXISTS gambits_accounts (
  id          TEXT PRIMARY KEY CHECK (id = 'vault:reserve' OR id ~ '^wallet:0x[0-9a-f]{40}$'),
  kind        TEXT NOT NULL CHECK (kind IN ('vault', 'wallet')),
  wallet      TEXT CHECK (wallet IS NULL OR wallet ~ '^0x[0-9a-f]{40}$'),
  balance     BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((kind = 'vault') = (wallet IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_gambits_accounts_wallet ON gambits_accounts (wallet) WHERE wallet IS NOT NULL;

CREATE TABLE IF NOT EXISTS gambits_journal (
  id              BIGSERIAL PRIMARY KEY,
  entry_uid       UUID NOT NULL UNIQUE,
  debit_account   TEXT NOT NULL CHECK (debit_account = 'genesis' OR debit_account IN ('vault:reserve') OR debit_account ~ '^wallet:0x[0-9a-f]{40}$'),
  credit_account  TEXT NOT NULL CHECK (credit_account IN ('vault:reserve') OR credit_account ~ '^wallet:0x[0-9a-f]{40}$'),
  amount          BIGINT NOT NULL CHECK (amount > 0),
  kind            TEXT NOT NULL CHECK (kind IN ('genesis', 'earn', 'purchase', 'bounty', 'swap', 'reversal', 'adjust')),
  rule            TEXT,
  ref             TEXT,
  settles_at      TIMESTAMPTZ,
  memo_enc        TEXT,
  prev_hash       TEXT NOT NULL,
  chain_hash      TEXT NOT NULL UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL,
  -- Not transferable: no entry may move GamBits from one wallet to another.
  CHECK (NOT (debit_account LIKE 'wallet:%' AND credit_account LIKE 'wallet:%')),
  CHECK (debit_account <> credit_account)
);
CREATE INDEX IF NOT EXISTS idx_gambits_journal_debit ON gambits_journal (debit_account, id DESC);
CREATE INDEX IF NOT EXISTS idx_gambits_journal_credit ON gambits_journal (credit_account, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_gambits_journal_genesis ON gambits_journal (kind) WHERE kind = 'genesis';

CREATE TABLE IF NOT EXISTS gambits_earn_events (
  id          BIGSERIAL PRIMARY KEY,
  wallet      TEXT NOT NULL CHECK (wallet ~ '^0x[0-9a-f]{40}$'),
  rule        TEXT NOT NULL CHECK (length(rule) BETWEEN 1 AND 40),
  idem_key    TEXT NOT NULL CHECK (length(idem_key) BETWEEN 1 AND 200),
  amount      BIGINT NOT NULL CHECK (amount >= 0),
  entry_uid   UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (wallet, rule, idem_key)
);
CREATE INDEX IF NOT EXISTS idx_gambits_earn_wallet_time ON gambits_earn_events (wallet, created_at DESC);

/* ── Purchases ────────────────────────────────────────────────────────────────────────────────────────────── */

CREATE TABLE IF NOT EXISTS gambits_purchases (
  id                     UUID PRIMARY KEY,
  wallet                 TEXT NOT NULL CHECK (wallet ~ '^0x[0-9a-f]{40}$'),
  usd_cents              INT  NOT NULL CHECK (usd_cents > 0 AND usd_cents <= 50000 AND usd_cents % 100 = 0),
  face_gambits           BIGINT NOT NULL CHECK (face_gambits > 0),
  credited_gambits       BIGINT NOT NULL CHECK (credited_gambits > 0 AND credited_gambits * 2 = face_gambits),
  status                 TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'credited', 'failed', 'cancelled', 'refunded')),
  tier                   TEXT NOT NULL,
  country                TEXT,
  disclaimer_version     TEXT NOT NULL,
  disclaimer_hash        TEXT NOT NULL,
  disclaimer_accepted_at TIMESTAMPTZ NOT NULL,
  provider               TEXT,
  provider_ref           TEXT UNIQUE,
  month_key              TEXT NOT NULL CHECK (month_key ~ '^[0-9]{4}-[0-9]{2}$'),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  credited_at            TIMESTAMPTZ,
  entry_uid              UUID
);
CREATE INDEX IF NOT EXISTS idx_gambits_purchases_wallet_month ON gambits_purchases (wallet, month_key);

/* ── Presence and referrals ───────────────────────────────────────────────────────────────────────────────── */

CREATE TABLE IF NOT EXISTS gambits_presence (
  wallet          TEXT NOT NULL CHECK (wallet ~ '^0x[0-9a-f]{40}$'),
  day             DATE NOT NULL,
  active_minutes  INT  NOT NULL DEFAULT 0 CHECK (active_minutes >= 0),
  last_beat_at    TIMESTAMPTZ,
  PRIMARY KEY (wallet, day)
);

CREATE TABLE IF NOT EXISTS gambits_referrals (
  referee      TEXT PRIMARY KEY CHECK (referee ~ '^0x[0-9a-f]{40}$'),
  referrer     TEXT NOT NULL CHECK (referrer ~ '^0x[0-9a-f]{40}$'),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  qualified_at TIMESTAMPTZ,
  CHECK (referee <> referrer)
);
CREATE INDEX IF NOT EXISTS idx_gambits_referrals_referrer ON gambits_referrals (referrer);

/* ── Bug bounty ───────────────────────────────────────────────────────────────────────────────────────────── */

CREATE TABLE IF NOT EXISTS bounty_profiles (
  wallet          TEXT PRIMARY KEY CHECK (wallet ~ '^0x[0-9a-f]{40}$'),
  opted_in        BOOLEAN NOT NULL DEFAULT false,
  hall_of_fame    BOOLEAN NOT NULL DEFAULT false,
  policy_version  TEXT,
  opted_in_at     TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bounty_reports (
  id                UUID PRIMARY KEY,
  reporter          TEXT NOT NULL CHECK (reporter ~ '^0x[0-9a-f]{40}$'),
  title             TEXT NOT NULL CHECK (length(title) BETWEEN 8 AND 140),
  component         TEXT NOT NULL CHECK (length(component) BETWEEN 1 AND 40),
  severity_claimed  TEXT NOT NULL CHECK (severity_claimed IN ('low', 'medium', 'high', 'critical')),
  severity_final    TEXT CHECK (severity_final IS NULL OR severity_final IN ('low', 'medium', 'high', 'critical')),
  status            TEXT NOT NULL DEFAULT 'submitted'
                    CHECK (status IN ('submitted', 'triaged', 'accepted', 'duplicate', 'invalid', 'wont_fix', 'fixed', 'rewarded')),
  description       TEXT NOT NULL CHECK (length(description) BETWEEN 30 AND 10000),
  steps             TEXT CHECK (steps IS NULL OR length(steps) <= 10000),
  impact            TEXT CHECK (impact IS NULL OR length(impact) <= 5000),
  attachments       JSONB NOT NULL DEFAULT '[]',
  duplicate_of      UUID REFERENCES bounty_reports (id),
  reward_gambits    BIGINT NOT NULL DEFAULT 0 CHECK (reward_gambits >= 0),
  entry_uid         UUID,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bounty_reports_reporter ON bounty_reports (reporter, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bounty_reports_status ON bounty_reports (status, created_at);

CREATE TABLE IF NOT EXISTS bounty_events (
  id          BIGSERIAL PRIMARY KEY,
  report_id   UUID NOT NULL REFERENCES bounty_reports (id),
  actor       TEXT NOT NULL CHECK (length(actor) BETWEEN 1 AND 200),
  action      TEXT NOT NULL CHECK (length(action) BETWEEN 1 AND 40),
  from_status TEXT,
  to_status   TEXT,
  note        TEXT CHECK (note IS NULL OR length(note) <= 2000),
  at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bounty_events_report ON bounty_events (report_id, id);

/* ── P2P market (an extension of Market+, its own feature) ────────────────────────────────────────────────── */

CREATE TABLE IF NOT EXISTS p2p_offers (
  id            UUID PRIMARY KEY,
  maker         TEXT NOT NULL CHECK (maker ~ '^0x[0-9a-f]{40}$'),
  taker         TEXT CHECK (taker IS NULL OR taker ~ '^0x[0-9a-f]{40}$'),
  accepted_by   TEXT CHECK (accepted_by IS NULL OR accepted_by ~ '^0x[0-9a-f]{40}$'),
  market_id     TEXT NOT NULL CHECK (length(market_id) BETWEEN 1 AND 100),
  maker_side    TEXT NOT NULL CHECK (length(maker_side) BETWEEN 1 AND 40),
  stake         NUMERIC(30, 6) NOT NULL CHECK (stake > 0),
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'settled', 'refunded', 'expired', 'cancelled')),
  expires_at    TIMESTAMPTZ NOT NULL,
  winner        TEXT CHECK (winner IS NULL OR winner ~ '^0x[0-9a-f]{40}$'),
  rake          NUMERIC(30, 6) NOT NULL DEFAULT 0 CHECK (rake >= 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at   TIMESTAMPTZ,
  closed_at     TIMESTAMPTZ,
  CHECK (taker IS NULL OR taker <> maker),
  CHECK (accepted_by IS NULL OR accepted_by <> maker)
);
CREATE INDEX IF NOT EXISTS idx_p2p_offers_maker ON p2p_offers (maker, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_p2p_offers_taker ON p2p_offers (taker, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_p2p_offers_status ON p2p_offers (status, expires_at);

/* The $MADx ledger gains three kinds: P2P escrow out, a P2P payout in, and $MADx in from a GamBits swap. */
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'madx_ledger_kind_check') THEN
    EXECUTE 'ALTER TABLE madx_ledger DROP CONSTRAINT madx_ledger_kind_check';
  END IF;
  EXECUTE $c$ALTER TABLE madx_ledger ADD CONSTRAINT madx_ledger_kind_check CHECK (kind IN
    ('welcome','buy','transfer_in','transfer_out','stake','unstake','claim','spend','refund','p2p_escrow','p2p_payout','gambits_swap'))$c$;
END $$;

/* ── Append-only, RLS on, nothing for the API roles ───────────────────────────────────────────────────────── */

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['gambits_journal', 'gambits_admin_events', 'bounty_events'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_append_only', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION forbid_mutation()', t || '_append_only', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_no_truncate', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation()', t || '_no_truncate', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['gambits_settings', 'gambits_admin_events', 'gambits_accounts', 'gambits_journal', 'gambits_earn_events',
                           'gambits_purchases', 'gambits_presence', 'gambits_referrals', 'bounty_profiles', 'bounty_reports',
                           'bounty_events', 'p2p_offers'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON %I FROM anon', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON %I FROM authenticated', t); END IF;
  END LOOP;
  FOREACH t IN ARRAY ARRAY['gambits_admin_events_id_seq', 'gambits_journal_id_seq', 'gambits_earn_events_id_seq', 'bounty_events_id_seq'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON SEQUENCE %I FROM anon', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON SEQUENCE %I FROM authenticated', t); END IF;
  END LOOP;
END $$;
