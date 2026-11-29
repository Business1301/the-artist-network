-- ==============================================================================
-- THE ARTIST NETWORK — Artist-Only Business Directory Read-Only Audit
-- File:   supabase/production_scripts/6b-business-directory/01_production_business_directory_audit.sql
-- Type:   READ-ONLY DIAGNOSTIC (Zero writes)
-- Target: PRODUCTION (jmwkvrghquqqsfwierpj)
-- ==============================================================================

SELECT 'summary' AS section,
       'counts' AS item_name,
       json_build_object(
         'business_accounts_in_profiles', (SELECT COUNT(*) FROM public.profiles WHERE role = 'business'),
         'business_profiles_count', (SELECT COUNT(*) FROM public.business_profiles),
         'active_businesses', (SELECT COUNT(*) FROM public.business_profiles WHERE account_status = 'active'),
         'suspended_businesses', (SELECT COUNT(*) FROM public.business_profiles WHERE account_status = 'suspended'),
         'verified_businesses', (SELECT COUNT(*) FROM public.business_profiles WHERE is_verified = true AND verification_status = 'verified'),
         'artist_eligible_open_gigs', (
           SELECT COUNT(*)
           FROM public.business_gigs g
           JOIN public.business_profiles bp ON bp.id = g.business_id
           WHERE g.status = 'open' AND g.moderation_status = 'active'
             AND bp.account_status = 'active' AND g.application_deadline > pg_catalog.now()
         ),
         'businesses_with_active_open_gigs', (
           SELECT COUNT(DISTINCT g.business_id)
           FROM public.business_gigs g
           JOIN public.business_profiles bp ON bp.id = g.business_id
           WHERE g.status = 'open' AND g.moderation_status = 'active'
             AND bp.account_status = 'active' AND g.application_deadline > pg_catalog.now()
         )
       )::text AS detail

UNION ALL

SELECT 'business_profiles_policies',
       policyname::text AS item_name,
       cmd::text || ' (' || pg_catalog.array_to_string(roles, ', ') || ')' AS detail
FROM pg_catalog.pg_policies
WHERE schemaname = 'public' AND tablename = 'business_profiles'

ORDER BY 1, 2;
