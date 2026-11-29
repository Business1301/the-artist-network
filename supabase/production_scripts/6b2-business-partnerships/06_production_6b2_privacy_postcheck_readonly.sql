-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2 Privacy Hardening Postcheck (READ-ONLY)
-- File:   supabase/production_scripts/6b2-business-partnerships/06_production_6b2_privacy_postcheck_readonly.sql
-- Type:   READ-ONLY VERIFICATION (Run AFTER 20261202000100 + ledger)
-- Target: PRODUCTION ONLY (jmwkvrghquqqsfwierpj)
-- ==============================================================================

SELECT '0_migration_ledger' AS check_section,
       '20261202000100' AS item_name,
       COALESCE(
         (SELECT 'RECORDED (' || COALESCE(sm.name, '(unnamed)') || ')'
          FROM supabase_migrations.schema_migrations sm
          WHERE sm.version = '20261202000100'),
         'NOT_RECORDED'
       ) AS detail

UNION ALL

SELECT '1_functions_secdef',
       p.proname::text,
       'owner=' || pg_catalog.pg_get_userbyid(p.proowner)::text
         || ' | secdef=' || p.prosecdef::text
         || ' | config=' || COALESCE(p.proconfig::text, '(none)')
         || ' | anon=' || pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')::text
         || ' | auth=' || pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')::text
FROM pg_catalog.pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN (
    'get_artist_business_gigs',
    'get_artist_business_gig_detail',
    'get_artist_gig_applications',
    'submit_gig_application'
  )

UNION ALL

SELECT '2_privacy_predicate_check',
       p.proname::text,
       CASE
         WHEN pg_catalog.pg_get_functiondef(p.oid) LIKE '%artist_directory_visible%' THEN 'ENFORCED_OK'
         ELSE 'MISSING_VISIBILITY_GUARD'
       END
FROM pg_catalog.pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN (
    'get_artist_business_gigs',
    'get_artist_business_gig_detail',
    'get_artist_gig_applications',
    'submit_gig_application'
  )

UNION ALL

SELECT '3_existing_business_consent_unchanged',
       'counts',
       json_build_object(
         'total_businesses', COUNT(*),
         'artist_directory_visible', COUNT(*) FILTER (WHERE artist_directory_visible = true)
       )::text
FROM public.business_profiles

ORDER BY 1, 2;
