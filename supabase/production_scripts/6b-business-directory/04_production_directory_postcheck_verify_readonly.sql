-- ==============================================================================
-- THE ARTIST NETWORK — Artist Business Directory Post-Migration Check (READ-ONLY)
-- File:   supabase/production_scripts/6b-business-directory/04_production_directory_postcheck_verify_readonly.sql
-- Type:   READ-ONLY VERIFICATION (Run AFTER approved migration + ledger record)
-- Target: PRODUCTION ONLY (jmwkvrghquqqsfwierpj)
-- ==============================================================================

SELECT '0_migration_ledger' AS check_section,
       '20261201120000' AS item_name,
       COALESCE(
         (SELECT 'RECORDED (' || COALESCE(sm.name, '(unnamed)') || ')'
          FROM supabase_migrations.schema_migrations sm
          WHERE sm.version = '20261201120000'),
         'NOT_RECORDED'
       ) AS detail

UNION ALL

SELECT '1_business_profiles_columns',
       column_name::text,
       data_type::text || ' | default=' || COALESCE(column_default, '(none)')
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'business_profiles'
  AND column_name IN ('artist_directory_visible', 'artist_directory_consented_at')

UNION ALL

SELECT '2_business_profiles_grants',
       grantee::text,
       pg_catalog.string_agg(privilege_type::text, ', ' ORDER BY privilege_type::text)
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name = 'business_profiles'
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
GROUP BY grantee

UNION ALL

SELECT '3_business_profiles_policies',
       policyname::text,
       cmd::text || ' (' || pg_catalog.array_to_string(roles, ', ') || ')'
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename = 'business_profiles'

UNION ALL

SELECT '4_functions_secdef',
       proname::text,
       'owner=' || pg_catalog.pg_get_userbyid(proowner)::text
         || ' | secdef=' || prosecdef::text
         || ' | config=' || COALESCE(proconfig::text, '(none)')
FROM pg_catalog.pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname IN (
    'handle_new_user',
    'get_my_business_profile',
    'update_my_business_profile',
    'get_artist_business_directory',
    'get_artist_business_profile',
    'get_artist_business_directory_gigs'
  )

UNION ALL

SELECT '5_function_exec_grants',
       p.proname::text,
       'anon=' || pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')::text
         || ' | auth=' || pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')::text
FROM pg_catalog.pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN (
    'handle_new_user',
    'get_my_business_profile',
    'update_my_business_profile',
    'get_artist_business_directory',
    'get_artist_business_profile',
    'get_artist_business_directory_gigs'
  )

ORDER BY 1, 2;
