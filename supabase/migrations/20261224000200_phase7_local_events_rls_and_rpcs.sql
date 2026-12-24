-- ==============================================================================
-- THE ARTIST NETWORK — Phase 7 (Local Events): RLS Policies & Security RPCs
-- File:   supabase/migrations/20261224000200_phase7_local_events_rls_and_rpcs.sql
-- Scope:  Strict Row Level Security (zero cross-table recursion, zero private
--         Business Directory / private calendar leakage) + SECURITY DEFINER
--         RPCs for Public Discovery, Artist Dashboard, Business Dashboard,
--         Shared Event/Venue Confirmation, Rate Limiting, and Admin Moderation.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Least-Privilege Grants & RLS Activation
--    Direct writes revoked from anon/authenticated; all mutations via RPCs.
-- ------------------------------------------------------------------------------
ALTER TABLE public.local_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_event_artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_event_venue_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_event_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.local_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.local_events TO anon, authenticated;

REVOKE ALL ON TABLE public.local_event_artists FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.local_event_artists TO anon, authenticated;

REVOKE ALL ON TABLE public.local_event_venue_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.local_event_venue_settings TO authenticated;

REVOKE ALL ON TABLE public.local_event_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.local_event_audit_logs TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. Authoritative Helper Predicates (Recursion-safe SECURITY DEFINER)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._is_local_event_organizer_active(
  p_uid  UUID,
  p_role TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT CASE
    WHEN p_uid IS NULL THEN FALSE
    WHEN p_role = 'artist' THEN EXISTS (
      SELECT 1
      FROM public.profiles AS p
      JOIN public.artist_profiles AS ap ON ap.id = p.id
      WHERE p.id = p_uid
        AND p.role = 'artist'
        AND ap.profile_status NOT IN ('suspended', 'rejected')
    )
    WHEN p_role = 'business' THEN EXISTS (
      SELECT 1
      FROM public.profiles AS p
      JOIN public.business_profiles AS bp ON bp.id = p.id
      WHERE p.id = p_uid
        AND p.role = 'business'
        AND bp.account_status = 'active'
    )
    ELSE FALSE
  END;
$$;

ALTER FUNCTION public._is_local_event_organizer_active(UUID, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._is_local_event_organizer_active(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._is_local_event_organizer_active(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public._is_local_event_associated_artist(
  p_event_id UUID,
  p_uid      UUID
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.local_event_artists AS lea
    WHERE lea.event_id = p_event_id
      AND lea.artist_id = p_uid
      AND lea.association_status <> 'removed'
  );
$$;

ALTER FUNCTION public._is_local_event_associated_artist(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._is_local_event_associated_artist(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._is_local_event_associated_artist(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public._is_local_event_owner_or_venue(
  p_event_id UUID,
  p_uid      UUID
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.local_events AS le
    WHERE le.id = p_event_id
      AND (le.organizer_id = p_uid OR le.venue_business_id = p_uid)
  );
$$;

ALTER FUNCTION public._is_local_event_owner_or_venue(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._is_local_event_owner_or_venue(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._is_local_event_owner_or_venue(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public._is_public_local_event(
  p_event_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.local_events AS le
    WHERE le.id = p_event_id
      AND le.status = 'published'
      AND le.moderation_status = 'active'
      AND public._is_local_event_organizer_active(le.organizer_id, le.organizer_role)
  );
$$;

ALTER FUNCTION public._is_public_local_event(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._is_public_local_event(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._is_public_local_event(UUID) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. Row Level Security Policies
-- ------------------------------------------------------------------------------

-- local_events
DROP POLICY IF EXISTS "Public can view active published local events" ON public.local_events;
CREATE POLICY "Public can view active published local events"
  ON public.local_events
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    AND moderation_status = 'active'
    AND public._is_local_event_organizer_active(organizer_id, organizer_role)
  );

DROP POLICY IF EXISTS "Organizers venues artists and admins can view relevant local events" ON public.local_events;
CREATE POLICY "Organizers venues artists and admins can view relevant local events"
  ON public.local_events
  FOR SELECT
  TO authenticated
  USING (
    organizer_id = auth.uid()
    OR venue_business_id = auth.uid()
    OR public._is_local_event_associated_artist(id, auth.uid())
    OR public.is_admin()
  );

-- local_event_artists
DROP POLICY IF EXISTS "Public can view confirmed artists on published local events" ON public.local_event_artists;
CREATE POLICY "Public can view confirmed artists on published local events"
  ON public.local_event_artists
  FOR SELECT
  TO anon, authenticated
  USING (
    association_status = 'confirmed'
    AND public._is_public_local_event(event_id)
    AND EXISTS (
      SELECT 1
      FROM public.artist_profiles AS ap
      WHERE ap.id = local_event_artists.artist_id
        AND ap.profile_status = 'published'
    )
  );

DROP POLICY IF EXISTS "Artists organizers venues and admins can view relevant associations" ON public.local_event_artists;
CREATE POLICY "Artists organizers venues and admins can view relevant associations"
  ON public.local_event_artists
  FOR SELECT
  TO authenticated
  USING (
    artist_id = auth.uid()
    OR public._is_local_event_owner_or_venue(event_id, auth.uid())
    OR public.is_admin()
  );

-- local_event_venue_settings
DROP POLICY IF EXISTS "Businesses can view their own event venue settings" ON public.local_event_venue_settings;
CREATE POLICY "Businesses can view their own event venue settings"
  ON public.local_event_venue_settings
  FOR SELECT
  TO authenticated
  USING (business_id = auth.uid() OR public.is_admin());

-- local_event_audit_logs
DROP POLICY IF EXISTS "Admins can view local event audit logs" ON public.local_event_audit_logs;
CREATE POLICY "Admins can view local event audit logs"
  ON public.local_event_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 4. Public Discovery RPCs (Zero private Business / Calendar / Email leakage)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_public_local_events(
  p_view     TEXT DEFAULT 'upcoming',
  p_city     TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_date     DATE DEFAULT NULL,
  p_query    TEXT DEFAULT NULL,
  p_limit    INTEGER DEFAULT 36,
  p_offset   INTEGER DEFAULT 0
)
RETURNS TABLE (
  id                UUID,
  slug              TEXT,
  title             TEXT,
  category          TEXT,
  description       TEXT,
  event_date        DATE,
  start_time        TIME,
  end_time          TIME,
  event_timezone    TEXT,
  starts_at         TIMESTAMPTZ,
  ends_at           TIMESTAMPTZ,
  city              TEXT,
  state             TEXT,
  country           TEXT,
  venue_name        TEXT,
  venue_address     TEXT,
  venue_slug        TEXT,
  venue_verified    BOOLEAN,
  venue_partnered   BOOLEAN,
  poster_url        TEXT,
  ticket_url        TEXT,
  organizer_role    TEXT,
  published_at      TIMESTAMPTZ,
  confirmed_artists JSONB,
  total_count       BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_view     TEXT := CASE WHEN pg_catalog.lower(COALESCE(p_view, 'upcoming')) = 'past' THEN 'past' ELSE 'upcoming' END;
  v_city     TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_city, '')), '');
  v_category TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_category, '')), '');
  v_query    TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_query, '')), '');
  v_limit    INTEGER := LEAST(GREATEST(COALESCE(p_limit, 36), 1), 100);
  v_offset   INTEGER := GREATEST(COALESCE(p_offset, 0), 0);
BEGIN
  RETURN QUERY
  WITH base AS (
    SELECT
      le.id,
      le.slug,
      le.title,
      le.category,
      le.description,
      le.event_date,
      le.start_time,
      le.end_time,
      le.event_timezone,
      le.starts_at,
      le.ends_at,
      le.city,
      le.state,
      le.country,
      le.venue_name,
      le.venue_address,
      CASE
        WHEN le.venue_link_status = 'confirmed'
         AND bp.id IS NOT NULL
         AND bp.account_status = 'active'
        THEN bp.slug
        ELSE NULL
      END AS venue_slug,
      CASE
        WHEN le.venue_link_status = 'confirmed' AND bp.id IS NOT NULL
        THEN public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status)
        ELSE FALSE
      END AS venue_verified,
      CASE
        WHEN le.venue_link_status = 'confirmed' AND bp.id IS NOT NULL
        THEN public.is_effective_partner_business(bp.is_verified, bp.verification_status, bp.is_partner, bp.partner_status, bp.partner_opt_in, bp.account_status)
        ELSE FALSE
      END AS venue_partnered,
      le.poster_url,
      le.ticket_url,
      le.organizer_role,
      le.published_at,
      COALESCE(
        (
          SELECT pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'artist_id', ap.id,
              'stage_name', ap.stage_name,
              'slug', ap.slug,
              'category', ap.category,
              'is_verified', ap.is_verified,
              'profile_image_url', ap.profile_image_url,
              'billing_note', lea.billing_note
            )
            ORDER BY (lea.initiated_by = 'artist') DESC, lea.created_at ASC
          )
          FROM public.local_event_artists AS lea
          JOIN public.artist_profiles AS ap
            ON ap.id = lea.artist_id
           AND ap.profile_status = 'published'
          WHERE lea.event_id = le.id
            AND lea.association_status = 'confirmed'
        ),
        '[]'::jsonb
      ) AS confirmed_artists
    FROM public.local_events AS le
    LEFT JOIN public.business_profiles AS bp
      ON bp.id = le.venue_business_id
    WHERE le.status = 'published'
      AND le.moderation_status = 'active'
      AND public._is_local_event_organizer_active(le.organizer_id, le.organizer_role)
      AND (
        CASE
          WHEN v_view = 'upcoming'
            THEN COALESCE(le.ends_at, le.starts_at + INTERVAL '2 hours') >= now()
          ELSE COALESCE(le.ends_at, le.starts_at + INTERVAL '2 hours') < now()
        END
      )
      AND (v_city IS NULL OR pg_catalog.lower(le.city) = pg_catalog.lower(v_city))
      AND (v_category IS NULL OR pg_catalog.lower(le.category) = pg_catalog.lower(v_category))
      AND (p_date IS NULL OR le.event_date = p_date)
      AND (
        v_query IS NULL
        OR le.title ILIKE '%' || v_query || '%'
        OR le.venue_name ILIKE '%' || v_query || '%'
        OR le.city ILIKE '%' || v_query || '%'
      )
  )
  SELECT
    b.*,
    COUNT(*) OVER() AS total_count
  FROM base AS b
  ORDER BY
    CASE WHEN v_view = 'upcoming' THEN b.starts_at END ASC,
    CASE WHEN v_view = 'past' THEN b.starts_at END DESC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

ALTER FUNCTION public.get_public_local_events(TEXT, TEXT, TEXT, DATE, TEXT, INTEGER, INTEGER) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_public_local_events(TEXT, TEXT, TEXT, DATE, TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_local_events(TEXT, TEXT, TEXT, DATE, TEXT, INTEGER, INTEGER) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_public_local_event_filters()
RETURNS TABLE (
  cities     TEXT[],
  categories TEXT[]
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT
    COALESCE(
      ARRAY(
        SELECT DISTINCT pg_catalog.btrim(le.city)
        FROM public.local_events AS le
        WHERE le.status = 'published'
          AND le.moderation_status = 'active'
          AND public._is_local_event_organizer_active(le.organizer_id, le.organizer_role)
          AND pg_catalog.btrim(le.city) <> ''
        ORDER BY 1 ASC
      ),
      '{}'::text[]
    ) AS cities,
    COALESCE(
      ARRAY(
        SELECT DISTINCT le.category
        FROM public.local_events AS le
        WHERE le.status = 'published'
          AND le.moderation_status = 'active'
          AND public._is_local_event_organizer_active(le.organizer_id, le.organizer_role)
        ORDER BY 1 ASC
      ),
      '{}'::text[]
    ) AS categories;
$$;

ALTER FUNCTION public.get_public_local_event_filters() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_public_local_event_filters() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_local_event_filters() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_public_local_event_by_slug(
  p_slug TEXT
)
RETURNS TABLE (
  id                UUID,
  slug              TEXT,
  title             TEXT,
  category          TEXT,
  description       TEXT,
  event_date        DATE,
  start_time        TIME,
  end_time          TIME,
  event_timezone    TEXT,
  starts_at         TIMESTAMPTZ,
  ends_at           TIMESTAMPTZ,
  city              TEXT,
  state             TEXT,
  country           TEXT,
  venue_name        TEXT,
  venue_address     TEXT,
  venue_slug        TEXT,
  venue_verified    BOOLEAN,
  venue_partnered   BOOLEAN,
  poster_url        TEXT,
  ticket_url        TEXT,
  organizer_role    TEXT,
  published_at      TIMESTAMPTZ,
  confirmed_artists JSONB
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT
    le.id,
    le.slug,
    le.title,
    le.category,
    le.description,
    le.event_date,
    le.start_time,
    le.end_time,
    le.event_timezone,
    le.starts_at,
    le.ends_at,
    le.city,
    le.state,
    le.country,
    le.venue_name,
    le.venue_address,
    CASE
      WHEN le.venue_link_status = 'confirmed'
       AND bp.id IS NOT NULL
       AND bp.account_status = 'active'
      THEN bp.slug
      ELSE NULL
    END AS venue_slug,
    CASE
      WHEN le.venue_link_status = 'confirmed' AND bp.id IS NOT NULL
      THEN public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status)
      ELSE FALSE
    END AS venue_verified,
    CASE
      WHEN le.venue_link_status = 'confirmed' AND bp.id IS NOT NULL
      THEN public.is_effective_partner_business(bp.is_verified, bp.verification_status, bp.is_partner, bp.partner_status, bp.partner_opt_in, bp.account_status)
      ELSE FALSE
    END AS venue_partnered,
    le.poster_url,
    le.ticket_url,
    le.organizer_role,
    le.published_at,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'artist_id', ap.id,
            'stage_name', ap.stage_name,
            'slug', ap.slug,
            'category', ap.category,
            'is_verified', ap.is_verified,
            'profile_image_url', ap.profile_image_url,
            'billing_note', lea.billing_note
          )
          ORDER BY (lea.initiated_by = 'artist') DESC, lea.created_at ASC
        )
        FROM public.local_event_artists AS lea
        JOIN public.artist_profiles AS ap
          ON ap.id = lea.artist_id
         AND ap.profile_status = 'published'
        WHERE lea.event_id = le.id
          AND lea.association_status = 'confirmed'
      ),
      '[]'::jsonb
    ) AS confirmed_artists
  FROM public.local_events AS le
  LEFT JOIN public.business_profiles AS bp
    ON bp.id = le.venue_business_id
  WHERE le.slug = pg_catalog.btrim(COALESCE(p_slug, ''))
    AND le.status = 'published'
    AND le.moderation_status = 'active'
    AND public._is_local_event_organizer_active(le.organizer_id, le.organizer_role)
  LIMIT 1;
$$;

ALTER FUNCTION public.get_public_local_event_by_slug(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_public_local_event_by_slug(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_local_event_by_slug(TEXT) TO anon, authenticated;

-- Safe Public Event-Facing Venue Profile RPC (Strictly decoupled from private Business Directory)
-- Only returns Businesses that are active AND have >= 1 published confirmed public event.
-- Never returns contact_name, private moderation/verification notes, or artist_directory_visible=false non-event venues.
CREATE OR REPLACE FUNCTION public.get_public_event_venue_by_slug(
  p_venue_slug TEXT
)
RETURNS TABLE (
  venue_slug            TEXT,
  venue_name            TEXT,
  business_category     TEXT,
  city                  TEXT,
  state                 TEXT,
  country               TEXT,
  public_locality       TEXT,
  public_venue_tagline  TEXT,
  public_venue_address  TEXT,
  description           TEXT,
  logo_url              TEXT,
  cover_image_url       TEXT,
  website_url           TEXT,
  instagram_url         TEXT,
  is_verified           BOOLEAN,
  is_partner            BOOLEAN,
  upcoming_events       JSONB,
  past_events           JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_slug TEXT := pg_catalog.btrim(COALESCE(p_venue_slug, ''));
BEGIN
  IF v_slug = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    bp.slug AS venue_slug,
    bp.business_name AS venue_name,
    bp.business_category,
    bp.city,
    bp.state,
    bp.country,
    bp.public_locality,
    vs.public_venue_tagline,
    vs.public_venue_address,
    bp.description,
    bp.logo_url,
    bp.cover_image_url,
    bp.website_url,
    bp.instagram_url,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS is_verified,
    public.is_effective_partner_business(bp.is_verified, bp.verification_status, bp.is_partner, bp.partner_status, bp.partner_opt_in, bp.account_status) AS is_partner,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'id', le.id,
            'slug', le.slug,
            'title', le.title,
            'category', le.category,
            'description', le.description,
            'event_date', le.event_date,
            'start_time', le.start_time,
            'end_time', le.end_time,
            'event_timezone', le.event_timezone,
            'starts_at', le.starts_at,
            'ends_at', le.ends_at,
            'city', le.city,
            'venue_name', le.venue_name,
            'venue_address', le.venue_address,
            'poster_url', le.poster_url,
            'ticket_url', le.ticket_url,
            'confirmed_artists', COALESCE(
              (
                SELECT pg_catalog.jsonb_agg(
                  pg_catalog.jsonb_build_object(
                    'artist_id', ap.id,
                    'stage_name', ap.stage_name,
                    'slug', ap.slug,
                    'category', ap.category,
                    'is_verified', ap.is_verified,
                    'profile_image_url', ap.profile_image_url
                  )
                )
                FROM public.local_event_artists AS lea
                JOIN public.artist_profiles AS ap ON ap.id = lea.artist_id AND ap.profile_status = 'published'
                WHERE lea.event_id = le.id AND lea.association_status = 'confirmed'
              ),
              '[]'::jsonb
            )
          )
          ORDER BY le.starts_at ASC
        )
        FROM public.local_events AS le
        WHERE le.venue_business_id = bp.id
          AND le.venue_link_status = 'confirmed'
          AND le.status = 'published'
          AND le.moderation_status = 'active'
          AND public._is_local_event_organizer_active(le.organizer_id, le.organizer_role)
          AND COALESCE(le.ends_at, le.starts_at + INTERVAL '2 hours') >= now()
      ),
      '[]'::jsonb
    ) AS upcoming_events,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'id', le.id,
            'slug', le.slug,
            'title', le.title,
            'category', le.category,
            'description', le.description,
            'event_date', le.event_date,
            'start_time', le.start_time,
            'end_time', le.end_time,
            'event_timezone', le.event_timezone,
            'starts_at', le.starts_at,
            'ends_at', le.ends_at,
            'city', le.city,
            'venue_name', le.venue_name,
            'venue_address', le.venue_address,
            'poster_url', le.poster_url,
            'ticket_url', le.ticket_url,
            'confirmed_artists', COALESCE(
              (
                SELECT pg_catalog.jsonb_agg(
                  pg_catalog.jsonb_build_object(
                    'artist_id', ap.id,
                    'stage_name', ap.stage_name,
                    'slug', ap.slug,
                    'category', ap.category,
                    'is_verified', ap.is_verified,
                    'profile_image_url', ap.profile_image_url
                  )
                )
                FROM public.local_event_artists AS lea
                JOIN public.artist_profiles AS ap ON ap.id = lea.artist_id AND ap.profile_status = 'published'
                WHERE lea.event_id = le.id AND lea.association_status = 'confirmed'
              ),
              '[]'::jsonb
            )
          )
          ORDER BY le.starts_at DESC
        )
        FROM public.local_events AS le
        WHERE le.venue_business_id = bp.id
          AND le.venue_link_status = 'confirmed'
          AND le.status = 'published'
          AND le.moderation_status = 'active'
          AND public._is_local_event_organizer_active(le.organizer_id, le.organizer_role)
          AND COALESCE(le.ends_at, le.starts_at + INTERVAL '2 hours') < now()
      ),
      '[]'::jsonb
    ) AS past_events
  FROM public.business_profiles AS bp
  JOIN public.profiles AS pr
    ON pr.id = bp.id
   AND pr.role = 'business'
  LEFT JOIN public.local_event_venue_settings AS vs
    ON vs.business_id = bp.id
  WHERE bp.slug = v_slug
    AND bp.account_status = 'active'
    AND EXISTS (
      SELECT 1
      FROM public.local_events AS le_check
      WHERE le_check.venue_business_id = bp.id
        AND le_check.venue_link_status = 'confirmed'
        AND le_check.status = 'published'
        AND le_check.moderation_status = 'active'
        AND public._is_local_event_organizer_active(le_check.organizer_id, le_check.organizer_role)
    )
  LIMIT 1;
END;
$$;

ALTER FUNCTION public.get_public_event_venue_by_slug(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_public_event_venue_by_slug(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_event_venue_by_slug(TEXT) TO anon, authenticated;

-- Confirmed upcoming performances for a published Artist profile (/artists/[slug])
CREATE OR REPLACE FUNCTION public.get_artist_upcoming_public_events(
  p_artist_id UUID
)
RETURNS TABLE (
  id              UUID,
  slug            TEXT,
  title           TEXT,
  category        TEXT,
  event_date      DATE,
  start_time      TIME,
  end_time        TIME,
  event_timezone  TEXT,
  starts_at       TIMESTAMPTZ,
  ends_at         TIMESTAMPTZ,
  city            TEXT,
  venue_name      TEXT,
  venue_slug      TEXT,
  venue_verified  BOOLEAN,
  venue_partnered BOOLEAN,
  poster_url      TEXT,
  ticket_url      TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT
    le.id,
    le.slug,
    le.title,
    le.category,
    le.event_date,
    le.start_time,
    le.end_time,
    le.event_timezone,
    le.starts_at,
    le.ends_at,
    le.city,
    le.venue_name,
    CASE
      WHEN le.venue_link_status = 'confirmed'
       AND bp.id IS NOT NULL
       AND bp.account_status = 'active'
      THEN bp.slug
      ELSE NULL
    END AS venue_slug,
    CASE
      WHEN le.venue_link_status = 'confirmed' AND bp.id IS NOT NULL
      THEN public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status)
      ELSE FALSE
    END AS venue_verified,
    CASE
      WHEN le.venue_link_status = 'confirmed' AND bp.id IS NOT NULL
      THEN public.is_effective_partner_business(bp.is_verified, bp.verification_status, bp.is_partner, bp.partner_status, bp.partner_opt_in, bp.account_status)
      ELSE FALSE
    END AS venue_partnered,
    le.poster_url,
    le.ticket_url
  FROM public.local_event_artists AS lea
  JOIN public.artist_profiles AS ap
    ON ap.id = lea.artist_id
   AND ap.profile_status = 'published'
  JOIN public.local_events AS le
    ON le.id = lea.event_id
  LEFT JOIN public.business_profiles AS bp
    ON bp.id = le.venue_business_id
  WHERE lea.artist_id = p_artist_id
    AND lea.association_status = 'confirmed'
    AND le.status = 'published'
    AND le.moderation_status = 'active'
    AND public._is_local_event_organizer_active(le.organizer_id, le.organizer_role)
    AND COALESCE(le.ends_at, le.starts_at + INTERVAL '2 hours') >= now()
  ORDER BY le.starts_at ASC
  LIMIT 12;
$$;

ALTER FUNCTION public.get_artist_upcoming_public_events(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_upcoming_public_events(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_artist_upcoming_public_events(UUID) TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 5. Artist & Business Event Creation, Update, Status, Associations & Search
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.upsert_local_event(
  p_event_id           UUID DEFAULT NULL,
  p_title              TEXT DEFAULT NULL,
  p_category           TEXT DEFAULT NULL,
  p_description        TEXT DEFAULT NULL,
  p_event_date         DATE DEFAULT NULL,
  p_start_time         TIME DEFAULT NULL,
  p_end_time           TIME DEFAULT NULL,
  p_event_timezone     TEXT DEFAULT 'Asia/Kolkata',
  p_city               TEXT DEFAULT NULL,
  p_state              TEXT DEFAULT NULL,
  p_venue_name         TEXT DEFAULT NULL,
  p_venue_address      TEXT DEFAULT NULL,
  p_requested_venue_id UUID DEFAULT NULL,
  p_poster_url         TEXT DEFAULT NULL,
  p_ticket_url         TEXT DEFAULT NULL,
  p_status             TEXT DEFAULT 'draft',
  p_invited_artist_ids UUID[] DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid               UUID := auth.uid();
  v_role              TEXT;
  v_title             TEXT := pg_catalog.btrim(COALESCE(p_title, ''));
  v_category          TEXT := pg_catalog.btrim(COALESCE(p_category, ''));
  v_desc              TEXT := pg_catalog.btrim(COALESCE(p_description, ''));
  v_tz                TEXT := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_event_timezone, '')), ''), 'Asia/Kolkata');
  v_city              TEXT := pg_catalog.btrim(COALESCE(p_city, ''));
  v_state             TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_state, '')), '');
  v_venue_name        TEXT := pg_catalog.btrim(COALESCE(p_venue_name, ''));
  v_venue_addr        TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_venue_address, '')), '');
  v_poster_url        TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_poster_url, '')), '');
  v_ticket_url        TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_ticket_url, '')), '');
  v_status            TEXT := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_status, '')), ''), 'draft');
  v_starts_at         TIMESTAMPTZ;
  v_ends_at           TIMESTAMPTZ;
  v_venue_biz_id      UUID;
  v_venue_link_status TEXT := 'unlinked';
  v_venue_responded   TIMESTAMPTZ := NULL;
  v_event_id          UUID;
  v_existing          RECORD;
  v_recent_count      INTEGER := 0;
  v_artist_id         UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to manage Local Events.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role NOT IN ('artist', 'business') THEN
    RAISE EXCEPTION 'Access Denied: Only Artist or Business accounts can create Local Events.' USING ERRCODE = '42501';
  END IF;

  IF NOT public._is_local_event_organizer_active(v_uid, v_role) THEN
    IF v_role = 'artist' THEN
      RAISE EXCEPTION 'Access Denied: Please initialize an active Artist profile (not suspended or rejected) before posting Local Events.' USING ERRCODE = '42501';
    ELSE
      RAISE EXCEPTION 'Access Denied: Your Business account is suspended or inactive and cannot post Local Events.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_status NOT IN ('draft', 'published') THEN
    RAISE EXCEPTION 'Events can only be saved as draft or published.' USING ERRCODE = '22023';
  END IF;

  IF p_event_date IS NULL OR p_start_time IS NULL THEN
    RAISE EXCEPTION 'Event date and start time are required.' USING ERRCODE = '22023';
  END IF;

  IF v_tz NOT IN ('Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York') THEN
    RAISE EXCEPTION 'Unsupported timezone.' USING ERRCODE = '22023';
  END IF;

  v_starts_at := ((p_event_date + p_start_time) AT TIME ZONE v_tz);
  IF p_end_time IS NOT NULL THEN
    IF p_end_time <= p_start_time THEN
      RAISE EXCEPTION 'End time must be after start time.' USING ERRCODE = '22023';
    END IF;
    v_ends_at := ((p_event_date + p_end_time) AT TIME ZONE v_tz);
  ELSE
    v_ends_at := NULL;
  END IF;

  IF p_event_id IS NULL AND v_starts_at < (now() - INTERVAL '15 minutes') THEN
    RAISE EXCEPTION 'New live events cannot be scheduled in the past.' USING ERRCODE = '22023';
  END IF;

  IF v_starts_at > (now() + INTERVAL '730 days') THEN
    RAISE EXCEPTION 'Events cannot be scheduled more than 2 years in advance.' USING ERRCODE = '22023';
  END IF;

  -- Venue Association Rules
  IF v_role = 'business' THEN
    v_venue_biz_id := v_uid;
    v_venue_link_status := 'confirmed';
    v_venue_responded := now();
  ELSIF p_requested_venue_id IS NOT NULL THEN
    -- Only allow requesting venues that actively host public events OR opted in to public venue requests
    SELECT bp.id INTO v_venue_biz_id
    FROM public.business_profiles AS bp
    JOIN public.profiles AS pr ON pr.id = bp.id AND pr.role = 'business'
    LEFT JOIN public.local_event_venue_settings AS vs ON vs.business_id = bp.id
    WHERE bp.id = p_requested_venue_id
      AND bp.account_status = 'active'
      AND (
        COALESCE(vs.allow_artist_venue_requests, false) = true
        OR EXISTS (
          SELECT 1 FROM public.local_events AS le_v
          WHERE le_v.venue_business_id = bp.id
            AND le_v.venue_link_status = 'confirmed'
            AND le_v.status = 'published'
            AND le_v.moderation_status = 'active'
        )
      );

    IF v_venue_biz_id IS NULL THEN
      RAISE EXCEPTION 'Selected venue is unavailable for event link requests.' USING ERRCODE = '42501';
    END IF;
    v_venue_link_status := 'pending';
  ELSE
    v_venue_biz_id := NULL;
    v_venue_link_status := 'unlinked';
  END IF;

  IF p_event_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.local_events AS le
    WHERE le.id = p_event_id
      AND le.organizer_id = v_uid
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Event not found or you do not have permission to edit it.' USING ERRCODE = '42501';
    END IF;

    IF v_existing.moderation_status = 'removed' THEN
      RAISE EXCEPTION 'This event was removed by platform moderation and cannot be modified.' USING ERRCODE = '42501';
    END IF;

    -- Preserve confirmed venue status when same venue stays linked on edit
    IF v_role = 'artist' AND v_existing.venue_business_id IS NOT DISTINCT FROM v_venue_biz_id AND v_venue_biz_id IS NOT NULL THEN
      v_venue_link_status := v_existing.venue_link_status;
      v_venue_responded := v_existing.venue_responded_at;
    END IF;

    UPDATE public.local_events
    SET
      title              = v_title,
      category           = v_category,
      description        = v_desc,
      event_date         = p_event_date,
      start_time         = p_start_time,
      end_time           = p_end_time,
      event_timezone     = v_tz,
      starts_at          = v_starts_at,
      ends_at            = v_ends_at,
      city               = v_city,
      state              = v_state,
      venue_name         = v_venue_name,
      venue_address      = v_venue_addr,
      venue_business_id  = v_venue_biz_id,
      venue_link_status  = v_venue_link_status,
      venue_responded_at = v_venue_responded,
      poster_url         = v_poster_url,
      ticket_url         = v_ticket_url,
      status             = v_status,
      published_at       = CASE
        WHEN v_status = 'published' AND v_existing.published_at IS NULL THEN now()
        WHEN v_status = 'published' THEN v_existing.published_at
        ELSE v_existing.published_at
      END,
      cancelled_at       = NULL
    WHERE id = p_event_id;

    v_event_id := p_event_id;
  ELSE
    -- Spam prevention rate limit: max 10 non-cancelled events created per 24h
    SELECT COUNT(*) INTO v_recent_count
    FROM public.local_events AS le
    WHERE le.organizer_id = v_uid
      AND le.created_at >= (now() - INTERVAL '24 hours');

    IF v_recent_count >= 10 THEN
      RAISE EXCEPTION 'Rate Limit: Maximum 10 Local Events can be created within a 24-hour period.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.local_events (
      organizer_id,
      organizer_role,
      slug,
      title,
      category,
      description,
      event_date,
      start_time,
      end_time,
      event_timezone,
      starts_at,
      ends_at,
      city,
      state,
      venue_name,
      venue_address,
      venue_business_id,
      venue_link_status,
      venue_responded_at,
      poster_url,
      ticket_url,
      status,
      published_at
    )
    VALUES (
      v_uid,
      v_role,
      NULL,
      v_title,
      v_category,
      v_desc,
      p_event_date,
      p_start_time,
      p_end_time,
      v_tz,
      v_starts_at,
      v_ends_at,
      v_city,
      v_state,
      v_venue_name,
      v_venue_addr,
      v_venue_biz_id,
      v_venue_link_status,
      v_venue_responded,
      v_poster_url,
      v_ticket_url,
      v_status,
      CASE WHEN v_status = 'published' THEN now() ELSE NULL END
    )
    RETURNING id INTO v_event_id;

    -- Organizer artist automatically confirms own participation on canonical record
    IF v_role = 'artist' THEN
      INSERT INTO public.local_event_artists (
        event_id,
        artist_id,
        initiated_by,
        association_status,
        responded_at
      )
      VALUES (v_event_id, v_uid, 'artist', 'confirmed', now())
      ON CONFLICT (event_id, artist_id) DO NOTHING;
    END IF;
  END IF;

  -- Business-invited registered artists (starts strictly in 'pending' status!)
  IF v_role = 'business' AND p_invited_artist_ids IS NOT NULL THEN
    FOREACH v_artist_id IN ARRAY p_invited_artist_ids LOOP
      IF EXISTS (
        SELECT 1 FROM public.artist_profiles AS ap
        JOIN public.profiles AS p ON p.id = ap.id AND p.role = 'artist'
        WHERE ap.id = v_artist_id
          AND ap.profile_status = 'published'
      ) THEN
        INSERT INTO public.local_event_artists (
          event_id,
          artist_id,
          initiated_by,
          association_status
        )
        VALUES (v_event_id, v_artist_id, 'business', 'pending')
        ON CONFLICT (event_id, artist_id) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN v_event_id;
END;
$$;

ALTER FUNCTION public.upsert_local_event(UUID, TEXT, TEXT, TEXT, DATE, TIME, TIME, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, UUID[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.upsert_local_event(UUID, TEXT, TEXT, TEXT, DATE, TIME, TIME, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_local_event(UUID, TEXT, TEXT, TEXT, DATE, TIME, TIME, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, UUID[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_my_local_event_status(
  p_event_id UUID,
  p_status   TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid      UUID := auth.uid();
  v_existing RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('draft', 'published', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid event status.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
  FROM public.local_events AS le
  WHERE le.id = p_event_id
    AND le.organizer_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found or permission denied.' USING ERRCODE = '42501';
  END IF;

  IF NOT public._is_local_event_organizer_active(v_uid, v_existing.organizer_role) THEN
    RAISE EXCEPTION 'Your account is currently restricted or suspended.' USING ERRCODE = '42501';
  END IF;

  IF v_existing.moderation_status = 'removed' THEN
    RAISE EXCEPTION 'This event was removed by platform moderation and cannot be republished.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.local_events
  SET
    status       = p_status,
    published_at = CASE WHEN p_status = 'published' AND published_at IS NULL THEN now() ELSE published_at END,
    cancelled_at = CASE WHEN p_status = 'cancelled' THEN now() ELSE NULL END
  WHERE id = p_event_id;

  RETURN TRUE;
END;
$$;

ALTER FUNCTION public.set_my_local_event_status(UUID, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.set_my_local_event_status(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_local_event_status(UUID, TEXT) TO authenticated;

-- Business: Invite or remove artist on Business-hosted canonical event
CREATE OR REPLACE FUNCTION public.manage_local_event_artist_invite(
  p_event_id  UUID,
  p_artist_id UUID,
  p_action    TEXT DEFAULT 'invite',
  p_note      TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_event RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_event
  FROM public.local_events AS le
  WHERE le.id = p_event_id
    AND le.organizer_id = v_uid
    AND le.organizer_role = 'business'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only the Business organizer of this event can manage Artist invitations.' USING ERRCODE = '42501';
  END IF;

  IF p_action = 'remove' THEN
    UPDATE public.local_event_artists
    SET association_status = 'removed',
        responded_at = now()
    WHERE event_id = p_event_id
      AND artist_id = p_artist_id;
    RETURN TRUE;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.artist_profiles AS ap
    JOIN public.profiles AS p ON p.id = ap.id AND p.role = 'artist'
    WHERE ap.id = p_artist_id
      AND ap.profile_status = 'published'
  ) THEN
    RAISE EXCEPTION 'Only published active Artist accounts can be invited.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.local_event_artists (
    event_id,
    artist_id,
    initiated_by,
    association_status,
    billing_note
  )
  VALUES (
    p_event_id,
    p_artist_id,
    'business',
    'pending',
    NULLIF(pg_catalog.btrim(COALESCE(p_note, '')), '')
  )
  ON CONFLICT (event_id, artist_id) DO UPDATE
  SET
    association_status = CASE
      WHEN public.local_event_artists.association_status = 'confirmed' THEN 'confirmed'
      ELSE 'pending'
    END,
    billing_note = COALESCE(EXCLUDED.billing_note, public.local_event_artists.billing_note),
    responded_at = CASE
      WHEN public.local_event_artists.association_status = 'confirmed' THEN public.local_event_artists.responded_at
      ELSE NULL
    END;

  RETURN TRUE;
END;
$$;

ALTER FUNCTION public.manage_local_event_artist_invite(UUID, UUID, TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.manage_local_event_artist_invite(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_local_event_artist_invite(UUID, UUID, TEXT, TEXT) TO authenticated;

-- Artist: Confirm or Decline invitation from a Business
CREATE OR REPLACE FUNCTION public.respond_local_event_invitation(
  p_event_id UUID,
  p_decision TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid  UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'artist' OR NOT public._is_local_event_organizer_active(v_uid, 'artist') THEN
    RAISE EXCEPTION 'Access Denied: Only active Artist accounts can respond to event invitations.' USING ERRCODE = '42501';
  END IF;

  IF p_decision NOT IN ('confirmed', 'declined') THEN
    RAISE EXCEPTION 'Decision must be confirmed or declined.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.local_event_artists
  SET
    association_status = p_decision,
    responded_at       = now()
  WHERE event_id = p_event_id
    AND artist_id = v_uid
    AND association_status IN ('pending', 'confirmed', 'declined');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event invitation not found for your account.' USING ERRCODE = 'P0002';
  END IF;

  RETURN TRUE;
END;
$$;

ALTER FUNCTION public.respond_local_event_invitation(UUID, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.respond_local_event_invitation(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_local_event_invitation(UUID, TEXT) TO authenticated;

-- Business: Confirm or Decline an Artist request to link an event to the Business's venue page
CREATE OR REPLACE FUNCTION public.respond_local_event_venue_link(
  p_event_id UUID,
  p_decision TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT public._is_local_event_organizer_active(v_uid, 'business') THEN
    RAISE EXCEPTION 'Access Denied: Active Business account required.' USING ERRCODE = '42501';
  END IF;

  IF p_decision NOT IN ('confirmed', 'declined') THEN
    RAISE EXCEPTION 'Decision must be confirmed or declined.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.local_events
  SET
    venue_link_status  = p_decision,
    venue_responded_at = now()
  WHERE id = p_event_id
    AND venue_business_id = v_uid
    AND organizer_role = 'artist';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venue link request not found for your Business account.' USING ERRCODE = 'P0002';
  END IF;

  RETURN TRUE;
END;
$$;

ALTER FUNCTION public.respond_local_event_venue_link(UUID, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.respond_local_event_venue_link(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_local_event_venue_link(UUID, TEXT) TO authenticated;

-- Business: Update safe public venue event settings
CREATE OR REPLACE FUNCTION public.update_my_event_venue_settings(
  p_allow_artist_requests BOOLEAN,
  p_public_tagline        TEXT DEFAULT NULL,
  p_public_address        TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public._is_local_event_organizer_active(v_uid, 'business') THEN
    RAISE EXCEPTION 'Access Denied: Active Business account required.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.local_event_venue_settings (
    business_id,
    allow_artist_venue_requests,
    public_venue_tagline,
    public_venue_address
  )
  VALUES (
    v_uid,
    COALESCE(p_allow_artist_requests, false),
    NULLIF(pg_catalog.btrim(COALESCE(p_public_tagline, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_public_address, '')), '')
  )
  ON CONFLICT (business_id) DO UPDATE
  SET
    allow_artist_venue_requests = EXCLUDED.allow_artist_venue_requests,
    public_venue_tagline        = EXCLUDED.public_venue_tagline,
    public_venue_address        = EXCLUDED.public_venue_address;

  RETURN TRUE;
END;
$$;

ALTER FUNCTION public.update_my_event_venue_settings(BOOLEAN, TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.update_my_event_venue_settings(BOOLEAN, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_event_venue_settings(BOOLEAN, TEXT, TEXT) TO authenticated;

-- Dashboard Read RPCs (Scoped strictly to auth.uid())
CREATE OR REPLACE FUNCTION public.get_my_artist_local_events()
RETURNS TABLE (
  id                   UUID,
  slug                 TEXT,
  title                TEXT,
  category             TEXT,
  description          TEXT,
  event_date           DATE,
  start_time           TIME,
  end_time             TIME,
  event_timezone       TEXT,
  starts_at            TIMESTAMPTZ,
  ends_at              TIMESTAMPTZ,
  city                 TEXT,
  state                TEXT,
  venue_name           TEXT,
  venue_address        TEXT,
  venue_business_id    UUID,
  venue_link_status    TEXT,
  venue_slug           TEXT,
  poster_url           TEXT,
  ticket_url           TEXT,
  status               TEXT,
  moderation_status    TEXT,
  moderation_reason    TEXT,
  organizer_role       TEXT,
  is_organizer         BOOLEAN,
  association_status   TEXT,
  billing_note         TEXT,
  published_at         TIMESTAMPTZ,
  cancelled_at         TIMESTAMPTZ,
  created_at           TIMESTAMPTZ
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
    RAISE EXCEPTION 'Artist account required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    le.id,
    le.slug,
    le.title,
    le.category,
    le.description,
    le.event_date,
    le.start_time,
    le.end_time,
    le.event_timezone,
    le.starts_at,
    le.ends_at,
    le.city,
    le.state,
    le.venue_name,
    le.venue_address,
    le.venue_business_id,
    le.venue_link_status,
    CASE WHEN le.venue_link_status = 'confirmed' AND bp.id IS NOT NULL THEN bp.slug ELSE NULL END AS venue_slug,
    le.poster_url,
    le.ticket_url,
    le.status,
    le.moderation_status,
    le.moderation_reason,
    le.organizer_role,
    (le.organizer_id = v_uid) AS is_organizer,
    lea.association_status,
    lea.billing_note,
    le.published_at,
    le.cancelled_at,
    le.created_at
  FROM public.local_events AS le
  LEFT JOIN public.local_event_artists AS lea
    ON lea.event_id = le.id AND lea.artist_id = v_uid
  LEFT JOIN public.business_profiles AS bp
    ON bp.id = le.venue_business_id
  WHERE le.organizer_id = v_uid
     OR (lea.artist_id = v_uid AND lea.association_status <> 'removed')
  ORDER BY le.starts_at ASC, le.created_at DESC;
END;
$$;

ALTER FUNCTION public.get_my_artist_local_events() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_my_artist_local_events() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_artist_local_events() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_business_local_events()
RETURNS TABLE (
  id                   UUID,
  slug                 TEXT,
  title                TEXT,
  category             TEXT,
  description          TEXT,
  event_date           DATE,
  start_time           TIME,
  end_time             TIME,
  event_timezone       TEXT,
  starts_at            TIMESTAMPTZ,
  ends_at              TIMESTAMPTZ,
  city                 TEXT,
  state                TEXT,
  venue_name           TEXT,
  venue_address        TEXT,
  venue_link_status    TEXT,
  venue_slug           TEXT,
  poster_url           TEXT,
  ticket_url           TEXT,
  status               TEXT,
  moderation_status    TEXT,
  moderation_reason    TEXT,
  organizer_role       TEXT,
  is_organizer         BOOLEAN,
  published_at         TIMESTAMPTZ,
  cancelled_at         TIMESTAMPTZ,
  created_at           TIMESTAMPTZ,
  artists              JSONB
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
    RAISE EXCEPTION 'Business account required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    le.id,
    le.slug,
    le.title,
    le.category,
    le.description,
    le.event_date,
    le.start_time,
    le.end_time,
    le.event_timezone,
    le.starts_at,
    le.ends_at,
    le.city,
    le.state,
    le.venue_name,
    le.venue_address,
    le.venue_link_status,
    bp.slug AS venue_slug,
    le.poster_url,
    le.ticket_url,
    le.status,
    le.moderation_status,
    le.moderation_reason,
    le.organizer_role,
    (le.organizer_id = v_uid) AS is_organizer,
    le.published_at,
    le.cancelled_at,
    le.created_at,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'artist_id', ap.id,
            'stage_name', ap.stage_name,
            'slug', ap.slug,
            'category', ap.category,
            'is_verified', ap.is_verified,
            'association_status', lea.association_status,
            'initiated_by', lea.initiated_by,
            'billing_note', lea.billing_note
          )
          ORDER BY lea.created_at ASC
        )
        FROM public.local_event_artists AS lea
        JOIN public.artist_profiles AS ap ON ap.id = lea.artist_id
        WHERE lea.event_id = le.id
          AND lea.association_status <> 'removed'
      ),
      '[]'::jsonb
    ) AS artists
  FROM public.local_events AS le
  LEFT JOIN public.business_profiles AS bp ON bp.id = v_uid
  WHERE le.organizer_id = v_uid
     OR (le.venue_business_id = v_uid AND le.organizer_role = 'artist')
  ORDER BY le.starts_at ASC, le.created_at DESC;
END;
$$;

ALTER FUNCTION public.get_my_business_local_events() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_my_business_local_events() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_business_local_events() TO authenticated;

-- Search published Artists (ONLY for authenticated Business accounts managing live events)
CREATE OR REPLACE FUNCTION public.search_artists_for_local_event(
  p_query TEXT DEFAULT ''
)
RETURNS TABLE (
  id                UUID,
  stage_name        TEXT,
  slug              TEXT,
  category          TEXT,
  city              TEXT,
  is_verified       BOOLEAN,
  profile_image_url TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_role  TEXT;
  v_query TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_query, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;
  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Only Business accounts can invite Artists to venue events.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    ap.id,
    ap.stage_name,
    ap.slug,
    ap.category,
    ap.city,
    ap.is_verified,
    ap.profile_image_url
  FROM public.artist_profiles AS ap
  WHERE ap.profile_status = 'published'
    AND (
      v_query IS NULL
      OR ap.stage_name ILIKE '%' || v_query || '%'
      OR ap.city ILIKE '%' || v_query || '%'
      OR ap.category ILIKE '%' || v_query || '%'
    )
  ORDER BY ap.is_verified DESC, ap.stage_name ASC
  LIMIT 20;
END;
$$;

ALTER FUNCTION public.search_artists_for_local_event(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.search_artists_for_local_event(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_artists_for_local_event(TEXT) TO authenticated;

-- Search public event-facing venues ONLY (Never leaks private artist_directory_visible=false businesses)
CREATE OR REPLACE FUNCTION public.search_public_event_venues(
  p_query TEXT DEFAULT ''
)
RETURNS TABLE (
  business_id UUID,
  venue_slug  TEXT,
  venue_name  TEXT,
  city        TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_role  TEXT;
  v_query TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_query, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role NOT IN ('artist', 'business') THEN
    RAISE EXCEPTION 'Access Denied: Only Artist or Business accounts can link public event venues.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    bp.id AS business_id,
    bp.slug AS venue_slug,
    bp.business_name AS venue_name,
    bp.city
  FROM public.business_profiles AS bp
  JOIN public.profiles AS pr ON pr.id = bp.id AND pr.role = 'business'
  LEFT JOIN public.local_event_venue_settings AS vs ON vs.business_id = bp.id
  WHERE bp.account_status = 'active'
    AND bp.slug IS NOT NULL
    AND (
      COALESCE(vs.allow_artist_venue_requests, false) = true
      OR EXISTS (
        SELECT 1 FROM public.local_events AS le
        WHERE le.venue_business_id = bp.id
          AND le.venue_link_status = 'confirmed'
          AND le.status = 'published'
          AND le.moderation_status = 'active'
      )
    )
    AND (
      v_query IS NULL
      OR bp.business_name ILIKE '%' || v_query || '%'
      OR COALESCE(bp.city, '') ILIKE '%' || v_query || '%'
    )
  ORDER BY bp.business_name ASC
  LIMIT 15;
END;
$$;

ALTER FUNCTION public.search_public_event_venues(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.search_public_event_venues(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_public_event_venues(TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. Owner Admin Moderation RPCs (with immutable local_event_audit_logs)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_get_local_events(
  p_moderation TEXT DEFAULT 'all',
  p_status     TEXT DEFAULT 'all'
)
RETURNS TABLE (
  id                UUID,
  slug              TEXT,
  title             TEXT,
  category          TEXT,
  event_date        DATE,
  start_time        TIME,
  event_timezone    TEXT,
  starts_at         TIMESTAMPTZ,
  city              TEXT,
  venue_name        TEXT,
  organizer_id      UUID,
  organizer_role    TEXT,
  organizer_name    TEXT,
  status            TEXT,
  moderation_status TEXT,
  moderation_reason TEXT,
  moderated_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access Denied: Owner administrator privileges required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    le.id,
    le.slug,
    le.title,
    le.category,
    le.event_date,
    le.start_time,
    le.event_timezone,
    le.starts_at,
    le.city,
    le.venue_name,
    le.organizer_id,
    le.organizer_role,
    COALESCE(ap.stage_name, bp.business_name, pr.full_name, 'Account') AS organizer_name,
    le.status,
    le.moderation_status,
    le.moderation_reason,
    le.moderated_at,
    le.created_at
  FROM public.local_events AS le
  JOIN public.profiles AS pr ON pr.id = le.organizer_id
  LEFT JOIN public.artist_profiles AS ap ON ap.id = le.organizer_id
  LEFT JOIN public.business_profiles AS bp ON bp.id = le.organizer_id
  WHERE (COALESCE(p_moderation, 'all') = 'all' OR le.moderation_status = p_moderation)
    AND (COALESCE(p_status, 'all') = 'all' OR le.status = p_status)
  ORDER BY le.created_at DESC
  LIMIT 200;
END;
$$;

ALTER FUNCTION public.admin_get_local_events(TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.admin_get_local_events(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_local_events(TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_moderate_local_event(
  p_event_id UUID,
  p_action   TEXT,
  p_reason   TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_reason   TEXT := pg_catalog.btrim(COALESCE(p_reason, ''));
  v_existing RECORD;
  v_next_mod TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access Denied: Owner administrator privileges required.' USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN ('remove_event', 'restore_event') THEN
    RAISE EXCEPTION 'Invalid moderation action.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_reason) < 5 OR pg_catalog.char_length(v_reason) > 1000 THEN
    RAISE EXCEPTION 'A clear moderation reason (5 to 1000 characters) is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
  FROM public.local_events AS le
  WHERE le.id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.' USING ERRCODE = 'P0002';
  END IF;

  v_next_mod := CASE WHEN p_action = 'remove_event' THEN 'removed' ELSE 'active' END;

  UPDATE public.local_events
  SET
    moderation_status = v_next_mod,
    moderation_reason = v_reason,
    moderated_by      = v_admin_id,
    moderated_at      = now()
  WHERE id = p_event_id;

  INSERT INTO public.local_event_audit_logs (
    admin_id,
    event_id,
    action,
    reason,
    details
  )
  VALUES (
    v_admin_id,
    p_event_id,
    p_action,
    v_reason,
    pg_catalog.jsonb_build_object(
      'previous_moderation_status', v_existing.moderation_status,
      'new_moderation_status', v_next_mod,
      'event_title', v_existing.title,
      'organizer_id', v_existing.organizer_id
    )
  );

  RETURN TRUE;
END;
$$;

ALTER FUNCTION public.admin_moderate_local_event(UUID, TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.admin_moderate_local_event(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_moderate_local_event(UUID, TEXT, TEXT) TO authenticated;

COMMIT;
