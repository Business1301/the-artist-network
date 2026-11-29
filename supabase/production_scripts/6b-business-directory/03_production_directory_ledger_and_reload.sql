-- ==============================================================================
-- THE ARTIST NETWORK — Artist Business Directory Ledger & PostgREST Reload
-- File:   supabase/production_scripts/6b-business-directory/03_production_directory_ledger_and_reload.sql
-- Type:   MIGRATION LEDGER RECORD (Run IMMEDIATELY AFTER 20261201120000 SQL)
-- Target: PRODUCTION (jmwkvrghquqqsfwierpj) — MANUAL SQL EDITOR EXECUTION ONLY
-- ==============================================================================

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261201120000', 'phase6b1_artist_business_directory')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
