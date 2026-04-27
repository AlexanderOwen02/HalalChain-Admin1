-- ============================================================
--  Migration 001: expire_old_certifications with audit trail
--  Safe to run multiple times (CREATE OR REPLACE).
-- ============================================================

-- Ensure 'approving' is a valid product_status value.
-- The state machine uses it as a guard during atomic approval.
DO $$ BEGIN
  ALTER TYPE product_status ADD VALUE IF NOT EXISTS 'approving';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Ensure 'product_resubmitted' exists in log_action.
DO $$ BEGIN
  ALTER TYPE log_action ADD VALUE IF NOT EXISTS 'product_resubmitted';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Replace expire_old_certifications to also insert audit-trail entries.
CREATE OR REPLACE FUNCTION expire_old_certifications()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  r RECORD;
BEGIN
  -- Deactivate certifications that have passed their expiry timestamp
  UPDATE certifications
     SET is_active = FALSE
   WHERE expired_at < NOW()
     AND is_active  = TRUE;

  -- For every product that had an active certification and is now
  -- cert-less, flip its status to 'expired' and write an audit entry.
  FOR r IN
    SELECT DISTINCT c.product_id, c.id AS certification_id
      FROM certifications c
     WHERE c.expired_at < NOW()
       AND EXISTS (
         SELECT 1 FROM products p
          WHERE p.id     = c.product_id
            AND p.status = 'active'
       )
  LOOP
    UPDATE products
       SET status     = 'expired',
           updated_at = NOW()
     WHERE id     = r.product_id
       AND status  = 'active';

    INSERT INTO verification_logs
      (product_id, certification_id, actor_id, action,
       prev_status, new_status, notes)
    VALUES
      (r.product_id, r.certification_id, NULL,
       'product_expired', 'active', 'expired',
       'Automatically expired by scheduled job');
  END LOOP;
END;
$$;

COMMENT ON FUNCTION expire_old_certifications() IS
  'Marks overdue certifications inactive, transitions product status to expired,
   and writes an audit entry in verification_logs for every affected product.
   Invoked by the scheduler service on a cron schedule; safe to run manually.';
