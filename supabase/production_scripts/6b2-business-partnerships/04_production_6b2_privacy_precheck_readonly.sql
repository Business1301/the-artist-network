-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2 Privacy Hardening Precheck (READ-ONLY)
-- File:   supabase/production_scripts/6b2-business-partnerships/04_production_6b2_privacy_precheck_readonly.sql
-- Type:   READ-ONLY PRECHECK (Run BEFORE 20261202000100)
-- Target: PRODUCTION ONLY (jmwkvrghquqqsfwierpj)
-- ==============================================================================

SELECT '1a_target_version_present' AS check_section,
       '20261202000100' AS item_name,
       CASE WHEN EXISTS (
         SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261202000100'
       ) THEN 'ALREADY_PRESENT' ELSE 'NOT_YET_APPLIED' END AS detail

UNION ALL

SELECT '1b_prereq_20261202000000',
       '20261202000000',
       CASE WHEN EXISTS (
         SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261202000000'
       ) THEN 'PRESENT_OK' ELSE 'MISSING_PREREQUISITE' END AS detail

UNION ALL

SELECT '2_existing_business_consent_breakdown',
       COALESCE(bp.slug, bp.id::text) || ' (' || bp.business_name || ')',
       'status=' || bp.account_status
         || ' | visible_to_artists=' || bp.artist_directory_visible::text
         || ' | consented_at=' || COALESCE(bp.artist_directory_consented_at::text, '(null)')
         || ' | open_gigs=' || COALESCE((
              SELECT COUNT(*)::text
              FROM public.business_gigs g
              WHERE g.business_id = bp.id AND g.status = 'open' AND g.moderation_status = 'active'
            ), '0')
FROM public.business_profiles bp
JOIN public.profiles pr ON pr.id = bp.id AND pr.role = 'business'

UNION ALL

SELECT '3_preserved_applications_and_enquiries',
       'counts',
       json_build_object(
         'business_gigs_total', (SELECT COUNT(*) FROM public.business_gigs),
         'gig_applications_total', (SELECT COUNT(*) FROM public.business_gig_applications),
         'booking_enquiries_total', (SELECT COUNT(*) FROM public.booking_enquiries)
       )::text

ORDER BY 1, 2;
