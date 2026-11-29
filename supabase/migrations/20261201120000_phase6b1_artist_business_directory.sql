-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-1 Follow-Up: Artist-Only Business Directory
-- File:   supabase/migrations/20261201120000_phase6b1_artist_business_directory.sql
-- Scope:  Additive consent/visibility governance, minimal public-safe Business
--         Directory RPCs for authenticated Artists, and Business self-service
--         profile/visibility maintenance RPCs.
-- Safety: Preserves private contact_name, email, verification/moderation internals,
--         strict Business RLS, Partner Directory separation, and all existing data.
-- ==============================================================================

BEGIN;

-- 1. Explicit Consent & Visibility Controls on public.business_profiles
--    Default is FALSE (explicit opt-in consent required before listing in the
--    Artist-only Business Directory). Independent of partner_opt_in / is_partner.
ALTER TABLE public.business_profiles
  ADD COLUMN IF NOT EXISTS artist_directory_visible BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS artist_directory_consented_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_business_profiles_artist_dir_active
  ON public.business_profiles (account_status, artist_directory_visible, business_category);

-- Ensure strict least-privilege grants & strict Owner+Admin SELECT RLS remain intact
ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.business_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.business_profiles TO authenticated;

-- Remove permissive direct Artist RLS if any draft added it; keep strictly Owner & Admin only
DROP POLICY IF EXISTS "Artists can view active directory businesses" ON public.business_profiles;

-- 2. Update handle_new_user() trigger so new Business signups can record
--    explicit opt-in consent without allowing 'admin' self-promotion.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = ''
LANGUAGE plpgsql
AS $$
DECLARE
  v_assigned_role       TEXT;
  v_full_name           TEXT;
  v_biz_name            TEXT;
  v_contact_name        TEXT;
  v_dir_visible         BOOLEAN;
BEGIN
  IF (NEW.raw_user_meta_data->>'role') = 'business' THEN
    v_assigned_role := 'business';
  ELSIF (NEW.raw_user_meta_data->>'role') = 'individual' THEN
    v_assigned_role := 'individual';
  ELSE
    v_assigned_role := 'artist';
  END IF;

  v_full_name    := COALESCE(NEW.raw_user_meta_data->>'full_name', '');
  v_biz_name     := COALESCE(NEW.raw_user_meta_data->>'business_name', '');
  v_contact_name := COALESCE(NEW.raw_user_meta_data->>'contact_name', v_full_name);
  v_dir_visible  := COALESCE((NEW.raw_user_meta_data->>'artist_directory_visible') = 'true', false);

  INSERT INTO public.profiles (id, role, full_name)
  VALUES (
    NEW.id,
    v_assigned_role,
    CASE
      WHEN v_assigned_role = 'business' AND pg_catalog.btrim(v_contact_name) <> '' THEN pg_catalog.btrim(v_contact_name)
      WHEN pg_catalog.btrim(v_full_name) <> '' THEN pg_catalog.btrim(v_full_name)
      ELSE pg_catalog.split_part(NEW.email, '@', 1)
    END
  );

  IF v_assigned_role = 'business' AND pg_catalog.btrim(v_biz_name) <> '' THEN
    INSERT INTO public.business_profiles (
      id,
      business_name,
      contact_name,
      artist_directory_visible,
      artist_directory_consented_at
    )
    VALUES (
      NEW.id,
      pg_catalog.btrim(v_biz_name),
      COALESCE(NULLIF(pg_catalog.btrim(v_contact_name), ''), 'Primary Contact'),
      v_dir_visible,
      CASE WHEN v_dir_visible THEN pg_catalog.now() ELSE NULL END
    );
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.handle_new_user() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 3. Business Owner Self-Service RPCs (Profile + Consent Toggle)

CREATE OR REPLACE FUNCTION public.get_my_business_profile()
RETURNS TABLE (
  id                            UUID,
  business_name                 TEXT,
  contact_name                  TEXT,
  slug                          TEXT,
  business_category             TEXT,
  city                          TEXT,
  state                         TEXT,
  public_locality               TEXT,
  description                   TEXT,
  website_url                   TEXT,
  instagram_url                 TEXT,
  artist_directory_visible      BOOLEAN,
  artist_directory_consented_at TIMESTAMPTZ,
  is_verified                   BOOLEAN,
  verification_status           TEXT,
  is_partner                    BOOLEAN,
  partner_opt_in                BOOLEAN,
  account_status                TEXT,
  updated_at                    TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_uid  UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Access Denied: Only Business accounts can access Business profile settings.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    bp.id,
    bp.business_name,
    bp.contact_name,
    bp.slug,
    bp.business_category,
    bp.city,
    bp.state,
    bp.public_locality,
    bp.description,
    bp.website_url,
    bp.instagram_url,
    bp.artist_directory_visible,
    bp.artist_directory_consented_at,
    (bp.is_verified AND bp.verification_status = 'verified') AS is_verified,
    bp.verification_status,
    bp.is_partner,
    bp.partner_opt_in,
    bp.account_status,
    bp.updated_at
  FROM public.business_profiles AS bp
  WHERE bp.id = v_uid;
END;
$$;

ALTER FUNCTION public.get_my_business_profile() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_my_business_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_business_profile() TO authenticated;

CREATE OR REPLACE FUNCTION public.update_my_business_profile(
  p_business_name            TEXT,
  p_business_category        TEXT,
  p_city                     TEXT,
  p_state                    TEXT,
  p_public_locality          TEXT,
  p_description              TEXT,
  p_website_url              TEXT,
  p_instagram_url            TEXT,
  p_artist_directory_visible BOOLEAN
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid         UUID := auth.uid();
  v_role        TEXT;
  v_existing    RECORD;
  v_name        TEXT := pg_catalog.btrim(COALESCE(p_business_name, ''));
  v_cat         TEXT := pg_catalog.btrim(COALESCE(p_business_category, ''));
  v_city        TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_city, '')), '');
  v_state       TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_state, '')), '');
  v_locality    TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_public_locality, '')), '');
  v_description TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_description, '')), '');
  v_website     TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_website_url, '')), '');
  v_instagram   TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_instagram_url, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Access Denied: Only Business accounts can update Business profile settings.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.business_profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business profile not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.account_status = 'suspended' THEN
    RAISE EXCEPTION 'Access Denied: Your business account is suspended.' USING ERRCODE = '42501';
  END IF;

  IF pg_catalog.char_length(v_name) < 2 OR pg_catalog.char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'Invalid input: Business name must be between 2 and 120 characters.' USING ERRCODE = '22023';
  END IF;

  IF v_cat NOT IN (
    'restaurant',
    'live_music_venue',
    'lounge_bar',
    'cafe',
    'hotel_resort',
    'event_organizer',
    'corporate',
    'general_business',
    'other'
  ) THEN
    RAISE EXCEPTION 'Invalid input: Select a valid business category.' USING ERRCODE = '22023';
  END IF;

  IF v_city IS NOT NULL AND pg_catalog.char_length(v_city) > 100 THEN
    RAISE EXCEPTION 'Invalid input: City cannot exceed 100 characters.' USING ERRCODE = '22023';
  END IF;
  IF v_state IS NOT NULL AND pg_catalog.char_length(v_state) > 100 THEN
    RAISE EXCEPTION 'Invalid input: State cannot exceed 100 characters.' USING ERRCODE = '22023';
  END IF;
  IF v_locality IS NOT NULL AND pg_catalog.char_length(v_locality) > 150 THEN
    RAISE EXCEPTION 'Invalid input: Locality cannot exceed 150 characters.' USING ERRCODE = '22023';
  END IF;
  IF v_description IS NOT NULL AND pg_catalog.char_length(v_description) > 2000 THEN
    RAISE EXCEPTION 'Invalid input: Description cannot exceed 2000 characters.' USING ERRCODE = '22023';
  END IF;

  IF v_website IS NOT NULL THEN
    IF pg_catalog.char_length(v_website) > 300 OR v_website !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s<>"'']*)?$' THEN
      RAISE EXCEPTION 'Invalid input: Website URL must be a valid https:// address.' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_instagram IS NOT NULL THEN
    IF pg_catalog.char_length(v_instagram) > 300 OR v_instagram !~* '^https://(www\.)?(instagram\.com|instagr\.am)/[^\s<>"'']+$' THEN
      RAISE EXCEPTION 'Invalid input: Instagram URL must start with https://instagram.com/.' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF p_artist_directory_visible IS NULL THEN
    RAISE EXCEPTION 'Invalid input: Directory visibility preference is required.' USING ERRCODE = '22023';
  END IF;

  -- Never touch verification, partnership, or suspension columns.
  -- Preserve non-empty slug so bookmarked business links stay stable.
  UPDATE public.business_profiles
  SET
    business_name                 = v_name,
    business_category             = v_cat,
    city                          = v_city,
    state                         = v_state,
    public_locality               = v_locality,
    description                   = v_description,
    website_url                   = v_website,
    instagram_url                 = v_instagram,
    artist_directory_visible      = p_artist_directory_visible,
    artist_directory_consented_at = CASE
      WHEN p_artist_directory_visible THEN COALESCE(v_existing.artist_directory_consented_at, pg_catalog.now())
      ELSE NULL
    END,
    updated_at                    = pg_catalog.now()
  WHERE id = v_uid;

  RETURN v_uid;
END;
$$;

ALTER FUNCTION public.update_my_business_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.update_my_business_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_business_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

-- 4. Artist-Only Business Directory RPCs (Strict Role Auth + Zero-PII Projection)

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
  open_gig_count    BIGINT,
  next_gig_date     DATE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_uid  UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required: Please log in as an Artist to browse registered businesses.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'artist' THEN
    RAISE EXCEPTION 'Access Denied: Business Directory is exclusively accessible to registered Artist accounts.' USING ERRCODE = '42501';
  END IF;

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
    (bp.is_verified AND bp.verification_status = 'verified') AS is_verified,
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
    (bp.is_verified AND bp.verification_status = 'verified') DESC,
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
  is_verified       BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_uid  UUID := auth.uid();
  v_role TEXT;
  v_slug TEXT := pg_catalog.btrim(COALESCE(p_slug, ''));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'artist' THEN
    RAISE EXCEPTION 'Access Denied: Business profiles are exclusively accessible to registered Artist accounts.' USING ERRCODE = '42501';
  END IF;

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
    (bp.is_verified AND bp.verification_status = 'verified') AS is_verified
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
  business_name          TEXT,
  business_verified      BOOLEAN,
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
  v_uid  UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'artist' THEN
    RAISE EXCEPTION 'Access Denied: Business Gigs are exclusively accessible to registered Artist accounts.' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    g.id,
    g.business_id,
    bp.business_name,
    (bp.is_verified AND bp.verification_status = 'verified') AS business_verified,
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

COMMIT;
