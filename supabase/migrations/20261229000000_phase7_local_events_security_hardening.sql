-- ==============================================================================
-- THE ARTIST NETWORK — Phase 7 Corrective Migration: Local Events Hardening
-- File:   supabase/migrations/20261229000000_phase7_local_events_security_hardening.sql
-- Scope:  Additive, idempotent remediation for Phase 7 Local Events security
--         findings on databases where 20261224000200 has already executed:
--           1. Removes local_event_artists.billing_note from public discovery RPCs
--              get_public_local_events() and get_public_local_event_by_slug().
--           2. Revokes direct SELECT on public.local_events and
--              public.local_event_artists from PUBLIC, anon, and authenticated
--              so private moderation_reason, moderated_by, organizer_id,
--              billing_note, and pending/declined venue links cannot be read
--              directly via PostgREST.
--           3. Removes anon RLS policies and revokes EXECUTE on internal
--              _is_local_event_* / _is_public_local_event helper functions from
--              PUBLIC, anon, and authenticated (RPC-only internal use).
-- Safety: Strictly additive & idempotent. Preserves all tables, indexes,
--         triggers, Storage policies, existing rows, and public/dashboard RPCs.
--         DO NOT EXECUTE ON PRODUCTION WITHOUT EXPLICIT OWNER APPROVAL.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Lock down direct table access on local_events & local_event_artists
--    All public, artist, and business queries use narrow SECURITY DEFINER RPCs.
-- ------------------------------------------------------------------------------
ALTER TABLE public.local_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_event_artists ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.local_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.local_event_artists FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Public can view active published local events" ON public.local_events;
DROP POLICY IF EXISTS "Organizers venues artists and admins can view relevant local events" ON public.local_events;
DROP POLICY IF EXISTS "Admins only direct read local events" ON public.local_events;
CREATE POLICY "Admins only direct read local events"
  ON public.local_events
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Public can view confirmed artists on published local events" ON public.local_event_artists;
DROP POLICY IF EXISTS "Artists organizers venues and admins can view relevant associations" ON public.local_event_artists;
DROP POLICY IF EXISTS "Admins only direct read local event artists" ON public.local_event_artists;
CREATE POLICY "Admins only direct read local event artists"
  ON public.local_event_artists
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 2. Revoke direct EXECUTE on internal SECURITY DEFINER helper predicates
--    Prevents both anon RLS permission-denied errors and authenticated UUID probing.
-- ------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public._is_local_event_organizer_active(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._is_local_event_associated_artist(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._is_local_event_owner_or_venue(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._is_public_local_event(UUID) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 3. Remove billing_note from public event discovery RPC JSON payloads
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
              'profile_image_url', ap.profile_image_url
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
            'profile_image_url', ap.profile_image_url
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

COMMIT;

NOTIFY pgrst, 'reload schema';
