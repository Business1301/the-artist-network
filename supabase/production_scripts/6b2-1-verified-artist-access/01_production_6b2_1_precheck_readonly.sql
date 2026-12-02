-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2.1 Verified Artist Access Precheck (READ-ONLY)
-- File:   supabase/production_scripts/6b2-1-verified-artist-access/01_production_6b2_1_precheck_readonly.sql
-- Type:   READ-ONLY PRECHECK (Run BEFORE 20261202000200)
-- Target: PRODUCTION (jmwkvrghquqqsfwierpj) — Zero modifications
-- ==============================================================================

SELECT '1a_target_version_present' AS check_section,
       '20261202000200' AS item_name,
       CASE WHEN EXISTS (
         SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261202000200'
       ) THEN 'ALREADY_PRESENT' ELSE 'NOT_YET_APPLIED' END AS detail

UNION ALL

SELECT '1b_prereq_20261202000100',
       '20261202000100',
       CASE WHEN EXISTS (
         SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261202000100'
       ) THEN 'PRESENT_OK' ELSE 'MISSING_PREREQUISITE' END AS detail

UNION ALL

SELECT '2_artist_account_counts',
       'summary',
       json_build_object(
         'profiles_role_artist_total', (SELECT COUNT(*) FROM public.profiles WHERE role = 'artist'),
         'artist_profiles_total', (SELECT COUNT(*) FROM public.artist_profiles),
         'artist_accounts_without_profile', (
           SELECT COUNT(*)
           FROM public.profiles p
           LEFT JOIN public.artist_profiles ap ON ap.id = p.id
           WHERE p.role = 'artist' AND ap.id IS NULL
         ),
         'eligible_verified_published_artists', (
           SELECT COUNT(*)
           FROM public.profiles p
           JOIN public.artist_profiles ap ON ap.id = p.id
           WHERE p.role = 'artist'
             AND ap.is_verified = true
             AND ap.profile_status = 'published'
         ),
         'published_but_unverified_artists', (
           SELECT COUNT(*)
           FROM public.profiles p
           JOIN public.artist_profiles ap ON ap.id = p.id
           WHERE p.role = 'artist'
             AND ap.profile_status = 'published'
             AND ap.is_verified = false
         ),
         'draft_artists', (
           SELECT COUNT(*) FROM public.artist_profiles WHERE profile_status = 'draft'
         ),
         'pending_review_artists', (
           SELECT COUNT(*) FROM public.artist_profiles WHERE profile_status = 'pending_review'
         ),
         'rejected_artists', (
           SELECT COUNT(*) FROM public.artist_profiles WHERE profile_status = 'rejected'
         ),
         'suspended_artists', (
           SELECT COUNT(*) FROM public.artist_profiles WHERE profile_status = 'suspended'
         )
       )::text

UNION ALL

SELECT '3_preserved_data_counts',
       'counts',
       json_build_object(
         'business_profiles_total', (SELECT COUNT(*) FROM public.business_profiles),
         'business_gigs_total', (SELECT COUNT(*) FROM public.business_gigs),
         'gig_applications_total', (SELECT COUNT(*) FROM public.business_gig_applications),
         'gig_applications_by_currently_unverified_artists', (
           SELECT COUNT(*)
           FROM public.business_gig_applications a
           LEFT JOIN public.artist_profiles ap ON ap.id = a.artist_id
           WHERE ap.id IS NULL OR ap.is_verified IS DISTINCT FROM true OR ap.profile_status IS DISTINCT FROM 'published'
         ),
         'booking_enquiries_total', (SELECT COUNT(*) FROM public.booking_enquiries),
         'admin_audit_logs_total', (SELECT COUNT(*) FROM public.admin_audit_logs),
         'admin_business_audit_logs_total', (SELECT COUNT(*) FROM public.admin_business_audit_logs)
       )::text

ORDER BY 1, 2;
