-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2 Ledger & PostgREST Schema Reload
-- File:   supabase/production_scripts/6b2-business-partnerships/02_production_6b2_ledger_and_reload.sql
-- Type:   MIGRATION LEDGER RECORD (Run IMMEDIATELY AFTER 20261202000000 SQL)
-- Target: PRODUCTION (jmwkvrghquqqsfwierpj) — MANUAL SQL EDITOR EXECUTION ONLY
-- ==============================================================================

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261202000000', 'phase6b2_business_partnerships')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
