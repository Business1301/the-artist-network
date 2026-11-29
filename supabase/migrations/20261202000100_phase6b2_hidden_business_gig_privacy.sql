-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2 Corrective Migration: Hidden Business Privacy
-- File:   supabase/migrations/20261202000100_phase6b2_hidden_business_gig_privacy.sql
-- Scope:  Ensures a Business with artist_directory_visible = false ("Visible to
--         Artists = OFF") cannot be identified through Artist gig discovery
--         (title, description, requirements, venue_location, or search), while
--         strictly preserving all existing applications and booking records.
--         Makes zero changes to business_profiles.artist_directory_visible or
--         existing Business account settings.
-- ==============================================================================

BEGIN;

-- 1. Omit gigs of hidden Businesses completely from Artist open gig discovery
CREATE OR REPLACE FUNCTION public.get_artist_business_gigs(
  p_category   TEXT DEFAULT NULL,
  p_city       TEXT DEFAULT NULL,
  p_date_from  DATE DEFAULT NULL,
  p_date_to    DATE DEFAULT NULL,
  p_min_budget NUMERIC DEFAULT NULL,
  p_max_budget NUMERIC DEFAULT NULL,
  p_query      TEXT DEFAULT NULL
)
RETURNS TABLE (
  id                     UUID,
  business_id            UUID,
  business_slug          TEXT,
  business_name          TEXT,
  business_verified      BOOLEAN,
  business_partnered     BOOLEAN,
  business_category      TEXT,
  title                  TEXT,
  artist_category        TEXT,
  description            TEXT,
  requirements           TEXT,
  event_date             DATE,
  event_start_time       TIME,
  event_end_time         TIME,
  city                   TEXT,
  venue_location         TEXT,
  compensation_type      TEXT,
  budget_min             NUMERIC,
  budget_max             NUMERIC,
  application_deadline   TIMESTAMPTZ,
  published_at           TIMESTAMPTZ,
  my_application_id      UUID,
  my_application_status  TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid  UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required: Please log in as an Artist to see business gigs.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'artist' THEN
    RAISE EXCEPTION 'Access Denied: Business Gigs are exclusively accessible to registered Artist accounts.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    g.id,
    g.business_id,
    bp.slug AS business_slug,
    bp.business_name,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS business_verified,
    public.is_effective_partner_business(bp.is_verified, bp.verification_status, bp.is_partner, bp.partner_status, bp.partner_opt_in, bp.account_status) AS business_partnered,
    bp.business_category,
    g.title,
    g.artist_category,
    g.description,
    g.requirements,
    g.event_date,
    g.event_start_time,
    g.event_end_time,
    g.city,
    g.venue_location,
    g.compensation_type,
    g.budget_min,
    g.budget_max,
    g.application_deadline,
    g.published_at,
    app.id AS my_application_id,
    app.status AS my_application_status
  FROM public.business_gigs AS g
  JOIN public.business_profiles AS bp
    ON bp.id = g.business_id
  JOIN public.profiles AS pr
    ON pr.id = bp.id
   AND pr.role = 'business'
  LEFT JOIN public.business_gig_applications AS app
    ON app.gig_id = g.id AND app.artist_id = v_uid
  WHERE g.status = 'open'
    AND g.moderation_status = 'active'
    AND bp.account_status = 'active'
    AND bp.artist_directory_visible = true
    AND g.application_deadline > pg_catalog.now()
    AND (p_category IS NULL OR pg_catalog.btrim(p_category) = '' OR g.artist_category = pg_catalog.btrim(p_category))
    AND (p_city IS NULL OR pg_catalog.btrim(p_city) = '' OR g.city ILIKE '%' || pg_catalog.btrim(p_city) || '%')
    AND (p_date_from IS NULL OR g.event_date >= p_date_from)
    AND (p_date_to IS NULL OR g.event_date <= p_date_to)
    AND (
      p_min_budget IS NULL
      OR g.compensation_type = 'negotiable'
      OR COALESCE(g.budget_max, g.budget_min, 0) >= p_min_budget
    )
    AND (
      p_max_budget IS NULL
      OR g.compensation_type = 'negotiable'
      OR COALESCE(g.budget_min, 0) <= p_max_budget
    )
    AND (
      p_query IS NULL
      OR pg_catalog.btrim(p_query) = ''
      OR g.title ILIKE '%' || pg_catalog.btrim(p_query) || '%'
      OR g.description ILIKE '%' || pg_catalog.btrim(p_query) || '%'
      OR g.venue_location ILIKE '%' || pg_catalog.btrim(p_query) || '%'
      OR bp.business_name ILIKE '%' || pg_catalog.btrim(p_query) || '%'
    )
  ORDER BY g.published_at DESC;
END;
$$;

ALTER FUNCTION public.get_artist_business_gigs(TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_business_gigs(TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_artist_business_gigs(TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, TEXT) TO authenticated;

-- 2. Block un-applied Artists from inspecting hidden-Business gigs directly;
--    preserve access for existing applicants while masking identifying free text.
CREATE OR REPLACE FUNCTION public.get_artist_business_gig_detail(p_gig_id UUID)
RETURNS TABLE (
  id                     UUID,
  business_id            UUID,
  business_slug          TEXT,
  business_name          TEXT,
  business_verified      BOOLEAN,
  business_partnered     BOOLEAN,
  business_category      TEXT,
  business_active        BOOLEAN,
  title                  TEXT,
  artist_category        TEXT,
  description            TEXT,
  requirements           TEXT,
  event_date             DATE,
  event_start_time       TIME,
  event_end_time         TIME,
  city                   TEXT,
  venue_location         TEXT,
  compensation_type      TEXT,
  budget_min             NUMERIC,
  budget_max             NUMERIC,
  application_deadline   TIMESTAMPTZ,
  status                 TEXT,
  published_at           TIMESTAMPTZ,
  my_application_id      UUID,
  my_application_status  TEXT,
  my_pitch_message       TEXT,
  my_proposed_fee        NUMERIC,
  my_business_feedback   TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid  UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required: Please log in as an Artist to see business gigs.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'artist' THEN
    RAISE EXCEPTION 'Access Denied: Business Gigs are exclusively accessible to registered Artist accounts.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    g.id,
    CASE WHEN bp.artist_directory_visible = true THEN g.business_id ELSE NULL END AS business_id,
    CASE WHEN bp.artist_directory_visible = true THEN bp.slug ELSE NULL END AS business_slug,
    CASE WHEN bp.artist_directory_visible = true THEN bp.business_name ELSE 'Registered Business (Hidden Profile)' END AS business_name,
    CASE
      WHEN bp.artist_directory_visible = true
      THEN public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status)
      ELSE false
    END AS business_verified,
    CASE
      WHEN bp.artist_directory_visible = true
      THEN public.is_effective_partner_business(bp.is_verified, bp.verification_status, bp.is_partner, bp.partner_status, bp.partner_opt_in, bp.account_status)
      ELSE false
    END AS business_partnered,
    CASE WHEN bp.artist_directory_visible = true THEN bp.business_category ELSE 'general_business' END AS business_category,
    (bp.account_status = 'active') AS business_active,
    CASE WHEN bp.artist_directory_visible = true THEN g.title ELSE 'Private Business Opportunity' END AS title,
    g.artist_category,
    CASE
      WHEN bp.artist_directory_visible = true THEN g.description
      ELSE 'This Business currently has Visible to Artists turned OFF. Your existing application record remains preserved.'
    END AS description,
    CASE WHEN bp.artist_directory_visible = true THEN g.requirements ELSE NULL END AS requirements,
    g.event_date,
    g.event_start_time,
    g.event_end_time,
    g.city,
    CASE WHEN bp.artist_directory_visible = true THEN g.venue_location ELSE '' END AS venue_location,
    g.compensation_type,
    g.budget_min,
    g.budget_max,
    g.application_deadline,
    g.status,
    g.published_at,
    app.id AS my_application_id,
    app.status AS my_application_status,
    app.pitch_message AS my_pitch_message,
    app.proposed_fee AS my_proposed_fee,
    app.business_feedback AS my_business_feedback
  FROM public.business_gigs AS g
  JOIN public.business_profiles AS bp
    ON bp.id = g.business_id
  LEFT JOIN public.business_gig_applications AS app
    ON app.gig_id = g.id AND app.artist_id = v_uid
  WHERE g.id = p_gig_id
    AND g.moderation_status = 'active'
    AND (
      (g.status = 'open' AND bp.account_status = 'active' AND bp.artist_directory_visible = true)
      OR app.id IS NOT NULL
    );
END;
$$;

ALTER FUNCTION public.get_artist_business_gig_detail(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_business_gig_detail(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_artist_business_gig_detail(UUID) TO authenticated;

-- 3. Preserve Artist's existing applications while masking identifying title/venue when Business is OFF
CREATE OR REPLACE FUNCTION public.get_artist_gig_applications()
RETURNS TABLE (
  application_id        UUID,
  gig_id                UUID,
  gig_title             TEXT,
  artist_category       TEXT,
  event_date            DATE,
  event_start_time      TIME,
  event_end_time        TIME,
  city                  TEXT,
  venue_location        TEXT,
  compensation_type     TEXT,
  budget_min            NUMERIC,
  budget_max            NUMERIC,
  application_deadline  TIMESTAMPTZ,
  gig_status            TEXT,
  gig_moderation_status TEXT,
  business_slug         TEXT,
  business_name         TEXT,
  business_verified     BOOLEAN,
  business_partnered    BOOLEAN,
  business_suspended    BOOLEAN,
  pitch_message         TEXT,
  proposed_fee          NUMERIC,
  application_status    TEXT,
  business_feedback     TEXT,
  reviewed_at           TIMESTAMPTZ,
  applied_at            TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_artist_id UUID := auth.uid();
  v_role      TEXT;
BEGIN
  IF v_artist_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_artist_id;
  IF v_role IS DISTINCT FROM 'artist' THEN
    RAISE EXCEPTION 'Access Denied: Only artist accounts can view their gig applications.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    app.id AS application_id,
    g.id AS gig_id,
    CASE
      WHEN g.moderation_status = 'removed' THEN 'Removed Business Listing'
      WHEN bp.artist_directory_visible = true THEN g.title
      ELSE 'Private Business Opportunity'
    END AS gig_title,
    g.artist_category,
    g.event_date,
    g.event_start_time,
    g.event_end_time,
    g.city,
    CASE
      WHEN g.moderation_status = 'removed' OR bp.artist_directory_visible IS DISTINCT FROM true THEN ''
      ELSE g.venue_location
    END AS venue_location,
    g.compensation_type,
    g.budget_min,
    g.budget_max,
    g.application_deadline,
    g.status AS gig_status,
    g.moderation_status AS gig_moderation_status,
    CASE WHEN g.moderation_status = 'active' AND bp.artist_directory_visible = true THEN bp.slug ELSE NULL END AS business_slug,
    CASE
      WHEN g.moderation_status = 'removed' THEN 'Removed Listing'
      WHEN bp.artist_directory_visible = true THEN bp.business_name
      ELSE 'Registered Business (Hidden Profile)'
    END AS business_name,
    CASE
      WHEN g.moderation_status = 'active' AND bp.artist_directory_visible = true
      THEN public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status)
      ELSE false
    END AS business_verified,
    CASE
      WHEN g.moderation_status = 'active' AND bp.artist_directory_visible = true
      THEN public.is_effective_partner_business(bp.is_verified, bp.verification_status, bp.is_partner, bp.partner_status, bp.partner_opt_in, bp.account_status)
      ELSE false
    END AS business_partnered,
    (bp.account_status = 'suspended') AS business_suspended,
    app.pitch_message,
    app.proposed_fee,
    app.status AS application_status,
    app.business_feedback,
    app.reviewed_at,
    app.created_at AS applied_at
  FROM public.business_gig_applications AS app
  JOIN public.business_gigs AS g
    ON g.id = app.gig_id
  JOIN public.business_profiles AS bp
    ON bp.id = g.business_id
  WHERE app.artist_id = v_artist_id
  ORDER BY app.created_at DESC;
END;
$$;

ALTER FUNCTION public.get_artist_gig_applications() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_gig_applications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_artist_gig_applications() TO authenticated;

-- 4. Block new applications against hidden-Business gigs via cached gig IDs
CREATE OR REPLACE FUNCTION public.submit_gig_application(
  p_gig_id        UUID,
  p_pitch_message TEXT,
  p_proposed_fee  NUMERIC DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_artist_id       UUID := auth.uid();
  v_role            TEXT;
  v_profile_status  TEXT;
  v_gig             RECORD;
  v_biz_status      TEXT;
  v_biz_visible     BOOLEAN;
  v_trimmed_pitch   TEXT;
  v_active_count    INTEGER;
  v_hourly_count    INTEGER;
  v_app_id          UUID;
BEGIN
  IF v_artist_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to apply for a gig.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_artist_id;
  IF v_role IS DISTINCT FROM 'artist' THEN
    RAISE EXCEPTION 'Access Denied: Only Artist accounts can apply to Business Gigs.' USING ERRCODE = '42501';
  END IF;

  SELECT ap.profile_status INTO v_profile_status
  FROM public.artist_profiles AS ap
  WHERE ap.id = v_artist_id;

  IF v_profile_status IS NULL OR v_profile_status IN ('draft', 'rejected') THEN
    RAISE EXCEPTION 'Profile Incomplete: Complete and publish your Artist Profile before applying to gigs.' USING ERRCODE = '23514';
  END IF;
  IF v_profile_status = 'suspended' THEN
    RAISE EXCEPTION 'Account Suspended: Suspended artist profiles cannot apply for gigs.' USING ERRCODE = '42501';
  END IF;
  IF v_profile_status <> 'published' THEN
    RAISE EXCEPTION 'Profile Unavailable: Your artist profile must be published to submit applications.' USING ERRCODE = '23514';
  END IF;

  v_trimmed_pitch := pg_catalog.btrim(COALESCE(p_pitch_message, ''));
  IF pg_catalog.char_length(v_trimmed_pitch) < 15 OR pg_catalog.char_length(v_trimmed_pitch) > 2000 THEN
    RAISE EXCEPTION 'Invalid Pitch: Application message must be between 15 and 2000 characters.' USING ERRCODE = '23514';
  END IF;

  IF p_proposed_fee IS NOT NULL AND (p_proposed_fee < 0 OR p_proposed_fee > 100000000) THEN
    RAISE EXCEPTION 'Invalid Proposed Fee: Proposed fee must be a realistic non-negative amount in INR.' USING ERRCODE = '23514';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('tan_gig_app_artist:' || v_artist_id::text)::bigint);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('tan_gig_app_pair:' || p_gig_id::text || ':' || v_artist_id::text)::bigint);

  SELECT g.* INTO v_gig
  FROM public.business_gigs AS g
  WHERE g.id = p_gig_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Gig Not Found: The specified business gig does not exist.' USING ERRCODE = 'P0002';
  END IF;

  SELECT bp.account_status, bp.artist_directory_visible
  INTO v_biz_status, v_biz_visible
  FROM public.business_profiles AS bp
  WHERE bp.id = v_gig.business_id;

  IF v_biz_status = 'suspended'
     OR v_biz_visible IS DISTINCT FROM true
     OR v_gig.moderation_status <> 'active' THEN
    RAISE EXCEPTION 'Gig Unavailable: This business opportunity is currently unavailable.' USING ERRCODE = '23514';
  END IF;

  IF v_gig.business_id = v_artist_id THEN
    RAISE EXCEPTION 'Invalid Target: Cannot apply to your own gig.' USING ERRCODE = '23514';
  END IF;

  IF v_gig.status <> 'open' THEN
    RAISE EXCEPTION 'Gig Closed: This gig is no longer accepting applications.' USING ERRCODE = '23514';
  END IF;

  IF v_gig.application_deadline <= pg_catalog.now() THEN
    RAISE EXCEPTION 'Deadline Passed: The application deadline for this gig has expired.' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.business_gig_applications
    WHERE gig_id = p_gig_id AND artist_id = v_artist_id
  ) THEN
    RAISE EXCEPTION 'Duplicate Application: You have already applied to this gig.' USING ERRCODE = '23505';
  END IF;

  SELECT COUNT(*) INTO v_active_count
  FROM public.business_gig_applications
  WHERE artist_id = v_artist_id AND status IN ('submitted', 'shortlisted');

  IF v_active_count >= 25 THEN
    RAISE EXCEPTION 'Application Limit Reached: Maximum 25 active applications allowed at once.' USING ERRCODE = '23514';
  END IF;

  SELECT COUNT(*) INTO v_hourly_count
  FROM public.business_gig_applications
  WHERE artist_id = v_artist_id AND created_at >= pg_catalog.now() - INTERVAL '1 hour';

  IF v_hourly_count >= 10 THEN
    RAISE EXCEPTION 'Rate Limit Exceeded: You can submit at most 10 gig applications per hour.' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.business_gig_applications (
    gig_id,
    artist_id,
    pitch_message,
    proposed_fee,
    status
  ) VALUES (
    p_gig_id,
    v_artist_id,
    v_trimmed_pitch,
    p_proposed_fee,
    'submitted'
  )
  RETURNING id INTO v_app_id;

  RETURN v_app_id;
END;
$$;

ALTER FUNCTION public.submit_gig_application(UUID, TEXT, NUMERIC) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.submit_gig_application(UUID, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_gig_application(UUID, TEXT, NUMERIC) TO authenticated;

COMMIT;
