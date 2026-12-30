-- ==============================================================================
-- THE ARTIST NETWORK — Phase 7 (Local Events): Schema, Constraints & Storage
-- File:   supabase/migrations/20261224000100_phase7_local_events_schema.sql
-- Scope:  Additive schema for public Local Events, shared canonical event-artist
--         associations, safe public event-facing venue settings, immutable admin
--         moderation audit logs, and 'event-posters' Storage bucket + RLS.
-- Safety: Completely separate from private public.artist_calendar_events and
--         private Business Directory / Business Gigs. Preserves all existing
--         tables, rows, RLS policies, triggers, and login latency.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. public.local_events (Canonical public event records)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.local_events (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organizer_role     TEXT NOT NULL CHECK (organizer_role IN ('artist', 'business')),
  slug               TEXT NOT NULL UNIQUE,
  title              TEXT NOT NULL CHECK (
    pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 4 AND 140
  ),
  category           TEXT NOT NULL CHECK (
    category IN (
      'Live Music',
      'DJ Night',
      'Stand-up Comedy',
      'Open Mic',
      'Acoustic Evening',
      'Band Performance',
      'Dance Show',
      'Classical & Folk',
      'Theatre & Spoken Word',
      'Festival / Showcase',
      'Art Exhibition',
      'Other Live Event'
    )
  ),
  description        TEXT NOT NULL CHECK (
    pg_catalog.char_length(pg_catalog.btrim(description)) BETWEEN 15 AND 4000
  ),
  event_date         DATE NOT NULL,
  start_time         TIME NOT NULL,
  end_time           TIME,
  event_timezone     TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (
    event_timezone IN (
      'Asia/Kolkata',
      'UTC',
      'Asia/Dubai',
      'Asia/Singapore',
      'Europe/London',
      'America/New_York'
    )
  ),
  starts_at          TIMESTAMPTZ NOT NULL,
  ends_at            TIMESTAMPTZ,
  city               TEXT NOT NULL CHECK (
    pg_catalog.char_length(pg_catalog.btrim(city)) BETWEEN 2 AND 100
  ),
  state              TEXT,
  country            TEXT NOT NULL DEFAULT 'India',
  venue_name         TEXT NOT NULL CHECK (
    pg_catalog.char_length(pg_catalog.btrim(venue_name)) BETWEEN 2 AND 160
  ),
  venue_address      TEXT CHECK (
    venue_address IS NULL OR pg_catalog.char_length(venue_address) <= 300
  ),
  venue_business_id  UUID REFERENCES public.business_profiles(id) ON DELETE SET NULL,
  venue_link_status  TEXT NOT NULL DEFAULT 'unlinked' CHECK (
    venue_link_status IN ('unlinked', 'pending', 'confirmed', 'declined')
  ),
  venue_responded_at TIMESTAMPTZ,
  poster_url         TEXT CHECK (
    poster_url IS NULL
    OR (
      pg_catalog.char_length(poster_url) <= 1000
      AND poster_url ~ '^https?://'
    )
  ),
  ticket_url         TEXT CHECK (
    ticket_url IS NULL
    OR (
      pg_catalog.char_length(ticket_url) <= 1000
      AND ticket_url ~ '^https?://'
    )
  ),
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'published', 'cancelled')
  ),
  moderation_status  TEXT NOT NULL DEFAULT 'active' CHECK (
    moderation_status IN ('active', 'removed')
  ),
  moderation_reason  TEXT CHECK (
    moderation_reason IS NULL OR pg_catalog.char_length(moderation_reason) <= 1000
  ),
  moderated_by       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  moderated_at       TIMESTAMPTZ,
  published_at       TIMESTAMPTZ,
  cancelled_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_local_events_end_after_start CHECK (
    (end_time IS NULL AND ends_at IS NULL)
    OR (end_time IS NOT NULL AND end_time > start_time AND ends_at IS NOT NULL AND ends_at > starts_at)
  ),
  CONSTRAINT chk_local_events_venue_consistency CHECK (
    (venue_business_id IS NULL AND venue_link_status = 'unlinked')
    OR (venue_business_id IS NOT NULL AND venue_link_status IN ('pending', 'confirmed', 'declined'))
  )
);

-- Prevent duplicate active events by same organizer with identical normalized title + start instant
CREATE UNIQUE INDEX IF NOT EXISTS idx_local_events_no_duplicate_active
  ON public.local_events (
    organizer_id,
    pg_catalog.lower(pg_catalog.btrim(title)),
    starts_at
  )
  WHERE status <> 'cancelled' AND moderation_status <> 'removed';

-- Discovery & dashboard performance indexes
CREATE INDEX IF NOT EXISTS idx_local_events_public_schedule
  ON public.local_events (status, moderation_status, starts_at)
  WHERE status = 'published' AND moderation_status = 'active';

CREATE INDEX IF NOT EXISTS idx_local_events_city_schedule
  ON public.local_events (city, starts_at)
  WHERE status = 'published' AND moderation_status = 'active';

CREATE INDEX IF NOT EXISTS idx_local_events_category_schedule
  ON public.local_events (category, starts_at)
  WHERE status = 'published' AND moderation_status = 'active';

CREATE INDEX IF NOT EXISTS idx_local_events_organizer_created
  ON public.local_events (organizer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_local_events_venue_schedule
  ON public.local_events (venue_business_id, venue_link_status, starts_at)
  WHERE venue_business_id IS NOT NULL;

DROP TRIGGER IF EXISTS on_local_events_updated ON public.local_events;
CREATE TRIGGER on_local_events_updated
  BEFORE UPDATE ON public.local_events
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 2. public.local_event_artists (Canonical Artist participation & invitations)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.local_event_artists (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           UUID NOT NULL REFERENCES public.local_events(id) ON DELETE CASCADE,
  artist_id          UUID NOT NULL REFERENCES public.artist_profiles(id) ON DELETE CASCADE,
  initiated_by       TEXT NOT NULL CHECK (initiated_by IN ('artist', 'business')),
  association_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    association_status IN ('pending', 'confirmed', 'declined', 'removed')
  ),
  billing_note       TEXT CHECK (
    billing_note IS NULL OR pg_catalog.char_length(billing_note) <= 80
  ),
  responded_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_local_event_artists_event_artist UNIQUE (event_id, artist_id)
);

CREATE INDEX IF NOT EXISTS idx_local_event_artists_artist_status
  ON public.local_event_artists (artist_id, association_status);

CREATE INDEX IF NOT EXISTS idx_local_event_artists_event_status
  ON public.local_event_artists (event_id, association_status);

DROP TRIGGER IF EXISTS on_local_event_artists_updated ON public.local_event_artists;
CREATE TRIGGER on_local_event_artists_updated
  BEFORE UPDATE ON public.local_event_artists
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 3. public.local_event_venue_settings (Safe event-facing venue opt-in config)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.local_event_venue_settings (
  business_id                  UUID PRIMARY KEY REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  allow_artist_venue_requests  BOOLEAN NOT NULL DEFAULT false,
  public_venue_tagline         TEXT CHECK (
    public_venue_tagline IS NULL OR pg_catalog.char_length(public_venue_tagline) <= 240
  ),
  public_venue_address         TEXT CHECK (
    public_venue_address IS NULL OR pg_catalog.char_length(public_venue_address) <= 300
  ),
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS on_local_event_venue_settings_updated ON public.local_event_venue_settings;
CREATE TRIGGER on_local_event_venue_settings_updated
  BEFORE UPDATE ON public.local_event_venue_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 4. public.local_event_audit_logs (Immutable admin moderation trail)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.local_event_audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_id   UUID NOT NULL REFERENCES public.local_events(id) ON DELETE CASCADE,
  action     TEXT NOT NULL CHECK (action IN ('remove_event', 'restore_event')),
  reason     TEXT NOT NULL CHECK (
    pg_catalog.char_length(pg_catalog.btrim(reason)) >= 5
    AND pg_catalog.char_length(reason) <= 1000
  ),
  details    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_local_event_audit_logs_event
  ON public.local_event_audit_logs (event_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. Collision-safe SEO slug generator for public.local_events
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_local_event_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_title_part TEXT;
  v_city_part  TEXT;
  v_base_slug  TEXT;
  v_candidate  TEXT;
  v_counter    INTEGER := 0;
BEGIN
  IF NEW.slug IS NULL OR pg_catalog.btrim(NEW.slug) = '' THEN
    v_title_part := pg_catalog.lower(
      pg_catalog.regexp_replace(
        pg_catalog.regexp_replace(COALESCE(NEW.title, 'live-event'), '[^a-zA-Z0-9\s-]', '', 'g'),
        '\s+', '-', 'g'
      )
    );
    v_title_part := pg_catalog.btrim(pg_catalog.regexp_replace(v_title_part, '-+', '-', 'g'), '-');
    IF v_title_part = '' THEN
      v_title_part := 'live-event';
    END IF;

    v_city_part := pg_catalog.lower(
      pg_catalog.regexp_replace(
        pg_catalog.regexp_replace(COALESCE(NEW.city, ''), '[^a-zA-Z0-9\s-]', '', 'g'),
        '\s+', '-', 'g'
      )
    );
    v_city_part := pg_catalog.btrim(pg_catalog.regexp_replace(v_city_part, '-+', '-', 'g'), '-');

    v_base_slug := CASE
      WHEN v_city_part <> '' THEN pg_catalog.left(v_title_part, 55) || '-' || pg_catalog.left(v_city_part, 20)
      ELSE pg_catalog.left(v_title_part, 70)
    END;
    v_candidate := v_base_slug;

    WHILE EXISTS (
      SELECT 1 FROM public.local_events AS le
      WHERE le.slug = v_candidate AND le.id <> NEW.id
    ) LOOP
      v_counter := v_counter + 1;
      v_candidate := v_base_slug || '-' || v_counter::text;
    END LOOP;

    NEW.slug := v_candidate;
  ELSE
    NEW.slug := pg_catalog.lower(
      pg_catalog.btrim(
        pg_catalog.regexp_replace(
          pg_catalog.regexp_replace(NEW.slug, '[^a-zA-Z0-9-]', '-', 'g'),
          '-+', '-', 'g'
        ),
        '-'
      )
    );
    IF NEW.slug = '' THEN
      NEW.slug := 'live-event-' || pg_catalog.substr(NEW.id::text, 1, 8);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.generate_local_event_slug() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.generate_local_event_slug() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_local_event_slug ON public.local_events;
CREATE TRIGGER on_local_event_slug
  BEFORE INSERT ON public.local_events
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_local_event_slug();

-- ------------------------------------------------------------------------------
-- 6. Public Storage Bucket & RLS for Event Posters (event-posters)
--    Public CDN reads; strictly own-folder uploads by active Artist/Business.
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-posters',
  'event-posters',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public             = true,
  file_size_limit    = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "event_posters_insert_own_folder" ON storage.objects;
CREATE POLICY "event_posters_insert_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'event-posters'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (
      EXISTS (
        SELECT 1
        FROM public.profiles AS p
        JOIN public.artist_profiles AS ap ON ap.id = p.id
        WHERE p.id = auth.uid()
          AND p.role = 'artist'
          AND ap.profile_status NOT IN ('suspended', 'rejected')
      )
      OR EXISTS (
        SELECT 1
        FROM public.profiles AS p
        JOIN public.business_profiles AS bp ON bp.id = p.id
        WHERE p.id = auth.uid()
          AND p.role = 'business'
          AND bp.account_status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "event_posters_update_own_folder" ON storage.objects;
CREATE POLICY "event_posters_update_own_folder"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'event-posters'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'event-posters'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (
      EXISTS (
        SELECT 1
        FROM public.profiles AS p
        JOIN public.artist_profiles AS ap ON ap.id = p.id
        WHERE p.id = auth.uid()
          AND p.role = 'artist'
          AND ap.profile_status NOT IN ('suspended', 'rejected')
      )
      OR EXISTS (
        SELECT 1
        FROM public.profiles AS p
        JOIN public.business_profiles AS bp ON bp.id = p.id
        WHERE p.id = auth.uid()
          AND p.role = 'business'
          AND bp.account_status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "event_posters_select_own_folder" ON storage.objects;
CREATE POLICY "event_posters_select_own_folder"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'event-posters'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

COMMIT;
