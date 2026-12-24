-- ==============================================================================
-- THE ARTIST NETWORK — Phase 7 (Gallery Upgrade): Google Drive Video Support
-- Migration: 20261224000000_phase7_portfolio_gdrive.sql
-- Purpose:   Extend public.portfolio_items.media_type CHECK constraint to allow
--            'gdrive' alongside existing ('image', 'youtube', 'audio', 'link').
-- Security:  Additive and idempotent. Does not alter RLS or existing records.
-- ==============================================================================

BEGIN;

DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  SELECT con.conname
  INTO v_constraint_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'portfolio_items'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%media_type%'
  LIMIT 1;

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.portfolio_items DROP CONSTRAINT %I', v_constraint_name);
  END IF;
END $$;

ALTER TABLE public.portfolio_items
  ADD CONSTRAINT portfolio_items_media_type_check
  CHECK (media_type IN ('image', 'youtube', 'gdrive', 'audio', 'link'));

COMMIT;
