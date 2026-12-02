-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2.1 Verified Artist Access Postcheck (READ-ONLY)
-- File:   supabase/production_scripts/6b2-1-verified-artist-access/03_production_6b2_1_postcheck_verify_readonly.sql
-- Type:   READ-ONLY VERIFICATION (Run AFTER 20261202000200 + ledger)
-- ==============================================================================

SELECT '0_migration_ledger' AS check_section,
       '20261202000200' AS item_name,
       COALESCE(
         (SELECT 'RECORDED (' || COALESCE(sm.name, '(unnamed)') || ')'
          FROM supabase_migrations.schema_migrations sm
          WHERE sm.version = '20261202000200'),
         'NOT_RECORDED'
       ) AS detail

UNION ALL

SELECT '1_rls_enabled',
       c.relname::text,
       CASE WHEN c.relrowsecurity THEN 'RLS_ON' ELSE 'RLS_OFF_FAIL' END
FROM pg_catalog.pg_class c
WHERE c.relnamespace = 'public'::regnamespace
  AND c.relname IN ('business_profiles', 'business_gigs', 'business_gig_applications')

UNION ALL

SELECT '2_table_grants',
       tp.table_name::text || ' (' || tp.grantee::text || ')',
       string_agg(tp.privilege_type, ', ' ORDER BY tp.privilege_type)
FROM information_schema.table_privileges tp
WHERE tp.table_schema = 'public'
  AND tp.table_name IN ('business_profiles', 'business_gigs', 'business_gig_applications')
  AND tp.grantee IN ('PUBLIC', 'anon', 'authenticated')
GROUP BY tp.table_name, tp.grantee

UNION ALL

SELECT '3_rls_policies_artist_verified',
       pol.tablename::text || ' :: ' || pol.policyname::text,
       CASE
         WHEN pol.qual LIKE '%is_verified_published_artist%' THEN 'VERIFIED_ARTIST_GUARD_OK'
         ELSE 'MISSING_VERIFIED_ARTIST_GUARD'
       END
FROM pg_catalog.pg_policies pol
WHERE pol.schemaname = 'public'
  AND (
    (pol.tablename = 'business_gigs' AND pol.policyname = 'Artists can view open gigs from active businesses')
    OR
    (pol.tablename = 'business_gig_applications' AND pol.policyname = 'Artists can view their own gig applications')
  )

UNION ALL

SELECT '4_functions_secdef',
       p.proname::text,
       'owner=' || pg_catalog.pg_get_userbyid(p.proowner)::text
         || ' | secdef=' || p.prosecdef::text
         || ' | config=' || COALESCE(p.proconfig::text, '(none)')
         || ' | anon=' || pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')::text
         || ' | auth=' || pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')::text
FROM pg_catalog.pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN (
    'is_verified_published_artist',
    '_assert_verified_published_artist',
    'is_active_business_account',
    'is_artist_visible_business_account',
    'get_artist_business_directory',
    'get_artist_business_profile',
    'get_artist_business_directory_gigs',
    'get_artist_business_gigs',
    'get_artist_business_gig_detail',
    'get_artist_gig_applications',
    'submit_gig_application',
    'withdraw_gig_application'
  )

UNION ALL

SELECT '5_rpc_verified_artist_predicate',
       p.proname::text,
       CASE
         WHEN pg_catalog.pg_get_functiondef(p.oid) LIKE '%_assert_verified_published_artist%'
           OR pg_catalog.pg_get_functiondef(p.oid) LIKE '%is_verified_published_artist%'
         THEN 'ENFORCED_OK'
         ELSE 'MISSING_GUARD_FAIL'
       END
FROM pg_catalog.pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN (
    'is_active_business_account',
    'is_artist_visible_business_account',
    'get_artist_business_directory',
    'get_artist_business_profile',
    'get_artist_business_directory_gigs',
    'get_artist_business_gigs',
    'get_artist_business_gig_detail',
    'get_artist_gig_applications',
    'submit_gig_application',
    'withdraw_gig_application'
  )

UNION ALL

SELECT '6_preserved_data_unchanged',
       'counts',
       json_build_object(
         'eligible_verified_published_artists', (
           SELECT COUNT(*)
           FROM public.profiles p
           JOIN public.artist_profiles ap ON ap.id = p.id
           WHERE p.role = 'artist' AND ap.is_verified = true AND ap.profile_status = 'published'
         ),
         'artist_profiles_total', (SELECT COUNT(*) FROM public.artist_profiles),
         'business_profiles_total', (SELECT COUNT(*) FROM public.business_profiles),
         'business_gigs_total', (SELECT COUNT(*) FROM public.business_gigs),
         'gig_applications_total', (SELECT COUNT(*) FROM public.business_gig_applications),
         'booking_enquiries_total', (SELECT COUNT(*) FROM public.booking_enquiries)
       )::text

ORDER BY 1, 2;
