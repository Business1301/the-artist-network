/**
 * The Artist Network — Phase 6B-1: Business Gigs & Artist Applications
 * Shared TypeScript Types & Safe Formatting Utilities
 */

export const GIG_ARTIST_CATEGORIES = [
  "Singers & Vocalists",
  "DJs & Electronic Music",
  "Live Bands & Instrumentalists",
  "Stand-up Comedians",
  "Dancers & Choreographers",
  "Painters & Visual Artists",
  "Magicians & Illusionists",
  "Anchors & Event Hosts",
  "Classical & Folk Artists",
  "Multiple Categories / Open",
] as const;

export type CompensationType = "fixed" | "range" | "negotiable";
export type GigStatus = "open" | "closed" | "withdrawn";
export type GigModerationStatus = "active" | "removed";
export type GigApplicationStatus = "submitted" | "shortlisted" | "rejected" | "withdrawn";

export interface BusinessPostedGig {
  id: string;
  business_id: string;
  business_name: string;
  business_verified: boolean;
  business_partnered: boolean;
  business_suspended: boolean;
  title: string;
  artist_category: string;
  description: string;
  requirements: string | null;
  event_date: string; // YYYY-MM-DD
  event_start_time: string; // HH:MM:SS or HH:MM
  event_end_time: string | null;
  city: string;
  venue_location: string;
  compensation_type: CompensationType;
  budget_min: number | null;
  budget_max: number | null;
  application_deadline: string; // ISO timestamptz
  status: GigStatus;
  moderation_status: GigModerationStatus;
  moderation_reason: string | null;
  published_at: string;
  created_at: string;
  updated_at: string;
  total_applicants: number;
  shortlisted_count: number;
}

export interface ArtistVisibleGig {
  id: string;
  business_id: string | null;
  business_slug: string | null;
  business_name: string;
  business_verified: boolean;
  business_partnered: boolean;
  business_category: string;
  title: string;
  artist_category: string;
  description: string;
  requirements: string | null;
  event_date: string;
  event_start_time: string;
  event_end_time: string | null;
  city: string;
  venue_location: string;
  compensation_type: CompensationType;
  budget_min: number | null;
  budget_max: number | null;
  application_deadline: string;
  published_at: string;
  my_application_id: string | null;
  my_application_status: GigApplicationStatus | null;
}

export interface ArtistGigDetail extends ArtistVisibleGig {
  business_active: boolean;
  status: GigStatus;
  my_pitch_message: string | null;
  my_proposed_fee: number | null;
  my_business_feedback: string | null;
}

export type PartnershipStatus =
  | "none"
  | "requested"
  | "approved"
  | "rejected"
  | "revoked";

export type AdminBusinessModerationAction =
  | "verify_business"
  | "review_business_verification"
  | "reject_business_verification"
  | "unverify_business"
  | "suspend_business"
  | "reinstate_business"
  | "approve_partnership"
  | "reject_partnership"
  | "revoke_partnership";

export type BusinessVerificationStatus =
  | "unverified"
  | "pending"
  | "under_review"
  | "verified"
  | "rejected"
  | "revoked";

export type BusinessVerificationAppStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "revoked"
  | "superseded";

export type BusinessRegistrationType =
  | "gst"
  | "fssai"
  | "shop_act"
  | "msme_udyam"
  | "company_cin"
  | "trade_license"
  | "pan"
  | "other";

export const BUSINESS_REGISTRATION_TYPE_LABELS: Record<
  BusinessRegistrationType,
  string
> = {
  gst: "GSTIN Registration",
  fssai: "FSSAI Food License",
  shop_act: "Shop & Establishment Certificate",
  msme_udyam: "MSME / Udyam Certificate",
  company_cin: "Company Incorporation (CIN / LLPIN)",
  trade_license: "Municipal Trade License",
  pan: "Business PAN / Tax ID",
  other: "Other Official Registration",
};

export const BUSINESS_VERIFICATION_STATUS_META: Record<
  BusinessVerificationStatus,
  { label: string; description: string }
> = {
  unverified: {
    label: "Not Submitted",
    description:
      "Submit your official business registration details and supporting documents to apply for the Verified Business badge.",
  },
  pending: {
    label: "Pending",
    description:
      "Your verification application and supporting documents have been submitted and are awaiting Platform Owner review.",
  },
  under_review: {
    label: "Under Review",
    description:
      "The Platform Owner is currently reviewing your submitted registration details and supporting documents.",
  },
  verified: {
    label: "Verified",
    description:
      "Your business registration has been verified by the Platform Owner. Your Verified Business badge is active.",
  },
  rejected: {
    label: "Rejected",
    description:
      "Your previous verification request was rejected. Review the feedback below and resubmit with updated documentation.",
  },
  revoked: {
    label: "Revoked",
    description:
      "Your verification badge was revoked by the Platform Owner. Review the reason below and resubmit when eligible.",
  },
};

export const PARTNERSHIP_DISCLAIMER =
  "Official Partnered Business recognition reflects platform partnership approval. It does not guarantee payment, booking fulfillment, or event outcomes.";

export interface ArtistGigApplicationItem {
  application_id: string;
  gig_id: string;
  gig_title: string;
  artist_category: string;
  event_date: string;
  event_start_time: string;
  event_end_time: string | null;
  city: string;
  venue_location: string;
  compensation_type: CompensationType;
  budget_min: number | null;
  budget_max: number | null;
  application_deadline: string;
  gig_status: GigStatus;
  gig_moderation_status: GigModerationStatus;
  business_slug: string | null;
  business_name: string;
  business_verified: boolean;
  business_partnered: boolean;
  business_suspended: boolean;
  pitch_message: string;
  proposed_fee: number | null;
  application_status: GigApplicationStatus;
  business_feedback: string | null;
  reviewed_at: string | null;
  applied_at: string;
}

export interface BusinessGigApplicantItem {
  application_id: string;
  gig_id: string;
  artist_id: string;
  stage_name: string;
  artist_slug: string;
  artist_category: string;
  artist_city: string;
  profile_image_url: string | null;
  artist_verified: boolean;
  profile_status: string;
  pitch_message: string;
  proposed_fee: number | null;
  status: GigApplicationStatus;
  business_feedback: string | null;
  reviewed_at: string | null;
  created_at: string;
}

// ============================================================================
// Artist-Only Business Directory & Venue Profile Types
// ============================================================================

export type BusinessCategory =
  | "restaurant"
  | "live_music_venue"
  | "lounge_bar"
  | "cafe"
  | "hotel_resort"
  | "event_organizer"
  | "corporate"
  | "general_business"
  | "other";

export const BUSINESS_CATEGORY_LABELS: Record<string, string> = {
  restaurant: "Restaurant",
  live_music_venue: "Live Music Venue",
  lounge_bar: "Lounge & Bar",
  cafe: "Café",
  hotel_resort: "Hotel & Resort",
  event_organizer: "Event Organizer",
  corporate: "Corporate",
  general_business: "General Business",
  other: "Other",
};

/** Strictly public-safe projection returned by get_artist_business_directory RPC */
export interface ActiveBusinessForArtist {
  id: string;
  slug: string;
  business_name: string;
  business_category: string;
  city: string | null;
  state: string | null;
  public_locality: string | null;
  description: string | null;
  logo_url: string | null;
  website_url: string | null;
  instagram_url: string | null;
  is_verified: boolean;
  is_partner: boolean;
  open_gig_count: number;
  next_gig_date: string | null; // YYYY-MM-DD
}

/** Public-safe Business profile returned by get_artist_business_profile RPC */
export interface BusinessPublicProfile
  extends Omit<ActiveBusinessForArtist, "open_gig_count" | "next_gig_date"> {
  cover_image_url: string | null;
}

/** Business owner's own dashboard profile & visibility/partnership state */
export interface BusinessOwnProfile {
  id: string;
  business_name: string;
  contact_name: string;
  slug: string | null;
  business_category: string;
  city: string | null;
  state: string | null;
  public_locality: string | null;
  description: string | null;
  website_url: string | null;
  instagram_url: string | null;
  artist_directory_visible: boolean;
  artist_directory_consented_at: string | null;
  is_verified: boolean;
  verification_status: BusinessVerificationStatus;
  verified_at: string | null;
  verification_decision_reason: string | null;
  is_partner: boolean;
  partner_status: PartnershipStatus;
  partner_requested_at: string | null;
  partner_request_note: string | null;
  partner_opt_in: boolean;
  partner_opt_in_at: string | null;
  partner_public_directory_opt_in: boolean;
  partner_public_directory_opt_in_at: string | null;
  partner_approved_at: string | null;
  partner_revoked_at: string | null;
  partner_decision_reason: string | null;
  partner_badge_active: boolean;
  account_status: string;
  updated_at: string;
}

export interface AdminBusinessModerationItem {
  id: string;
  slug: string | null;
  business_name: string;
  contact_name: string;
  business_category: string;
  city: string | null;
  state: string | null;
  public_locality: string | null;
  description: string | null;
  website_url: string | null;
  instagram_url: string | null;
  account_status: string;
  is_verified: boolean;
  verification_status: BusinessVerificationStatus;
  verified_at: string | null;
  is_partner: boolean;
  partner_status: PartnershipStatus;
  partner_requested_at: string | null;
  partner_request_note: string | null;
  partner_opt_in: boolean;
  partner_opt_in_at: string | null;
  partner_public_directory_opt_in: boolean;
  partner_public_directory_opt_in_at: string | null;
  partner_approved_at: string | null;
  partner_revoked_at: string | null;
  partner_decision_reason: string | null;
  partner_reviewed_at: string | null;
  artist_directory_visible: boolean;
  moderation_notes: string | null;
  effective_verified: boolean;
  effective_partner: boolean;
  open_gig_count: number;
  created_at: string;
  updated_at: string;
}

export interface BusinessVerificationApplication {
  id: string;
  business_id: string;
  legal_business_name: string;
  business_category: BusinessCategory | string;
  registered_city: string;
  registered_address: string;
  official_contact_name: string;
  official_phone: string;
  official_email: string;
  registration_type: BusinessRegistrationType | string;
  registration_number_ref: string;
  supporting_doc_paths: string[];
  applicant_notes: string | null;
  status: BusinessVerificationAppStatus;
  admin_decision_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminBusinessVerificationApplication
  extends BusinessVerificationApplication {
  business_name: string;
  business_slug: string | null;
  account_status: string;
  current_verification_status: BusinessVerificationStatus;
  current_is_verified: boolean;
}

export interface AdminBusinessAuditRecord {
  id: string;
  admin_id: string | null;
  admin_email: string;
  admin_name: string;
  target_business_id: string;
  target_business_name: string;
  action: AdminBusinessModerationAction;
  reason: string | null;
  details: {
    previous_account_status?: string;
    new_account_status?: string;
    previous_verified?: boolean;
    new_verified?: boolean;
    previous_verification_status?: string;
    new_verification_status?: string;
    previous_is_partner?: boolean;
    new_is_partner?: boolean;
    previous_partner_status?: string;
    new_partner_status?: string;
    partner_opt_in?: boolean;
    partner_auto_revoked?: boolean;
    reason?: string | null;
    [key: string]: unknown;
  };
  created_at: string;
}

export interface BusinessDirectoryFilterParams {
  search?: string;
  category?: string;
  city?: string;
  hasOpenGigs?: boolean | null;
}

/** Sanitizes external URLs before rendering anchors so javascript:/data: URIs never pass */
export function sanitizeHttpsUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export type ArtistOpportunityViewerState =
  | "unauthenticated"
  | "non_artist"
  | "unverified_artist"
  | "verified_artist";

export interface ArtistEligibilityState {
  canApply: boolean;
  canDiscoverBusinesses?: boolean;
  isVerified?: boolean;
  profileStatus: string | null;
  message?: string;
}

export interface GigActionResult<T = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
  validationErrors?: Record<string, string[]>;
}

export interface GigFilterParams {
  category?: string;
  city?: string;
  dateFrom?: string;
  dateTo?: string;
  minBudget?: number | null;
  maxBudget?: number | null;
  query?: string;
}

/** Today's calendar date YYYY-MM-DD in Asia/Kolkata (IST) */
export function getTodayIstDateStr(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

/** Max event calendar date YYYY-MM-DD (+730 days in IST) */
export function getMaxEventIstDateStr(): string {
  const now = new Date();
  const future = new Date(now.getTime() + 730 * 86400000);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(future);
}

/** Convert an ISO UTC string to an IST YYYY-MM-DD calendar string */
export function toIstDateStr(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Convert IST `datetime-local` input (`YYYY-MM-DDTHH:mm`) to ISO string with +05:30 offset */
export function istLocalInputToIso(localDateTime: string): string {
  const trimmed = localDateTime.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const base = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    return `${base}+05:30`;
  }
  return trimmed;
}

/** Convert ISO string to IST `YYYY-MM-DDTHH:mm` for datetime-local inputs */
export function isoToIstLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

/** Format compensation in INR consistently */
export function formatGigBudgetInr(
  type: CompensationType,
  min: number | null,
  max: number | null
): string {
  const fmt = (n: number) => `₹${Number(n).toLocaleString("en-IN")}`;
  if (type === "fixed" && min !== null) {
    return `${fmt(min)} (Fixed)`;
  }
  if (type === "range" && min !== null && max !== null) {
    return `${fmt(min)} – ${fmt(max)}`;
  }
  if (min !== null && max !== null && max > min) {
    return `${fmt(min)} – ${fmt(max)} (Negotiable)`;
  }
  if (min !== null && min > 0) {
    return `From ${fmt(min)} (Negotiable)`;
  }
  return "Negotiable / Discuss with Venue";
}

/** Format HH:MM(:SS) cleanly for display */
export function formatTime12h(timeStr: string | null | undefined): string {
  if (!timeStr) return "";
  const [hStr, mStr] = timeStr.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Format YYYY-MM-DD nicely in Indian English */
export function formatEventDateIst(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Format ISO timestamptz in IST */
export function formatDeadlineIst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }) + " IST";
}
