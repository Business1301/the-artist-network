-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2.1: Verified Artist Access Control
-- File:   supabase/migrations/20261202000200_phase6b2_1_verified_artist_access.sql
-- Scope:  Enforces that ONLY admin-verified, published, active Artists
--         (auth.uid() IS NOT NULL AND profiles.role = 'artist' AND
--          artist_profiles.is_verified = true AND
--          artist_profiles.profile_status = 'published' AND
--          artist_profiles.profile_status NOT IN ('suspended', 'rejected'))
--         can discover Businesses, view Business profiles/gigs, view Business
--         gig applications, or apply/withdraw gig applications.
-- Safety: Strictly additive & idempotent. Preserves all existing artist_profiles,
--         business_profiles, business_gigs, business_gig_applications,
--         booking_enquiries, verification decisions, partnerships, and audit logs.
--         Does NOT change any existing Artist's is_verified or profile_status.
-- ==============================================================================

BEGIN;

-- Helpful covering index for artist moderation & eligibility lookups
CREATE INDEX IF NOT EXISTS idx_artist_profiles_status_verified
  ON public.artist_profiles (profile_status, is_verified);

-- Ensure least-privilege grants remain strictly SELECT-only for authenticated
ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_gigs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_gig_applications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.business_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.business_profiles TO authenticated;

REVOKE ALL ON TABLE public.business_gigs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.business_gigs TO authenticated;

REVOKE ALL ON TABLE public.business_gig_applications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.business_gig_applications TO authenticated;

-- ==============================================================================
-- 1. Single Authoritative Verified-Artist Eligibility Rule
--    All 5 conditions enforced consistently across RLS and RPCs:
--      1. Authenticated user (auth.uid() IS NOT NULL)
--      2. public.profiles.role = 'artist'
--      3. public.artist_profiles.is_verified = true
--      4. public.artist_profiles.profile_status = 'published'
--      5. Not suspended or rejected
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_verified_published_artist()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM public.profiles AS p
       JOIN public.artist_profiles AS ap
         ON ap.id = p.id
       WHERE p.id = (SELECT auth.uid())
         AND p.role = 'artist'
         AND ap.is_verified = true
         AND ap.profile_status = 'published'
         AND ap.profile_status NOT IN ('suspended', 'rejected')
     );
$$;

ALTER FUNCTION public.is_verified_published_artist() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_verified_published_artist() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_verified_published_artist() TO authenticated;

CREATE OR REPLACE FUNCTION public._assert_verified_published_artist(
  p_scope TEXT DEFAULT 'Business opportunities'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_uid            UUID := auth.uid();
  v_role           TEXT;
  v_profile_status TEXT;
  v_is_verified    BOOLEAN;
  v_scope          TEXT := COALESCE(NULLIF(pg_catalog.btrim(p_scope), ''), 'Business opportunities');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required: Please log in as a verified Artist to access %.', v_scope
      USING ERRCODE = '42501';
  END IF;

  SELECT p.role
  INTO v_role
  FROM public.profiles AS p
  WHERE p.id = v_uid;

  IF v_role IS DISTINCT FROM 'artist' THEN
    RAISE EXCEPTION 'Access Denied: % are exclusively accessible to verified Artist accounts.', v_scope
      USING ERRCODE = '42501';
  END IF;

  SELECT ap.profile_status, ap.is_verified
  INTO v_profile_status, v_is_verified
  FROM public.artist_profiles AS ap
  WHERE ap.id = v_uid;

  IF v_profile_status = 'suspended' THEN
    RAISE EXCEPTION 'Account Suspended: Suspended artist profiles cannot access Business opportunities or discover Businesses.'
      USING ERRCODE = '42501';
  END IF;

  IF v_profile_status IS DISTINCT FROM 'published'
     OR COALESCE(v_is_verified, false) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Artist Verification Required: Only verified Artists can access Business opportunities and discover Businesses on The Artist Network.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_uid;
END;
$$;

ALTER FUNCTION public._assert_verified_published_artist(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._assert_verified_published_artist(TEXT) FROM PUBLIC, anon, authenticated;

-- ==============================================================================
-- 2. Update RLS Helper Predicates & Direct Table SELECT Policies
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_active_business_account(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
BEGIN
  IF p_business_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF NOT public.is_verified_published_artist() THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.business_profiles AS bp
    WHERE bp.id = p_business_id
      AND bp.account_status = 'active'
  );
END;
$$;

ALTER FUNCTION public.is_active_business_account(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_active_business_account(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_business_account(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_artist_visible_business_account(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
BEGIN
  IF p_business_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF NOT public.is_verified_published_artist() THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.business_profiles AS bp
    WHERE bp.id = p_business_id
      AND bp.account_status = 'active'
      AND bp.artist_directory_visible = true
  );
END;
$$;

ALTER FUNCTION public.is_artist_visible_business_account(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_artist_visible_business_account(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_artist_visible_business_account(UUID) TO authenticated;

DROP POLICY IF EXISTS "Artists can view open gigs from active businesses" ON public.business_gigs;
CREATE POLICY "Artists can view open gigs from active businesses"
  ON public.business_gigs
  FOR SELECT
  TO authenticated
  USING (
    public.is_verified_published_artist()
    AND status = 'open'
    AND moderation_status = 'active'
    AND public.is_artist_visible_business_account(business_id)
  );

DROP POLICY IF EXISTS "Artists can view their own gig applications" ON public.business_gig_applications;
CREATE POLICY "Artists can view their own gig applications"
  ON public.business_gig_applications
  FOR SELECT
  TO authenticated
  USING (
    public.is_verified_published_artist()
    AND artist_id = (SELECT auth.uid())
  );

-- ==============================================================================
-- 3. Enforce Verified, Published Artist Access Across All Discovery & Gig RPCs
--    (Preserves all Phase 6B-2 badges, hidden-Business privacy & historical data)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_artist_business_directory(
  p_search        TEXT    DEFAULT NULL,
  p_category      TEXT    DEFAULT NULL,
  p_city          TEXT    DEFAULT NULL,
  p_has_open_gigs BOOLEAN DEFAULT NULL,
  p_limit         INTEGER DEFAULT 50,
  p_offset        INTEGER DEFAULT 0
)
RETURNS TABLE (
  id                UUID,
  slug              TEXT,
  business_name     TEXT,
  business_category TEXT,
  city              TEXT,
  state             TEXT,
  public_locality   TEXT,
  description       TEXT,
  logo_url          TEXT,
  website_url       TEXT,
  instagram_url     TEXT,
  is_verified       BOOLEAN,
  is_partner        BOOLEAN,
  open_gig_count    BIGINT,
  next_gig_date     DATE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := public._assert_verified_published_artist('the Business Directory');

  p_limit  := GREATEST(1, LEAST(COALESCE(p_limit, 50), 100));
  p_offset := GREATEST(0, COALESCE(p_offset, 0));

  RETURN QUERY
  SELECT
    bp.id,
    bp.slug,
    bp.business_name,
    bp.business_category,
    bp.city,
    bp.state,
    bp.public_locality,
    bp.description,
    bp.logo_url,
    bp.website_url,
    bp.instagram_url,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS is_verified,
    public.is_effective_partner_business(
      bp.is_verified,
      bp.verification_status,
      bp.is_partner,
      bp.partner_status,
      bp.partner_opt_in,
      bp.account_status
    ) AS is_partner,
    COALESCE((
      SELECT COUNT(*)
      FROM public.business_gigs AS bg
      WHERE bg.business_id = bp.id
        AND bg.status = 'open'
        AND bg.moderation_status = 'active'
        AND bg.application_deadline > pg_catalog.now()
    ), 0)::BIGINT AS open_gig_count,
    (
      SELECT MIN(bg2.event_date)
      FROM public.business_gigs AS bg2
      WHERE bg2.business_id = bp.id
        AND bg2.status = 'open'
        AND bg2.moderation_status = 'active'
        AND bg2.application_deadline > pg_catalog.now()
        AND bg2.event_date >= (pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date
    )::DATE AS next_gig_date
  FROM public.business_profiles AS bp
  JOIN public.profiles AS pr
    ON pr.id = bp.id
   AND pr.role = 'business'
  WHERE bp.account_status = 'active'
    AND bp.artist_directory_visible = true
    AND bp.slug IS NOT NULL
    AND pg_catalog.btrim(bp.business_name) <> ''
    AND (
      p_search IS NULL
      OR pg_catalog.btrim(p_search) = ''
      OR pg_catalog.strpos(
           pg_catalog.lower(bp.business_name),
           pg_catalog.lower(pg_catalog.btrim(p_search))
         ) > 0
    )
    AND (
      p_category IS NULL
      OR pg_catalog.btrim(p_category) = ''
      OR bp.business_category = pg_catalog.btrim(p_category)
    )
    AND (
      p_city IS NULL
      OR pg_catalog.btrim(p_city) = ''
      OR (
        bp.city IS NOT NULL
        AND pg_catalog.strpos(
          pg_catalog.lower(bp.city),
          pg_catalog.lower(pg_catalog.btrim(p_city))
        ) > 0
      )
    )
    AND (
      p_has_open_gigs IS NULL
      OR p_has_open_gigs = false
      OR EXISTS (
        SELECT 1
        FROM public.business_gigs AS bg3
        WHERE bg3.business_id = bp.id
          AND bg3.status = 'open'
          AND bg3.moderation_status = 'active'
          AND bg3.application_deadline > pg_catalog.now()
      )
    )
  ORDER BY
    (EXISTS (
      SELECT 1
      FROM public.business_gigs AS bg4
      WHERE bg4.business_id = bp.id
        AND bg4.status = 'open'
        AND bg4.moderation_status = 'active'
        AND bg4.application_deadline > pg_catalog.now()
    )) DESC,
    public.is_effective_partner_business(
      bp.is_verified,
      bp.verification_status,
      bp.is_partner,
      bp.partner_status,
      bp.partner_opt_in,
      bp.account_status
    ) DESC,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) DESC,
    bp.business_name ASC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;

ALTER FUNCTION public.get_artist_business_directory(TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_business_directory(TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_artist_business_directory(TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_artist_business_profile(p_slug TEXT)
RETURNS TABLE (
  id                UUID,
  slug              TEXT,
  business_name     TEXT,
  business_category TEXT,
  city              TEXT,
  state             TEXT,
  public_locality   TEXT,
  description       TEXT,
  logo_url          TEXT,
  cover_image_url   TEXT,
  website_url       TEXT,
  instagram_url     TEXT,
  is_verified       BOOLEAN,
  is_partner        BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_uid  UUID;
  v_slug TEXT := pg_catalog.btrim(COALESCE(p_slug, ''));
BEGIN
  v_uid := public._assert_verified_published_artist('Business profiles');

  IF v_slug = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    bp.id,
    bp.slug,
    bp.business_name,
    bp.business_category,
    bp.city,
    bp.state,
    bp.public_locality,
    bp.description,
    bp.logo_url,
    bp.cover_image_url,
    bp.website_url,
    bp.instagram_url,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS is_verified,
    public.is_effective_partner_business(
      bp.is_verified,
      bp.verification_status,
      bp.is_partner,
      bp.partner_status,
      bp.partner_opt_in,
      bp.account_status
    ) AS is_partner
  FROM public.business_profiles AS bp
  JOIN public.profiles AS pr
    ON pr.id = bp.id
   AND pr.role = 'business'
  WHERE bp.slug = v_slug
    AND bp.account_status = 'active'
    AND bp.artist_directory_visible = true
    AND pg_catalog.btrim(bp.business_name) <> '';
END;
$$;

ALTER FUNCTION public.get_artist_business_profile(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_business_profile(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_artist_business_profile(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_artist_business_directory_gigs(p_business_id UUID)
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
STABLE
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := public._assert_verified_published_artist('Business Gigs');

  IF p_business_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    g.id,
    g.business_id,
    bp.slug AS business_slug,
    bp.business_name,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS business_verified,
    public.is_effective_partner_business(
      bp.is_verified,
      bp.verification_status,
      bp.is_partner,
      bp.partner_status,
      bp.partner_opt_in,
      bp.account_status
    ) AS business_partnered,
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
  WHERE g.business_id = p_business_id
    AND g.status = 'open'
    AND g.moderation_status = 'active'
    AND g.application_deadline > pg_catalog.now()
    AND bp.account_status = 'active'
    AND bp.artist_directory_visible = true
  ORDER BY g.published_at DESC;
END;
$$;

ALTER FUNCTION public.get_artist_business_directory_gigs(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_business_directory_gigs(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_artist_business_directory_gigs(UUID) TO authenticated;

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
  v_uid UUID;
BEGIN
  v_uid := public._assert_verified_published_artist('Business Gigs');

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
  v_uid UUID;
BEGIN
  v_uid := public._assert_verified_published_artist('Business Gig details');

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
  v_artist_id UUID;
BEGIN
  -- Unverified / unpublished / rejected / suspended Artists cannot access private
  -- Business info via historical application records; rows remain safely preserved.
  v_artist_id := public._assert_verified_published_artist('Business gig applications');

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
  v_artist_id       UUID;
  v_profile_status  TEXT;
  v_is_verified     BOOLEAN;
  v_gig             RECORD;
  v_biz_status      TEXT;
  v_biz_visible     BOOLEAN;
  v_trimmed_pitch   TEXT;
  v_active_count    INTEGER;
  v_hourly_count    INTEGER;
  v_app_id          UUID;
BEGIN
  v_artist_id := public._assert_verified_published_artist('Business Gig applications');

  v_trimmed_pitch := pg_catalog.btrim(COALESCE(p_pitch_message, ''));
  IF pg_catalog.char_length(v_trimmed_pitch) < 15 OR pg_catalog.char_length(v_trimmed_pitch) > 2000 THEN
    RAISE EXCEPTION 'Invalid Pitch: Application message must be between 15 and 2000 characters.' USING ERRCODE = '23514';
  END IF;

  IF p_proposed_fee IS NOT NULL AND (p_proposed_fee < 0 OR p_proposed_fee > 100000000) THEN
    RAISE EXCEPTION 'Invalid Proposed Fee: Proposed fee must be a realistic non-negative amount in INR.' USING ERRCODE = '23514';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('tan_gig_app_artist:' || v_artist_id::text)::bigint);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('tan_gig_app_pair:' || p_gig_id::text || ':' || v_artist_id::text)::bigint);

  -- Re-read artist_profiles under lock to prevent concurrent revocation race
  SELECT ap.profile_status, ap.is_verified
  INTO v_profile_status, v_is_verified
  FROM public.artist_profiles AS ap
  WHERE ap.id = v_artist_id
  FOR SHARE;

  IF v_profile_status IS DISTINCT FROM 'published'
     OR COALESCE(v_is_verified, false) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Artist Verification Required: Only verified Artists can access Business opportunities and discover Businesses on The Artist Network.'
      USING ERRCODE = '42501';
  END IF;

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

CREATE OR REPLACE FUNCTION public.withdraw_gig_application(p_application_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_artist_id UUID;
  v_app       RECORD;
BEGIN
  v_artist_id := public._assert_verified_published_artist('Business Gig applications');

  SELECT * INTO v_app
  FROM public.business_gig_applications
  WHERE id = p_application_id AND artist_id = v_artist_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found or access denied.' USING ERRCODE = 'P0002';
  END IF;

  IF v_app.status = 'withdrawn' THEN
    RETURN TRUE;
  END IF;

  IF v_app.status = 'rejected' THEN
    RAISE EXCEPTION 'Cannot withdraw an application that has already been rejected.' USING ERRCODE = '23514';
  END IF;

  UPDATE public.business_gig_applications
  SET status = 'withdrawn',
      updated_at = pg_catalog.now()
  WHERE id = p_application_id AND artist_id = v_artist_id;

  RETURN TRUE;
END;
$$;

ALTER FUNCTION public.withdraw_gig_application(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.withdraw_gig_application(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_gig_application(UUID) TO authenticated;

COMMIT;
