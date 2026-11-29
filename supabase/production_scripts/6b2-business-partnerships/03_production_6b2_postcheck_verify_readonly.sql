-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2 Post-Migration Verification (READ-ONLY)
-- File:   supabase/production_scripts/6b2-business-partnerships/03_production_6b2_postcheck_verify_readonly.sql
-- Type:   READ-ONLY VERIFICATION (Run AFTER approved 20261202000000 + ledger)
-- Target: PRODUCTION ONLY (jmwkvrghquqqsfwierpj)
-- ==============================================================================

SELECT '0_migration_ledger' AS check_section,
       '20261202000000' AS item_name,
       COALESCE(
         (SELECT 'RECORDED (' || COALESCE(sm.name, '(unnamed)') || ')'
          FROM supabase_migrations.schema_migrations sm
          WHERE sm.version = '20261202000000'),
         'NOT_RECORDED'
       ) AS detail

UNION ALL

SELECT '1_rls_enabled',
       c.relname::text,
       CASE WHEN c.relrowsecurity THEN 'RLS_ON' ELSE 'RLS_OFF' END
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('business_profiles', 'business_verification_applications', 'admin_business_audit_logs', 'business_gigs')

UNION ALL

SELECT '2_table_grants',
       table_name || ' (' || grantee || ')',
       pg_catalog.string_agg(privilege_type::text, ', ' ORDER BY privilege_type::text)
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('business_profiles', 'business_verification_applications', 'admin_business_audit_logs', 'business_gigs')
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
GROUP BY table_name, grantee

UNION ALL

SELECT '3_partner_columns',
       column_name::text,
       data_type::text || ' | default=' || COALESCE(column_default, '(none)')
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'business_profiles'
  AND column_name IN (
    'partner_status',
    'partner_requested_at',
    'partner_request_note',
    'partner_opt_in',
    'partner_opt_in_at',
    'partner_public_directory_opt_in',
    'partner_public_directory_opt_in_at',
    'partner_decision_reason',
    'partner_revoked_at',
    'partner_reviewed_by',
    'partner_reviewed_at'
  )

UNION ALL

SELECT '4_functions_secdef',
       proname::text,
       'owner=' || pg_catalog.pg_get_userbyid(proowner)::text
         || ' | secdef=' || prosecdef::text
         || ' | config=' || COALESCE(proconfig::text, '(none)')
FROM pg_catalog.pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname IN (
    'is_admin',
    'is_effective_verified_business',
    'is_effective_partner_business',
    'is_artist_visible_business_account',
    'enforce_business_profile_protection',
    'request_business_partnership',
    'set_business_partnership_visibility',
    'set_my_artist_directory_visibility',
    'get_my_business_verification_applications',
    'submit_business_verification',
    'admin_get_businesses_for_moderation',
    'admin_get_business_verification_applications',
    'admin_moderate_business',
    'get_my_business_profile',
    'get_artist_business_directory',
    'get_artist_business_profile',
    'get_artist_business_directory_gigs',
    'get_artist_business_gigs',
    'get_artist_business_gig_detail',
    'get_artist_gig_applications',
    'get_business_posted_gigs'
  )

UNION ALL

SELECT '5_function_exec_grants',
       p.proname::text,
       'anon=' || pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')::text
         || ' | auth=' || pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')::text
FROM pg_catalog.pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN (
    'is_admin',
    'enforce_business_profile_protection',
    'request_business_partnership',
    'set_business_partnership_visibility',
    'set_my_artist_directory_visibility',
    'get_my_business_verification_applications',
    'submit_business_verification',
    'admin_get_businesses_for_moderation',
    'admin_get_business_verification_applications',
    'admin_moderate_business',
    'get_my_business_profile',
    'get_artist_business_directory',
    'get_artist_business_profile',
    'get_artist_business_directory_gigs',
    'get_artist_business_gigs',
    'get_artist_business_gig_detail',
    'get_artist_gig_applications',
    'get_business_posted_gigs'
  )

UNION ALL

SELECT '6_storage_bucket',
       b.id::text,
       'public=' || b.public::text
         || ' | limit=' || COALESCE(b.file_size_limit::text, '(none)')
         || ' | mimes=' || COALESCE(pg_catalog.cardinality(b.allowed_mime_types)::text, '0')
FROM storage.buckets b
WHERE b.id = 'business-verification-docs'

UNION ALL

SELECT '7_storage_policies',
       pol.policyname::text,
       pol.cmd::text || ' (' || COALESCE(pg_catalog.array_to_string(pol.roles, ','), '') || ')'
FROM pg_catalog.pg_policies pol
WHERE pol.schemaname = 'storage'
  AND pol.tablename = 'objects'
  AND pol.policyname IN ('biz_verif_insert_own_folder', 'biz_verif_select_own_or_admin')

ORDER BY 1, 2;
