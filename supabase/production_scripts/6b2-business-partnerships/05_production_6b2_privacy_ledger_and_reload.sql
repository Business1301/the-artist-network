-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2 Privacy Hardening Ledger & Schema Reload
-- File:   supabase/production_scripts/6b2-business-partnerships/05_production_6b2_privacy_ledger_and_reload.sql
-- Type:   MIGRATION LEDGER RECORD (Run IMMEDIATELY AFTER 20261202000100 SQL)
-- Target: PRODUCTION (jmwkvrghquqqsfwierpj) — MANUAL SQL EDITOR EXECUTION ONLY
-- ==============================================================================

BEGIN;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261202000100', 'phase6b2_hidden_business_gig_privacy')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
