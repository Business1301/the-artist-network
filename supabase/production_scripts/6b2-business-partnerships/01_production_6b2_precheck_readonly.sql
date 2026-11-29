-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2 Precheck (READ-ONLY)
-- File:   supabase/production_scripts/6b2-business-partnerships/01_production_6b2_precheck_readonly.sql
-- Type:   READ-ONLY PRE-MIGRATION CHECK
-- Target: PRODUCTION (jmwkvrghquqqsfwierpj) — Run BEFORE 20261202000000
-- ==============================================================================

SELECT '1a_target_version_present' AS check_section,
       '20261202000000' AS item_name,
       CASE WHEN EXISTS (
         SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261202000000'
       ) THEN 'ALREADY_PRESENT' ELSE 'NOT_YET_APPLIED' END AS detail

UNION ALL

SELECT '1b_prereq_20261201120000',
       '20261201120000',
       CASE WHEN EXISTS (
         SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261201120000'
       ) THEN 'PRESENT_OK' ELSE 'MISSING_PREREQUISITE' END AS detail

UNION ALL

SELECT '1c_existing_ledger_count',
       COALESCE(MAX(version), 'NONE'),
       'count=' || COUNT(*)::text
FROM supabase_migrations.schema_migrations

UNION ALL

SELECT '2_existing_business_profiles_state',
       'counts',
       json_build_object(
         'total_businesses', COUNT(*),
         'active', COUNT(*) FILTER (WHERE account_status = 'active'),
         'verified', COUNT(*) FILTER (WHERE is_verified = true AND verification_status = 'verified'),
         'is_partner_true', COUNT(*) FILTER (WHERE is_partner = true),
         'artist_directory_visible', COUNT(*) FILTER (WHERE artist_directory_visible = true)
       )::text
FROM public.business_profiles

UNION ALL

SELECT '3_storage_buckets_check',
       COALESCE(MAX(id), 'NO_6B2_BUCKET_YET'),
       'artist-media=' || COUNT(*) FILTER (WHERE id = 'artist-media')::text
         || ' | business-verification-docs=' || COUNT(*) FILTER (WHERE id = 'business-verification-docs')::text
FROM storage.buckets

ORDER BY 1, 2;
