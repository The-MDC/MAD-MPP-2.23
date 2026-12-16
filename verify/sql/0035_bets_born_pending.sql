-- MAD Gambit — 0035: a bet must be inserted 'pending' (engine spec S13).
--
-- 0034 made a bet leave 'pending' exactly once, but its trigger fired BEFORE UPDATE only, so an INSERT straight to
-- 'won' skipped the single transition (2026-12-15 review). This replaces the function and re-creates the trigger as
-- BEFORE INSERT OR UPDATE. It ships as its own file because a database that already recorded 0034 in _migrations
-- would never re-run an edited 0034. The guard checks status only: it holds no balance model and names no currency.
-- Idempotent: safe to re-run. Mirrors verify/lib/market-engine/settlement.ts.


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
