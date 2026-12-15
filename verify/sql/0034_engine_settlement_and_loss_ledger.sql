-- 0034 — engine spec S13 and S17 in the database: one guarded settlement transition per bet, and the per-account
-- cumulative loss ledger.
--
-- 1. SETTLEMENT IDEMPOTENCE (S13). `bets.status` is the off-chain StakeStatus. Its values stay the ones the app writes
--    ('pending' = OPEN, 'won' = SETTLED_WIN, 'lost' = SETTLED_LOSS, 'cancelled' = VOID), and the database now enforces
--    that a bet leaves 'pending' exactly once and never moves again. A second settlement path that tries to re-settle
--    a bet (the game.sol double-pay, off-chain) fails here instead of paying twice. `settled_at` is stamped on the
--    transition, and a bet must be inserted 'pending' (2026-12-15 review: an insert straight to 'won' skipped the guard).
--    The guard checks status only: it holds no balance model and names no currency, so it is the same under the points
--    beta as under redeemable credits. Mirrors verify/lib/market-engine/settlement.ts.
--
-- 2. LOSS LEDGER (S17). One row per account per epoch holding A, the cumulative crystallised loss. The engine refuses a
--    new leg if opening it could take A above Ā (lib/market-engine/risk.ts assertCanOpenLeg). Ā is OPEN in the spec, so
--    `a_bar` is nullable and NO default is chosen here; when it is set, the CHECK makes A ≤ Ā hold in the database too.
--    Nothing writes this table yet.
--
-- Additive and idempotent. bets was empty on 2026-12-15 (checked read-only), so the constraint validates immediately.
-- DO NOT APPLY to the live project without the founder's yes.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bets_status_chk') THEN
    ALTER TABLE bets ADD CONSTRAINT bets_status_chk
      CHECK (status IN ('pending', 'won', 'lost', 'cancelled')) NOT VALID;
  END IF;
END $$;
ALTER TABLE bets VALIDATE CONSTRAINT bets_status_chk;

ALTER TABLE bets ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION bets_settle_once() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  -- A bet is born OPEN: one inserted already won, lost or voided would skip the single transition entirely.
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS DISTINCT FROM 'pending' OR NEW.settled_at IS NOT NULL THEN
      RAISE EXCEPTION 'a bet must be created pending and unsettled (engine spec S13)'
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'bet % is already settled (%); settlement is a single transition (engine spec S13)', OLD.id, OLD.status
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    NEW.settled_at := now();
  ELSIF OLD.status <> 'pending' AND NEW.settled_at IS DISTINCT FROM OLD.settled_at THEN
    RAISE EXCEPTION 'settled_at of a settled bet cannot change' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS bets_settle_once ON bets;
CREATE TRIGGER bets_settle_once BEFORE INSERT OR UPDATE ON bets
  FOR EACH ROW EXECUTE FUNCTION bets_settle_once();

CREATE TABLE IF NOT EXISTS account_loss_ledger (
  wallet_address  VARCHAR(42) NOT NULL,
  epoch           TEXT        NOT NULL,
  cumulative_loss NUMERIC     NOT NULL DEFAULT 0 CHECK (cumulative_loss >= 0),  -- A
  a_bar           NUMERIC              CHECK (a_bar IS NULL OR a_bar > 0),      -- Ā, OPEN: no default chosen
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (wallet_address, epoch),
  CONSTRAINT account_loss_ledger_within_cap CHECK (a_bar IS NULL OR cumulative_loss <= a_bar)  -- A_T ≤ Ā
);

ALTER TABLE account_loss_ledger ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON account_loss_ledger FROM anon'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON account_loss_ledger FROM authenticated'; END IF;
END $$;
