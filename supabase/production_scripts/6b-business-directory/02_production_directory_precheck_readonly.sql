-- ==============================================================================
-- THE ARTIST NETWORK — Artist Business Directory Precheck (READ-ONLY)
-- File:   supabase/production_scripts/6b-business-directory/02_production_directory_precheck_readonly.sql
-- Type:   READ-ONLY PRE-MIGRATION CHECK
-- Target: PRODUCTION (jmwkvrghquqqsfwierpj) — Run BEFORE 20261201120000
-- ==============================================================================

SELECT '1a_target_version_present' AS check_section,
       '20261201120000' AS item_name,
       CASE WHEN EXISTS (
         SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261201120000'
       ) THEN 'ALREADY_PRESENT' ELSE 'NOT_YET_APPLIED' END AS detail

UNION ALL

SELECT '1b_existing_ledger_count',
       COALESCE(MAX(version), 'NONE'),
       'count=' || COUNT(*)::text
FROM supabase_migrations.schema_migrations

UNION ALL

SELECT '2_existing_handle_new_user',
       proname::text,
       'owner=' || pg_catalog.pg_get_userbyid(proowner)::text
         || ' | secdef=' || prosecdef::text
         || ' | config=' || COALESCE(proconfig::text, '(none)')
FROM pg_catalog.pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname = 'handle_new_user'

UNION ALL

SELECT '3_existing_business_profiles_summary',
       'counts',
       json_build_object(
         'total_business_profiles', COUNT(*),
         'active', COUNT(*) FILTER (WHERE account_status = 'active'),
         'suspended', COUNT(*) FILTER (WHERE account_status = 'suspended'),
         'missing_slug', COUNT(*) FILTER (WHERE slug IS NULL OR pg_catalog.btrim(slug) = '')
       )::text
FROM public.business_profiles

ORDER BY 1, 2;
