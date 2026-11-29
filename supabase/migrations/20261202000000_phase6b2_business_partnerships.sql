-- ==============================================================================
-- THE ARTIST NETWORK — Phase 6B-2: Our Partnered Business Status, Workflow & Badge
-- File:   supabase/migrations/20261202000000_phase6b2_business_partnerships.sql
-- Scope:  1. Additive partnership lifecycle, opt-in, reason & review columns on
--            public.business_profiles (preserving 3-tier trust separation &
--            strict separation from future Phase 6B-3 public /partners opt-in).
--         2. Immutable Owner-only public.admin_business_audit_logs table.
--         3. Authoritative verification/partnership badge predicate helpers.
--         4. Hardened enforce_business_profile_protection() trigger.
--         5. Zero-leak Artist Business Gig discovery masking & RLS tightening
--            when business_profiles.artist_directory_visible = false.
--         6. Business self-service partnership request & visibility RPCs.
--         7. Owner-only Admin moderation RPC (verify/unverify, suspend/reinstate,
--            approve/reject/revoke partnership) with mandatory reasons & atomic audit.
-- ==============================================================================

BEGIN;

-- 0. Repair public.is_admin() variable shadowing (PostgreSQL reserved keyword `current_role`
--    always resolves to SQL CURRENT_ROLE = 'postgres' rather than local variable).
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = ''
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_user_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT p.role INTO v_user_role
  FROM public.profiles AS p
  WHERE p.id = auth.uid();

  RETURN COALESCE(v_user_role, '') = 'admin';
END;
$$;

ALTER FUNCTION public.is_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 1. Extend public.business_profiles with Phase 6B-2 Partnership Governance Columns
ALTER TABLE public.business_profiles
  ADD COLUMN IF NOT EXISTS partner_status                   TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS partner_requested_at             TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS partner_request_note             TEXT,
  ADD COLUMN IF NOT EXISTS partner_opt_in_at                TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS partner_public_directory_opt_in  BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS partner_public_directory_opt_in_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS partner_decision_reason          TEXT,
  ADD COLUMN IF NOT EXISTS partner_revoked_at               TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS partner_reviewed_by              UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS partner_reviewed_at              TIMESTAMPTZ;

ALTER TABLE public.business_profiles
  DROP CONSTRAINT IF EXISTS business_profiles_verification_status_check;
ALTER TABLE public.business_profiles
  ADD CONSTRAINT business_profiles_verification_status_check
    CHECK (verification_status IN ('unverified', 'pending', 'under_review', 'verified', 'rejected', 'revoked'));

ALTER TABLE public.business_profiles
  DROP CONSTRAINT IF EXISTS business_profiles_partner_status_check;
ALTER TABLE public.business_profiles
  ADD CONSTRAINT business_profiles_partner_status_check
    CHECK (partner_status IN ('none', 'requested', 'approved', 'rejected', 'revoked'));

ALTER TABLE public.business_profiles
  DROP CONSTRAINT IF EXISTS business_profiles_partner_request_note_len_check;
ALTER TABLE public.business_profiles
  ADD CONSTRAINT business_profiles_partner_request_note_len_check
    CHECK (partner_request_note IS NULL OR pg_catalog.char_length(partner_request_note) <= 1000);

ALTER TABLE public.business_profiles
  DROP CONSTRAINT IF EXISTS business_profiles_partner_decision_reason_len_check;
ALTER TABLE public.business_profiles
  ADD CONSTRAINT business_profiles_partner_decision_reason_len_check
    CHECK (partner_decision_reason IS NULL OR pg_catalog.char_length(partner_decision_reason) <= 1000);

-- Idempotent safe normalization of legacy inconsistent partnership rows (if any)
UPDATE public.business_profiles
SET
  partner_status = CASE
    WHEN is_verified = true AND verification_status = 'verified' AND account_status = 'active' THEN 'approved'
    ELSE 'none'
  END,
  is_partner = (is_verified = true AND verification_status = 'verified' AND account_status = 'active')
WHERE is_partner = true
  AND partner_status = 'none';

UPDATE public.business_profiles
SET is_partner = false
WHERE is_partner = true
  AND (
    is_verified IS DISTINCT FROM true
    OR verification_status IS DISTINCT FROM 'verified'
    OR account_status IS DISTINCT FROM 'active'
    OR partner_status IS DISTINCT FROM 'approved'
  );

CREATE INDEX IF NOT EXISTS idx_business_profiles_partner_status
  ON public.business_profiles (partner_status, account_status, updated_at DESC);

-- Maintain strict least-privilege table grants on business_profiles
ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.business_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.business_profiles TO authenticated;

-- 2. Immutable Owner-Only Business & Partnership Moderation Audit Table
CREATE TABLE IF NOT EXISTS public.admin_business_audit_logs (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id             UUID        REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_email          TEXT        NOT NULL,
  admin_name           TEXT        NOT NULL,
  target_business_id   UUID        NOT NULL,
  target_business_name TEXT        NOT NULL,
  action               TEXT        NOT NULL CHECK (action IN (
    'review_business_verification',
    'verify_business',
    'reject_business_verification',
    'unverify_business',
    'suspend_business',
    'reinstate_business',
    'approve_partnership',
    'reject_partnership',
    'revoke_partnership'
  )),
  reason               TEXT        CHECK (reason IS NULL OR pg_catalog.char_length(reason) <= 1000),
  details              JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_admin_business_audit_target
  ON public.admin_business_audit_logs (target_business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_business_audit_created
  ON public.admin_business_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_business_audit_action
  ON public.admin_business_audit_logs (action);

ALTER TABLE public.admin_business_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_business_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.admin_business_audit_logs TO authenticated;

DROP POLICY IF EXISTS "Admins can view business audit logs" ON public.admin_business_audit_logs;
CREATE POLICY "Admins can view business audit logs"
  ON public.admin_business_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 2B. Business Verification Applications Table (Owner Business + Admin Only; ON DELETE RESTRICT)
CREATE TABLE IF NOT EXISTS public.business_verification_applications (
  id                      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id             UUID        NOT NULL REFERENCES public.business_profiles(id) ON DELETE RESTRICT,
  legal_business_name     TEXT        NOT NULL
    CHECK (pg_catalog.char_length(pg_catalog.btrim(legal_business_name)) BETWEEN 2 AND 150),
  business_category       TEXT        NOT NULL CHECK (business_category IN (
    'restaurant',
    'live_music_venue',
    'lounge_bar',
    'cafe',
    'hotel_resort',
    'event_organizer',
    'corporate',
    'general_business',
    'other'
  )),
  registered_city         TEXT        NOT NULL
    CHECK (pg_catalog.char_length(pg_catalog.btrim(registered_city)) BETWEEN 2 AND 100),
  registered_address      TEXT        NOT NULL
    CHECK (pg_catalog.char_length(pg_catalog.btrim(registered_address)) BETWEEN 5 AND 300),
  official_contact_name   TEXT        NOT NULL
    CHECK (pg_catalog.char_length(pg_catalog.btrim(official_contact_name)) BETWEEN 2 AND 120),
  official_phone          TEXT        NOT NULL
    CHECK (pg_catalog.char_length(pg_catalog.btrim(official_phone)) BETWEEN 7 AND 25),
  official_email          TEXT        NOT NULL
    CHECK (pg_catalog.char_length(pg_catalog.btrim(official_email)) BETWEEN 5 AND 180),
  registration_type       TEXT        NOT NULL CHECK (registration_type IN (
    'gst',
    'fssai',
    'shop_act',
    'msme_udyam',
    'company_cin',
    'trade_license',
    'pan',
    'other'
  )),
  registration_number_ref TEXT        NOT NULL
    CHECK (pg_catalog.char_length(pg_catalog.btrim(registration_number_ref)) BETWEEN 3 AND 100),
  supporting_doc_paths    TEXT[]      NOT NULL
    CHECK (pg_catalog.cardinality(supporting_doc_paths) BETWEEN 1 AND 5),
  applicant_notes         TEXT
    CHECK (applicant_notes IS NULL OR pg_catalog.char_length(applicant_notes) <= 1000),
  status                  TEXT        NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'under_review', 'approved', 'rejected', 'revoked', 'superseded')),
  admin_reviewer_id       UUID        REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_decision_notes    TEXT
    CHECK (admin_decision_notes IS NULL OR pg_catalog.char_length(admin_decision_notes) <= 1000),
  reviewed_at             TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_business_verif_one_active_per_biz
  ON public.business_verification_applications (business_id)
  WHERE status IN ('pending', 'under_review');

CREATE INDEX IF NOT EXISTS idx_business_verif_status_created
  ON public.business_verification_applications (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_business_verif_business_created
  ON public.business_verification_applications (business_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_business_verif_updated_at ON public.business_verification_applications;
CREATE TRIGGER trg_business_verif_updated_at
  BEFORE UPDATE ON public.business_verification_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.set_phase6b_updated_at();

ALTER TABLE public.business_verification_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.business_verification_applications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.business_verification_applications TO authenticated;

DROP POLICY IF EXISTS "Businesses can view own verification applications" ON public.business_verification_applications;
CREATE POLICY "Businesses can view own verification applications"
  ON public.business_verification_applications
  FOR SELECT
  TO authenticated
  USING (business_id = auth.uid() AND public.current_user_role() = 'business');

DROP POLICY IF EXISTS "Admins can view all verification applications" ON public.business_verification_applications;
CREATE POLICY "Admins can view all verification applications"
  ON public.business_verification_applications
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 2C. Private Storage Bucket & Strict Owner/Admin RLS (business-verification-docs)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-verification-docs',
  'business-verification-docs',
  false,
  5242880,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public             = false,
  file_size_limit    = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "biz_verif_insert_own_folder" ON storage.objects;
CREATE POLICY "biz_verif_insert_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'business-verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS p
      JOIN public.business_profiles AS bp ON bp.id = p.id
      WHERE p.id = auth.uid()
        AND p.role = 'business'
        AND bp.account_status = 'active'
    )
  );

DROP POLICY IF EXISTS "biz_verif_select_own_or_admin" ON storage.objects;
CREATE POLICY "biz_verif_select_own_or_admin"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'business-verification-docs'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = auth.uid()::text
        AND EXISTS (
          SELECT 1
          FROM public.profiles AS p
          WHERE p.id = auth.uid()
            AND p.role = 'business'
        )
      )
    )
  );

-- 3. Authoritative Trust-Tier & Visibility Predicates (Single Source of Truth)
CREATE OR REPLACE FUNCTION public.is_effective_verified_business(
  p_is_verified         BOOLEAN,
  p_verification_status TEXT,
  p_account_status      TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT COALESCE(p_is_verified, false) = true
     AND p_verification_status = 'verified'
     AND p_account_status = 'active';
$$;

ALTER FUNCTION public.is_effective_verified_business(BOOLEAN, TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_effective_verified_business(BOOLEAN, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_effective_verified_business(BOOLEAN, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_effective_partner_business(
  p_is_verified         BOOLEAN,
  p_verification_status TEXT,
  p_is_partner          BOOLEAN,
  p_partner_status      TEXT,
  p_partner_opt_in      BOOLEAN,
  p_account_status      TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT COALESCE(p_is_verified, false) = true
     AND p_verification_status = 'verified'
     AND COALESCE(p_is_partner, false) = true
     AND p_partner_status = 'approved'
     AND COALESCE(p_partner_opt_in, false) = true
     AND p_account_status = 'active';
$$;

ALTER FUNCTION public.is_effective_partner_business(BOOLEAN, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_effective_partner_business(BOOLEAN, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_effective_partner_business(BOOLEAN, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT) TO authenticated;

-- RLS helper blocking Artist direct table SELECT correlation on hidden Business profiles
CREATE OR REPLACE FUNCTION public.is_artist_visible_business_account(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
BEGIN
  IF auth.uid() IS NULL OR p_business_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF public.current_user_role() IS DISTINCT FROM 'artist' THEN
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

-- Hide hidden Businesses from direct Artist SELECT on business_gigs (RPC serves masked gigs safely)
DROP POLICY IF EXISTS "Artists can view open gigs from active businesses" ON public.business_gigs;
CREATE POLICY "Artists can view open gigs from active businesses"
  ON public.business_gigs
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_role() = 'artist'
    AND status = 'open'
    AND moderation_status = 'active'
    AND public.is_artist_visible_business_account(business_id)
  );

-- 4. Hardened Anti-Tampering Trigger on public.business_profiles
CREATE OR REPLACE FUNCTION public.enforce_business_profile_protection()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_role TEXT;
  v_caller_uid  UUID := auth.uid();
BEGIN
  IF v_caller_uid IS NOT NULL THEN
    SELECT p.role INTO v_caller_role
    FROM public.profiles AS p
    WHERE p.id = v_caller_uid;
  END IF;

  IF v_caller_uid IS NOT NULL AND v_caller_role IS DISTINCT FROM 'admin' THEN
    IF NEW.id <> OLD.id THEN
      RAISE EXCEPTION 'Access Denied: Business ID is immutable.' USING ERRCODE = '42501';
    END IF;

    IF OLD.account_status = 'suspended' THEN
      RAISE EXCEPTION 'Access Denied: Your business account is suspended. Contact support for assistance.' USING ERRCODE = '42501';
    END IF;

    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.is_partner IS DISTINCT FROM OLD.is_partner
       OR NEW.partner_approved_at IS DISTINCT FROM OLD.partner_approved_at
       OR NEW.partner_revoked_at IS DISTINCT FROM OLD.partner_revoked_at
       OR NEW.partner_decision_reason IS DISTINCT FROM OLD.partner_decision_reason
       OR NEW.partner_reviewed_by IS DISTINCT FROM OLD.partner_reviewed_by
       OR NEW.partner_reviewed_at IS DISTINCT FROM OLD.partner_reviewed_at
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.moderation_notes IS DISTINCT FROM OLD.moderation_notes THEN
      RAISE EXCEPTION 'Access Denied: Verification, partnership approval, and suspension fields are administrator-managed.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      IF NOT (
        pg_catalog.current_setting('tan.verif_rpc', true) = 'submit'
        AND NEW.verification_status = 'pending'
        AND OLD.verification_status IN ('unverified', 'rejected', 'revoked')
        AND NEW.is_verified = false
        AND OLD.is_verified = false
      ) THEN
        RAISE EXCEPTION 'Access Denied: Verification status transitions require verification submission or administrator review.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF NEW.partner_status IS DISTINCT FROM OLD.partner_status THEN
      IF NOT (
        pg_catalog.current_setting('tan.partner_rpc', true) = 'request'
        AND NEW.partner_status = 'requested'
        AND OLD.partner_status IN ('none', 'rejected', 'revoked')
        AND NEW.is_partner = false
      ) THEN
        RAISE EXCEPTION 'Access Denied: Partnership status transitions require administrator review.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.enforce_business_profile_protection() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_business_profile_protection() FROM PUBLIC, anon, authenticated;

-- 5. Business Owner Partnership Request & Visibility RPCs

CREATE OR REPLACE FUNCTION public.request_business_partnership(
  p_request_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid      UUID := auth.uid();
  v_role     TEXT;
  v_existing RECORD;
  v_note     TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_request_note, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Access Denied: Only Business accounts can request partnership status.' USING ERRCODE = '42501';
  END IF;

  IF v_note IS NOT NULL AND pg_catalog.char_length(v_note) > 1000 THEN
    RAISE EXCEPTION 'Invalid input: Partnership request note cannot exceed 1000 characters.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('biz_partner:' || v_uid::text));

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

  IF v_existing.is_partner = true OR v_existing.partner_status = 'approved' THEN
    RAISE EXCEPTION 'Invalid state: Your business is already an approved Official Partner.' USING ERRCODE = '22023';
  END IF;

  IF v_existing.partner_status = 'requested' THEN
    RAISE EXCEPTION 'Invalid state: A partnership request is already pending administrator review.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.set_config('tan.partner_rpc', 'request', true);

  UPDATE public.business_profiles
  SET
    partner_status       = 'requested',
    partner_requested_at = pg_catalog.now(),
    partner_request_note = v_note,
    is_partner           = false,
    updated_at           = pg_catalog.now()
  WHERE id = v_uid;

  PERFORM pg_catalog.set_config('tan.partner_rpc', '', true);

  RETURN jsonb_build_object(
    'success', true,
    'partner_status', 'requested',
    'partner_requested_at', pg_catalog.now()
  );
END;
$$;

ALTER FUNCTION public.request_business_partnership(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.request_business_partnership(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_business_partnership(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_business_partnership_visibility(
  p_partner_opt_in                  BOOLEAN,
  p_partner_public_directory_opt_in BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid      UUID := auth.uid();
  v_role     TEXT;
  v_existing RECORD;
  v_pub_opt  BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Access Denied: Only Business accounts can update partnership visibility.' USING ERRCODE = '42501';
  END IF;

  IF p_partner_opt_in IS NULL THEN
    RAISE EXCEPTION 'Invalid input: Partnership visibility preference is required.' USING ERRCODE = '22023';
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

  v_pub_opt := COALESCE(p_partner_public_directory_opt_in, v_existing.partner_public_directory_opt_in);

  -- Never alters is_partner, partner_status, or verification state.
  UPDATE public.business_profiles
  SET
    partner_opt_in = p_partner_opt_in,
    partner_opt_in_at = CASE
      WHEN p_partner_opt_in THEN COALESCE(v_existing.partner_opt_in_at, pg_catalog.now())
      ELSE NULL
    END,
    partner_public_directory_opt_in = v_pub_opt,
    partner_public_directory_opt_in_at = CASE
      WHEN v_pub_opt THEN COALESCE(v_existing.partner_public_directory_opt_in_at, pg_catalog.now())
      ELSE NULL
    END,
    updated_at = pg_catalog.now()
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'success', true,
    'partner_opt_in', p_partner_opt_in,
    'partner_public_directory_opt_in', v_pub_opt
  );
END;
$$;

ALTER FUNCTION public.set_business_partnership_visibility(BOOLEAN, BOOLEAN) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.set_business_partnership_visibility(BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_business_partnership_visibility(BOOLEAN, BOOLEAN) TO authenticated;

-- Quick one-click Artist Directory visibility toggle for Business Dashboard
CREATE OR REPLACE FUNCTION public.set_my_artist_directory_visibility(
  p_visible BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid          UUID := auth.uid();
  v_role         TEXT;
  v_existing     RECORD;
  v_consented_at TIMESTAMPTZ;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Access Denied: Only Business accounts can update Artist Directory visibility.' USING ERRCODE = '42501';
  END IF;

  IF p_visible IS NULL THEN
    RAISE EXCEPTION 'Invalid input: Visibility setting is required.' USING ERRCODE = '22023';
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

  v_consented_at := CASE
    WHEN p_visible THEN COALESCE(v_existing.artist_directory_consented_at, pg_catalog.now())
    ELSE NULL
  END;

  UPDATE public.business_profiles
  SET
    artist_directory_visible      = p_visible,
    artist_directory_consented_at = v_consented_at,
    updated_at                    = pg_catalog.now()
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'success', true,
    'artist_directory_visible', p_visible,
    'artist_directory_consented_at', v_consented_at
  );
END;
$$;

ALTER FUNCTION public.set_my_artist_directory_visibility(BOOLEAN) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.set_my_artist_directory_visibility(BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_artist_directory_visibility(BOOLEAN) TO authenticated;

-- 5B. Business Verification Application Submission & Read RPCs (Owner Business Only)
DROP FUNCTION IF EXISTS public.get_my_business_verification_applications();
CREATE OR REPLACE FUNCTION public.get_my_business_verification_applications()
RETURNS TABLE (
  id                      UUID,
  business_id             UUID,
  legal_business_name     TEXT,
  business_category       TEXT,
  registered_city         TEXT,
  registered_address      TEXT,
  official_contact_name   TEXT,
  official_phone          TEXT,
  official_email          TEXT,
  registration_type       TEXT,
  registration_number_ref TEXT,
  supporting_doc_paths    TEXT[],
  applicant_notes         TEXT,
  status                  TEXT,
  admin_decision_notes    TEXT,
  reviewed_at             TIMESTAMPTZ,
  created_at              TIMESTAMPTZ,
  updated_at              TIMESTAMPTZ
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
    RAISE EXCEPTION 'Access Denied: Only Business accounts can view verification applications.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    a.id,
    a.business_id,
    a.legal_business_name,
    a.business_category,
    a.registered_city,
    a.registered_address,
    a.official_contact_name,
    a.official_phone,
    a.official_email,
    a.registration_type,
    a.registration_number_ref,
    a.supporting_doc_paths,
    a.applicant_notes,
    a.status,
    a.admin_decision_notes,
    a.reviewed_at,
    a.created_at,
    a.updated_at
  FROM public.business_verification_applications AS a
  WHERE a.business_id = v_uid
  ORDER BY a.created_at DESC;
END;
$$;

ALTER FUNCTION public.get_my_business_verification_applications() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_my_business_verification_applications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_business_verification_applications() TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_business_verification(
  p_legal_business_name     TEXT,
  p_business_category       TEXT,
  p_registered_city         TEXT,
  p_registered_address      TEXT,
  p_official_contact_name   TEXT,
  p_official_phone          TEXT,
  p_official_email          TEXT,
  p_registration_type       TEXT,
  p_registration_number_ref TEXT,
  p_supporting_doc_paths    TEXT[],
  p_applicant_notes         TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid          UUID := auth.uid();
  v_role         TEXT;
  v_bp           RECORD;
  v_app_id       UUID;
  v_legal_name   TEXT := pg_catalog.btrim(COALESCE(p_legal_business_name, ''));
  v_category     TEXT := pg_catalog.btrim(COALESCE(p_business_category, ''));
  v_city         TEXT := pg_catalog.btrim(COALESCE(p_registered_city, ''));
  v_address      TEXT := pg_catalog.btrim(COALESCE(p_registered_address, ''));
  v_contact_name TEXT := pg_catalog.btrim(COALESCE(p_official_contact_name, ''));
  v_phone        TEXT := pg_catalog.btrim(COALESCE(p_official_phone, ''));
  v_email        TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_official_email, '')));
  v_reg_type     TEXT := pg_catalog.btrim(COALESCE(p_registration_type, ''));
  v_reg_ref      TEXT := pg_catalog.btrim(COALESCE(p_registration_number_ref, ''));
  v_notes        TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_applicant_notes, '')), '');
  v_clean_docs   TEXT[] := ARRAY[]::TEXT[];
  v_doc          TEXT;
  v_doc_regex    TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_uid;
  IF v_role IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Access Denied: Only Business accounts can submit verification applications.' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('biz_verif:' || v_uid::text));

  SELECT * INTO v_bp
  FROM public.business_profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business profile not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_bp.account_status = 'suspended' THEN
    RAISE EXCEPTION 'Access Denied: Suspended business accounts cannot apply for verification.' USING ERRCODE = '42501';
  END IF;

  IF v_bp.is_verified = true OR v_bp.verification_status = 'verified' THEN
    RAISE EXCEPTION 'Your business account is already Verified.' USING ERRCODE = '22023';
  END IF;

  IF v_bp.verification_status IN ('pending', 'under_review')
     OR EXISTS (
       SELECT 1
       FROM public.business_verification_applications AS a
       WHERE a.business_id = v_uid
         AND a.status IN ('pending', 'under_review')
     ) THEN
    RAISE EXCEPTION 'A verification application is already pending or under review.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_legal_name) < 2 OR pg_catalog.char_length(v_legal_name) > 150 THEN
    RAISE EXCEPTION 'Invalid input: Legal business name must be between 2 and 150 characters.' USING ERRCODE = '22023';
  END IF;

  IF v_category NOT IN (
    'restaurant', 'live_music_venue', 'lounge_bar', 'cafe',
    'hotel_resort', 'event_organizer', 'corporate', 'general_business', 'other'
  ) THEN
    RAISE EXCEPTION 'Invalid input: Unsupported business category.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_city) < 2 OR pg_catalog.char_length(v_city) > 100 THEN
    RAISE EXCEPTION 'Invalid input: Registered city must be between 2 and 100 characters.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_address) < 5 OR pg_catalog.char_length(v_address) > 300 THEN
    RAISE EXCEPTION 'Invalid input: Registered address must be between 5 and 300 characters.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_contact_name) < 2 OR pg_catalog.char_length(v_contact_name) > 120 THEN
    RAISE EXCEPTION 'Invalid input: Official contact name must be between 2 and 120 characters.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_phone) < 7 OR pg_catalog.char_length(v_phone) > 25
     OR pg_catalog.char_length(pg_catalog.regexp_replace(v_phone, '[^0-9]', '', 'g')) < 7 THEN
    RAISE EXCEPTION 'Invalid input: Provide a valid official contact phone number.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_email) < 5 OR pg_catalog.char_length(v_email) > 180
     OR v_email !~ '^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'Invalid input: Provide a valid official business email address.' USING ERRCODE = '22023';
  END IF;

  IF v_reg_type NOT IN (
    'gst', 'fssai', 'shop_act', 'msme_udyam', 'company_cin', 'trade_license', 'pan', 'other'
  ) THEN
    RAISE EXCEPTION 'Invalid input: Unsupported business registration type.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_reg_ref) < 3 OR pg_catalog.char_length(v_reg_ref) > 100 THEN
    RAISE EXCEPTION 'Invalid input: Registration reference must be between 3 and 100 characters.' USING ERRCODE = '22023';
  END IF;

  IF v_notes IS NOT NULL AND pg_catalog.char_length(v_notes) > 1000 THEN
    RAISE EXCEPTION 'Invalid input: Additional notes cannot exceed 1000 characters.' USING ERRCODE = '22023';
  END IF;

  IF p_supporting_doc_paths IS NULL
     OR pg_catalog.cardinality(p_supporting_doc_paths) < 1
     OR pg_catalog.cardinality(p_supporting_doc_paths) > 5 THEN
    RAISE EXCEPTION 'Invalid input: Upload between 1 and 5 supporting verification documents.' USING ERRCODE = '22023';
  END IF;

  -- Strict path ownership + extension validation; storage.objects is enforced at upload/download time.
  v_doc_regex := '^' || v_uid::text || '/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(pdf|PDF|jpg|JPG|jpeg|JPEG|png|PNG|webp|WEBP)$';
  FOREACH v_doc IN ARRAY p_supporting_doc_paths LOOP
    IF v_doc IS NULL
       OR v_doc ~ '\s'
       OR v_doc LIKE '%..%'
       OR v_doc LIKE '%://%'
       OR v_doc LIKE '%\\%'
       OR v_doc !~ v_doc_regex THEN
      RAISE EXCEPTION 'Access Denied: Invalid or unauthorized supporting document storage path.' USING ERRCODE = '42501';
    END IF;

    IF v_doc = ANY(v_clean_docs) THEN
      RAISE EXCEPTION 'Invalid input: Duplicate supporting document path detected.' USING ERRCODE = '22023';
    END IF;

    v_clean_docs := pg_catalog.array_append(v_clean_docs, v_doc);
  END LOOP;

  PERFORM pg_catalog.set_config('tan.verif_rpc', 'submit', true);

  UPDATE public.business_profiles
  SET
    verification_status = 'pending',
    is_verified         = false,
    verified_at         = NULL,
    updated_at          = pg_catalog.now()
  WHERE id = v_uid;

  PERFORM pg_catalog.set_config('tan.verif_rpc', '', true);

  INSERT INTO public.business_verification_applications (
    business_id,
    legal_business_name,
    business_category,
    registered_city,
    registered_address,
    official_contact_name,
    official_phone,
    official_email,
    registration_type,
    registration_number_ref,
    supporting_doc_paths,
    applicant_notes,
    status
  ) VALUES (
    v_uid,
    v_legal_name,
    v_category,
    v_city,
    v_address,
    v_contact_name,
    v_phone,
    v_email,
    v_reg_type,
    v_reg_ref,
    v_clean_docs,
    v_notes,
    'pending'
  )
  RETURNING id INTO v_app_id;

  RETURN v_app_id;
END;
$$;

ALTER FUNCTION public.submit_business_verification(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.submit_business_verification(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_business_verification(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT) TO authenticated;

-- 6. Owner-Only Admin Business & Partnership Management RPCs

DROP FUNCTION IF EXISTS public.admin_get_businesses_for_moderation();
CREATE OR REPLACE FUNCTION public.admin_get_businesses_for_moderation()
RETURNS TABLE (
  id                              UUID,
  slug                            TEXT,
  business_name                   TEXT,
  contact_name                    TEXT,
  business_category               TEXT,
  city                            TEXT,
  state                           TEXT,
  public_locality                 TEXT,
  description                     TEXT,
  website_url                     TEXT,
  instagram_url                   TEXT,
  account_status                  TEXT,
  is_verified                     BOOLEAN,
  verification_status             TEXT,
  verified_at                     TIMESTAMPTZ,
  is_partner                      BOOLEAN,
  partner_status                  TEXT,
  partner_requested_at            TIMESTAMPTZ,
  partner_request_note            TEXT,
  partner_opt_in                  BOOLEAN,
  partner_opt_in_at               TIMESTAMPTZ,
  partner_public_directory_opt_in BOOLEAN,
  partner_public_directory_opt_in_at TIMESTAMPTZ,
  partner_approved_at             TIMESTAMPTZ,
  partner_revoked_at              TIMESTAMPTZ,
  partner_decision_reason         TEXT,
  partner_reviewed_at             TIMESTAMPTZ,
  artist_directory_visible        BOOLEAN,
  moderation_notes                TEXT,
  effective_verified              BOOLEAN,
  effective_partner               BOOLEAN,
  open_gig_count                  BIGINT,
  created_at                      TIMESTAMPTZ,
  updated_at                      TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Access Denied: Owner administrator privileges required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    bp.id,
    bp.slug,
    bp.business_name,
    bp.contact_name,
    bp.business_category,
    bp.city,
    bp.state,
    bp.public_locality,
    bp.description,
    bp.website_url,
    bp.instagram_url,
    bp.account_status,
    bp.is_verified,
    bp.verification_status,
    bp.verified_at,
    bp.is_partner,
    bp.partner_status,
    bp.partner_requested_at,
    bp.partner_request_note,
    bp.partner_opt_in,
    bp.partner_opt_in_at,
    bp.partner_public_directory_opt_in,
    bp.partner_public_directory_opt_in_at,
    bp.partner_approved_at,
    bp.partner_revoked_at,
    bp.partner_decision_reason,
    bp.partner_reviewed_at,
    bp.artist_directory_visible,
    bp.moderation_notes,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS effective_verified,
    public.is_effective_partner_business(bp.is_verified, bp.verification_status, bp.is_partner, bp.partner_status, bp.partner_opt_in, bp.account_status) AS effective_partner,
    COALESCE((
      SELECT COUNT(*)
      FROM public.business_gigs AS bg
      WHERE bg.business_id = bp.id
        AND bg.status = 'open'
        AND bg.moderation_status = 'active'
        AND bg.application_deadline > pg_catalog.now()
    ), 0)::BIGINT AS open_gig_count,
    bp.created_at,
    bp.updated_at
  FROM public.business_profiles AS bp
  JOIN public.profiles AS pr
    ON pr.id = bp.id
   AND pr.role = 'business'
  ORDER BY
    CASE
      WHEN bp.verification_status IN ('pending', 'under_review') THEN 0
      WHEN bp.partner_status = 'requested' THEN 1
      ELSE 2
    END,
    bp.updated_at DESC,
    bp.business_name ASC;
END;
$$;

ALTER FUNCTION public.admin_get_businesses_for_moderation() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.admin_get_businesses_for_moderation() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_businesses_for_moderation() TO authenticated;

DROP FUNCTION IF EXISTS public.admin_get_business_verification_applications();
CREATE OR REPLACE FUNCTION public.admin_get_business_verification_applications()
RETURNS TABLE (
  id                          UUID,
  business_id                 UUID,
  business_name               TEXT,
  business_slug               TEXT,
  account_status              TEXT,
  current_verification_status TEXT,
  current_is_verified         BOOLEAN,
  legal_business_name         TEXT,
  business_category           TEXT,
  registered_city             TEXT,
  registered_address          TEXT,
  official_contact_name       TEXT,
  official_phone              TEXT,
  official_email              TEXT,
  registration_type           TEXT,
  registration_number_ref     TEXT,
  supporting_doc_paths        TEXT[],
  applicant_notes             TEXT,
  status                      TEXT,
  admin_decision_notes        TEXT,
  reviewed_at                 TIMESTAMPTZ,
  created_at                  TIMESTAMPTZ,
  updated_at                  TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Access Denied: Owner administrator privileges required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    a.id,
    a.business_id,
    bp.business_name,
    bp.slug AS business_slug,
    bp.account_status,
    bp.verification_status AS current_verification_status,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS current_is_verified,
    a.legal_business_name,
    a.business_category,
    a.registered_city,
    a.registered_address,
    a.official_contact_name,
    a.official_phone,
    a.official_email,
    a.registration_type,
    a.registration_number_ref,
    a.supporting_doc_paths,
    a.applicant_notes,
    a.status,
    a.admin_decision_notes,
    a.reviewed_at,
    a.created_at,
    a.updated_at
  FROM public.business_verification_applications AS a
  JOIN public.business_profiles AS bp ON bp.id = a.business_id
  JOIN public.profiles AS pr
    ON pr.id = bp.id
   AND pr.role = 'business'
  ORDER BY
    CASE a.status
      WHEN 'pending' THEN 0
      WHEN 'under_review' THEN 1
      WHEN 'approved' THEN 2
      WHEN 'rejected' THEN 3
      WHEN 'revoked' THEN 4
      ELSE 5
    END,
    a.created_at DESC;
END;
$$;

ALTER FUNCTION public.admin_get_business_verification_applications() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.admin_get_business_verification_applications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_business_verification_applications() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_moderate_business(
  p_business_id UUID,
  p_action      TEXT,
  p_reason      TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id                UUID := auth.uid();
  v_admin_email             TEXT;
  v_admin_name              TEXT;
  v_reason                  TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), '');
  v_bp                      RECORD;
  v_new_account_status      TEXT;
  v_new_is_verified         BOOLEAN;
  v_new_ver_status          TEXT;
  v_new_verified_at         TIMESTAMPTZ;
  v_new_is_partner          BOOLEAN;
  v_new_partner_status      TEXT;
  v_new_partner_approved_at TIMESTAMPTZ;
  v_new_partner_revoked_at  TIMESTAMPTZ;
  v_new_partner_reason      TEXT;
  v_new_partner_rev_by      UUID;
  v_new_partner_rev_at      TIMESTAMPTZ;
  v_new_mod_notes           TEXT;
  v_partner_auto_revoked    BOOLEAN := false;
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Access Denied: Owner administrator privileges required.' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'Invalid input: Business ID is required.' USING ERRCODE = '22023';
  END IF;

  SELECT p.full_name, u.email
  INTO v_admin_name, v_admin_email
  FROM public.profiles AS p
  JOIN auth.users AS u ON u.id = p.id
  WHERE p.id = v_admin_id;

  IF v_admin_email IS NULL OR pg_catalog.btrim(v_admin_email) = ''
     OR v_admin_name IS NULL OR pg_catalog.btrim(v_admin_name) = '' THEN
    RAISE EXCEPTION 'Security Exception: Unable to resolve verified administrator identity for ID %', v_admin_id
      USING ERRCODE = '28000';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('admin_biz:' || p_business_id::text));

  SELECT bp.*
  INTO v_bp
  FROM public.business_profiles AS bp
  JOIN public.profiles AS pr
    ON pr.id = bp.id
   AND pr.role = 'business'
  WHERE bp.id = p_business_id
  FOR UPDATE OF bp;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business profile not found.' USING ERRCODE = 'P0002';
  END IF;

  v_new_account_status      := v_bp.account_status;
  v_new_is_verified         := v_bp.is_verified;
  v_new_ver_status          := v_bp.verification_status;
  v_new_verified_at         := v_bp.verified_at;
  v_new_is_partner          := v_bp.is_partner;
  v_new_partner_status      := v_bp.partner_status;
  v_new_partner_approved_at := v_bp.partner_approved_at;
  v_new_partner_revoked_at  := v_bp.partner_revoked_at;
  v_new_partner_reason      := v_bp.partner_decision_reason;
  v_new_partner_rev_by      := v_bp.partner_reviewed_by;
  v_new_partner_rev_at      := v_bp.partner_reviewed_at;
  v_new_mod_notes           := v_bp.moderation_notes;

  IF p_action = 'verify_business' THEN
    IF v_bp.account_status <> 'active' THEN
      RAISE EXCEPTION 'Action Denied: Suspended business accounts cannot be verified.' USING ERRCODE = '22023';
    END IF;
    v_new_is_verified := true;
    v_new_ver_status  := 'verified';
    v_new_verified_at := pg_catalog.now();
    IF v_reason IS NOT NULL THEN
      v_new_mod_notes := v_reason;
    END IF;

  ELSIF p_action = 'review_business_verification' THEN
    IF v_bp.account_status <> 'active' THEN
      RAISE EXCEPTION 'Action Denied: Suspended business accounts cannot be reviewed for verification.' USING ERRCODE = '22023';
    END IF;
    IF v_bp.is_verified = true OR v_bp.verification_status = 'verified' THEN
      RAISE EXCEPTION 'Action Denied: Business account is already Verified.' USING ERRCODE = '22023';
    END IF;
    IF v_bp.verification_status IS DISTINCT FROM 'pending'
       OR NOT EXISTS (
         SELECT 1
         FROM public.business_verification_applications AS a
         WHERE a.business_id = p_business_id
           AND a.status = 'pending'
       ) THEN
      RAISE EXCEPTION 'Action Denied: Only Pending verification applications can be marked Under Review.' USING ERRCODE = '22023';
    END IF;
    v_new_is_verified := false;
    v_new_ver_status  := 'under_review';
    v_new_verified_at := NULL;
    IF v_reason IS NOT NULL THEN
      v_new_mod_notes := v_reason;
    END IF;

  ELSIF p_action = 'reject_business_verification' THEN
    IF v_reason IS NULL OR pg_catalog.char_length(v_reason) < 5 THEN
      RAISE EXCEPTION 'A specific reason (at least 5 characters) is mandatory when rejecting a verification application.'
        USING ERRCODE = '23514';
    END IF;
    IF v_bp.is_verified = true OR v_bp.verification_status = 'verified' THEN
      RAISE EXCEPTION 'Action Denied: Verified businesses must use Revoke Verification rather than Reject Verification.'
        USING ERRCODE = '22023';
    END IF;
    IF v_bp.verification_status NOT IN ('pending', 'under_review') THEN
      RAISE EXCEPTION 'Action Denied: Only Pending or Under Review verification applications can be rejected.'
        USING ERRCODE = '22023';
    END IF;
    v_new_is_verified := false;
    v_new_ver_status  := 'rejected';
    v_new_verified_at := NULL;
    v_new_mod_notes   := v_reason;

  ELSIF p_action = 'unverify_business' THEN
    IF v_reason IS NULL OR pg_catalog.char_length(v_reason) < 5 THEN
      RAISE EXCEPTION 'A specific reason (at least 5 characters) is mandatory when revoking verification.'
        USING ERRCODE = '23514';
    END IF;
    v_new_is_verified := false;
    v_new_ver_status  := 'revoked';
    v_new_verified_at := NULL;
    v_new_mod_notes   := v_reason;

    IF v_bp.is_partner = true OR v_bp.partner_status = 'approved' THEN
      v_partner_auto_revoked   := true;
      v_new_is_partner         := false;
      v_new_partner_status     := 'revoked';
      v_new_partner_revoked_at := pg_catalog.now();
      v_new_partner_reason     := pg_catalog.left('Verification revoked: ' || v_reason, 1000);
      v_new_partner_rev_by     := v_admin_id;
      v_new_partner_rev_at     := pg_catalog.now();
    END IF;

  ELSIF p_action = 'suspend_business' THEN
    IF v_reason IS NULL OR pg_catalog.char_length(v_reason) < 5 THEN
      RAISE EXCEPTION 'A specific reason (at least 5 characters) is mandatory when suspending a business account.'
        USING ERRCODE = '23514';
    END IF;
    v_new_account_status := 'suspended';
    v_new_mod_notes      := v_reason;

    IF v_bp.is_partner = true OR v_bp.partner_status = 'approved' THEN
      v_partner_auto_revoked   := true;
      v_new_is_partner         := false;
      v_new_partner_status     := 'revoked';
      v_new_partner_revoked_at := pg_catalog.now();
      v_new_partner_reason     := pg_catalog.left('Account suspended: ' || v_reason, 1000);
      v_new_partner_rev_by     := v_admin_id;
      v_new_partner_rev_at     := pg_catalog.now();
    END IF;

  ELSIF p_action = 'reinstate_business' THEN
    v_new_account_status := 'active';
    IF v_reason IS NOT NULL THEN
      v_new_mod_notes := v_reason;
    END IF;

  ELSIF p_action = 'approve_partnership' THEN
    IF v_bp.account_status <> 'active' THEN
      RAISE EXCEPTION 'Action Denied: Suspended business accounts cannot be approved as Official Partners.' USING ERRCODE = '22023';
    END IF;
    IF v_bp.is_verified IS DISTINCT FROM true OR v_bp.verification_status IS DISTINCT FROM 'verified' THEN
      RAISE EXCEPTION 'Action Denied: Business must be a Verified Business before Official Partnership can be approved.' USING ERRCODE = '22023';
    END IF;
    v_new_is_partner          := true;
    v_new_partner_status      := 'approved';
    v_new_partner_approved_at := pg_catalog.now();
    v_new_partner_revoked_at  := NULL;
    v_new_partner_reason      := v_reason;
    v_new_partner_rev_by      := v_admin_id;
    v_new_partner_rev_at      := pg_catalog.now();

  ELSIF p_action = 'reject_partnership' THEN
    IF v_reason IS NULL OR pg_catalog.char_length(v_reason) < 5 THEN
      RAISE EXCEPTION 'A specific reason (at least 5 characters) is mandatory when rejecting a partnership request.'
        USING ERRCODE = '23514';
    END IF;
    IF v_bp.is_partner = true OR v_bp.partner_status = 'approved' THEN
      RAISE EXCEPTION 'Action Denied: Active partnerships must be revoked rather than rejected.' USING ERRCODE = '22023';
    END IF;
    v_new_is_partner     := false;
    v_new_partner_status := 'rejected';
    v_new_partner_reason := v_reason;
    v_new_partner_rev_by := v_admin_id;
    v_new_partner_rev_at := pg_catalog.now();

  ELSIF p_action = 'revoke_partnership' THEN
    IF v_reason IS NULL OR pg_catalog.char_length(v_reason) < 5 THEN
      RAISE EXCEPTION 'A specific reason (at least 5 characters) is mandatory when revoking partnership status.'
        USING ERRCODE = '23514';
    END IF;
    IF v_bp.is_partner IS DISTINCT FROM true AND v_bp.partner_status IS DISTINCT FROM 'approved' THEN
      RAISE EXCEPTION 'Action Denied: Business does not hold an active Official Partnership to revoke.' USING ERRCODE = '22023';
    END IF;
    v_new_is_partner         := false;
    v_new_partner_status     := 'revoked';
    v_new_partner_revoked_at := pg_catalog.now();
    v_new_partner_reason     := v_reason;
    v_new_partner_rev_by     := v_admin_id;
    v_new_partner_rev_at     := pg_catalog.now();

  ELSE
    RAISE EXCEPTION 'Invalid moderation action: %', p_action USING ERRCODE = '22023';
  END IF;

  IF v_reason IS NOT NULL AND pg_catalog.char_length(v_reason) > 1000 THEN
    RAISE EXCEPTION 'Invalid input: Moderation reason cannot exceed 1000 characters.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.business_profiles
  SET
    account_status          = v_new_account_status,
    is_verified             = v_new_is_verified,
    verification_status     = v_new_ver_status,
    verified_at             = v_new_verified_at,
    is_partner              = v_new_is_partner,
    partner_status          = v_new_partner_status,
    partner_approved_at     = v_new_partner_approved_at,
    partner_revoked_at      = v_new_partner_revoked_at,
    partner_decision_reason = v_new_partner_reason,
    partner_reviewed_by     = v_new_partner_rev_by,
    partner_reviewed_at     = v_new_partner_rev_at,
    moderation_notes        = v_new_mod_notes,
    updated_at              = pg_catalog.now()
  WHERE id = p_business_id;

  IF p_action = 'review_business_verification' THEN
    UPDATE public.business_verification_applications
    SET
      status               = 'under_review',
      admin_reviewer_id    = v_admin_id,
      admin_decision_notes = COALESCE(v_reason, admin_decision_notes),
      reviewed_at          = pg_catalog.now()
    WHERE business_id = p_business_id
      AND status = 'pending';
  ELSIF p_action = 'verify_business' THEN
    UPDATE public.business_verification_applications
    SET
      status               = 'approved',
      admin_reviewer_id    = v_admin_id,
      admin_decision_notes = v_reason,
      reviewed_at          = pg_catalog.now()
    WHERE business_id = p_business_id
      AND status IN ('pending', 'under_review');
  ELSIF p_action = 'reject_business_verification' THEN
    UPDATE public.business_verification_applications
    SET
      status               = 'rejected',
      admin_reviewer_id    = v_admin_id,
      admin_decision_notes = v_reason,
      reviewed_at          = pg_catalog.now()
    WHERE business_id = p_business_id
      AND status IN ('pending', 'under_review');
  ELSIF p_action = 'unverify_business' THEN
    UPDATE public.business_verification_applications
    SET
      status               = 'revoked',
      admin_reviewer_id    = v_admin_id,
      admin_decision_notes = v_reason,
      reviewed_at          = pg_catalog.now()
    WHERE business_id = p_business_id
      AND status IN ('approved', 'pending', 'under_review');
  END IF;

  INSERT INTO public.admin_business_audit_logs (
    admin_id,
    admin_email,
    admin_name,
    target_business_id,
    target_business_name,
    action,
    reason,
    details
  ) VALUES (
    v_admin_id,
    v_admin_email,
    v_admin_name,
    p_business_id,
    v_bp.business_name,
    p_action,
    v_reason,
    jsonb_build_object(
      'target_business_id', p_business_id,
      'previous_account_status', v_bp.account_status,
      'new_account_status', v_new_account_status,
      'previous_verified', v_bp.is_verified,
      'new_verified', v_new_is_verified,
      'previous_verification_status', v_bp.verification_status,
      'new_verification_status', v_new_ver_status,
      'previous_is_partner', v_bp.is_partner,
      'new_is_partner', v_new_is_partner,
      'previous_partner_status', v_bp.partner_status,
      'new_partner_status', v_new_partner_status,
      'partner_opt_in', v_bp.partner_opt_in,
      'partner_auto_revoked', v_partner_auto_revoked,
      'reason', v_reason
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'business_id', p_business_id,
    'action', p_action,
    'account_status', v_new_account_status,
    'is_verified', v_new_is_verified,
    'verification_status', v_new_ver_status,
    'is_partner', v_new_is_partner,
    'partner_status', v_new_partner_status
  );
END;
$$;

ALTER FUNCTION public.admin_moderate_business(UUID, TEXT, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.admin_moderate_business(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_moderate_business(UUID, TEXT, TEXT) TO authenticated;

-- 7. Recreate Consumer RPCs with Authoritative Trust Badges & Zero-Leak Visibility Masking

DROP FUNCTION IF EXISTS public.get_my_business_profile();
CREATE OR REPLACE FUNCTION public.get_my_business_profile()
RETURNS TABLE (
  id                                 UUID,
  business_name                      TEXT,
  contact_name                       TEXT,
  slug                               TEXT,
  business_category                  TEXT,
  city                               TEXT,
  state                              TEXT,
  public_locality                    TEXT,
  description                        TEXT,
  website_url                        TEXT,
  instagram_url                      TEXT,
  artist_directory_visible           BOOLEAN,
  artist_directory_consented_at      TIMESTAMPTZ,
  is_verified                        BOOLEAN,
  verification_status                TEXT,
  verified_at                        TIMESTAMPTZ,
  verification_decision_reason       TEXT,
  is_partner                         BOOLEAN,
  partner_status                     TEXT,
  partner_requested_at               TIMESTAMPTZ,
  partner_request_note               TEXT,
  partner_opt_in                     BOOLEAN,
  partner_opt_in_at                  TIMESTAMPTZ,
  partner_public_directory_opt_in    BOOLEAN,
  partner_public_directory_opt_in_at TIMESTAMPTZ,
  partner_approved_at                TIMESTAMPTZ,
  partner_revoked_at                 TIMESTAMPTZ,
  partner_decision_reason            TEXT,
  partner_badge_active               BOOLEAN,
  account_status                     TEXT,
  updated_at                         TIMESTAMPTZ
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
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS is_verified,
    bp.verification_status,
    bp.verified_at,
    CASE
      WHEN bp.verification_status IN ('rejected', 'revoked') THEN bp.moderation_notes
      ELSE NULL
    END AS verification_decision_reason,
    (
      public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status)
      AND COALESCE(bp.is_partner, false) = true
      AND bp.partner_status = 'approved'
    ) AS is_partner,
    bp.partner_status,
    bp.partner_requested_at,
    bp.partner_request_note,
    bp.partner_opt_in,
    bp.partner_opt_in_at,
    bp.partner_public_directory_opt_in,
    bp.partner_public_directory_opt_in_at,
    bp.partner_approved_at,
    bp.partner_revoked_at,
    bp.partner_decision_reason,
    (
      public.is_effective_partner_business(
        bp.is_verified,
        bp.verification_status,
        bp.is_partner,
        bp.partner_status,
        bp.partner_opt_in,
        bp.account_status
      )
      AND bp.artist_directory_visible = true
    ) AS partner_badge_active,
    bp.account_status,
    bp.updated_at
  FROM public.business_profiles AS bp
  WHERE bp.id = v_uid;
END;
$$;

ALTER FUNCTION public.get_my_business_profile() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_my_business_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_business_profile() TO authenticated;

DROP FUNCTION IF EXISTS public.get_artist_business_directory(TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER);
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

DROP FUNCTION IF EXISTS public.get_artist_business_profile(TEXT);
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

DROP FUNCTION IF EXISTS public.get_artist_business_directory_gigs(UUID);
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

-- Zero-leak masking in Business Gig Discovery when bp.artist_directory_visible = false
DROP FUNCTION IF EXISTS public.get_artist_business_gigs(TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, TEXT);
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
  LEFT JOIN public.business_gig_applications AS app
    ON app.gig_id = g.id AND app.artist_id = v_uid
  WHERE g.status = 'open'
    AND g.moderation_status = 'active'
    AND bp.account_status = 'active'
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
      OR (bp.artist_directory_visible = true AND bp.business_name ILIKE '%' || pg_catalog.btrim(p_query) || '%')
    )
  ORDER BY g.published_at DESC;
END;
$$;

ALTER FUNCTION public.get_artist_business_gigs(TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_business_gigs(TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_artist_business_gigs(TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, TEXT) TO authenticated;

DROP FUNCTION IF EXISTS public.get_artist_business_gig_detail(UUID);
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
      (g.status = 'open' AND bp.account_status = 'active')
      OR app.id IS NOT NULL
    );
END;
$$;

ALTER FUNCTION public.get_artist_business_gig_detail(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_artist_business_gig_detail(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_artist_business_gig_detail(UUID) TO authenticated;

DROP FUNCTION IF EXISTS public.get_artist_gig_applications();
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
    CASE WHEN g.moderation_status = 'removed' THEN 'Removed Business Listing' ELSE g.title END AS gig_title,
    g.artist_category,
    g.event_date,
    g.event_start_time,
    g.event_end_time,
    g.city,
    CASE WHEN g.moderation_status = 'removed' THEN '' ELSE g.venue_location END AS venue_location,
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

DROP FUNCTION IF EXISTS public.get_business_posted_gigs();
CREATE OR REPLACE FUNCTION public.get_business_posted_gigs()
RETURNS TABLE (
  id                     UUID,
  business_id            UUID,
  business_name          TEXT,
  business_verified      BOOLEAN,
  business_partnered     BOOLEAN,
  business_suspended     BOOLEAN,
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
  moderation_status      TEXT,
  moderation_reason      TEXT,
  published_at           TIMESTAMPTZ,
  created_at             TIMESTAMPTZ,
  updated_at             TIMESTAMPTZ,
  total_applicants       INTEGER,
  shortlisted_count      INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_biz_id UUID := auth.uid();
  v_role   TEXT;
BEGIN
  IF v_biz_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT p.role INTO v_role FROM public.profiles AS p WHERE p.id = v_biz_id;
  IF v_role IS DISTINCT FROM 'business' THEN
    RAISE EXCEPTION 'Access Denied: Only business accounts can view posted business gigs.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    g.id,
    g.business_id,
    COALESCE(NULLIF(pg_catalog.btrim(bp.business_name), ''), 'Business Account') AS business_name,
    public.is_effective_verified_business(bp.is_verified, bp.verification_status, bp.account_status) AS business_verified,
    public.is_effective_partner_business(
      bp.is_verified,
      bp.verification_status,
      bp.is_partner,
      bp.partner_status,
      bp.partner_opt_in,
      bp.account_status
    ) AS business_partnered,
    COALESCE(bp.account_status = 'suspended', false) AS business_suspended,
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
    g.status,
    g.moderation_status,
    g.moderation_reason,
    g.published_at,
    g.created_at,
    g.updated_at,
    COUNT(a.id)::INTEGER AS total_applicants,
    COUNT(a.id) FILTER (WHERE a.status = 'shortlisted')::INTEGER AS shortlisted_count
  FROM public.business_gigs AS g
  LEFT JOIN public.business_profiles AS bp ON bp.id = g.business_id
  LEFT JOIN public.business_gig_applications AS a ON a.gig_id = g.id
  WHERE g.business_id = v_biz_id
  GROUP BY
    g.id,
    bp.business_name,
    bp.is_verified,
    bp.verification_status,
    bp.is_partner,
    bp.partner_status,
    bp.partner_opt_in,
    bp.account_status
  ORDER BY
    CASE WHEN g.status = 'open' THEN 0 WHEN g.status = 'closed' THEN 1 ELSE 2 END,
    g.created_at DESC;
END;
$$;

ALTER FUNCTION public.get_business_posted_gigs() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_business_posted_gigs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_posted_gigs() TO authenticated;

COMMIT;
