-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2.1 Migration Ledger & PostgREST Schema Reload
-- File:   supabase/production_scripts/6b2-1-verified-artist-access/02_production_6b2_1_ledger_and_reload.sql
-- Order:  Step 3 of 4 (Run ONLY AFTER 20261202000200 succeeds cleanly)
-- ==============================================================================

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261202000200', 'phase6b2_1_verified_artist_access')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
