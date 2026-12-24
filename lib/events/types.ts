/**
 * Shared TypeScript types & deterministic IST/timezone formatting utilities
 * for The Artist Network Local Events feature.
 */

export const LOCAL_EVENT_CATEGORIES = [
  "Live Music",
  "DJ Night",
  "Stand-up Comedy",
  "Open Mic",
  "Acoustic Evening",
  "Band Performance",
  "Dance Show",
  "Classical & Folk",
  "Theatre & Spoken Word",
  "Festival / Showcase",
  "Art Exhibition",
  "Other Live Event",
] as const;

export type LocalEventCategory = (typeof LOCAL_EVENT_CATEGORIES)[number];

export const LOCAL_EVENT_TIMEZONES = [
  { value: "Asia/Kolkata", label: "IST (Asia/Kolkata)" },
  { value: "UTC", label: "UTC" },
  { value: "Asia/Dubai", label: "GST (Asia/Dubai)" },
  { value: "Asia/Singapore", label: "SGT (Asia/Singapore)" },
  { value: "Europe/London", label: "UK (Europe/London)" },
  { value: "America/New_York", label: "ET (America/New_York)" },
] as const;

export type LocalEventTimezone = (typeof LOCAL_EVENT_TIMEZONES)[number]["value"];
export type LocalEventStatus = "draft" | "published" | "cancelled";
export type LocalEventModerationStatus = "active" | "removed";
export type LocalEventVenueLinkStatus =
  | "unlinked"
  | "pending"
  | "confirmed"
  | "declined";
export type LocalEventArtistAssociationStatus =
  | "pending"
  | "confirmed"
  | "declined"
  | "removed";

export interface LocalEventConfirmedArtist {
  artist_id: string;
  stage_name: string;
  slug: string;
  category: string;
  is_verified: boolean;
  profile_image_url: string | null;
  billing_note?: string | null;
}

export interface PublicLocalEvent {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  event_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM(:SS)
  end_time: string | null;
  event_timezone: string;
  starts_at: string; // ISO timestamptz
  ends_at: string | null;
  city: string;
  state: string | null;
  country: string;
  venue_name: string;
  venue_address: string | null;
  venue_slug: string | null;
  venue_verified: boolean;
  venue_partnered: boolean;
  poster_url: string | null;
  ticket_url: string | null;
  organizer_role: "artist" | "business";
  published_at: string | null;
  confirmed_artists: LocalEventConfirmedArtist[];
  total_count?: number;
}

export interface PublicEventVenue {
  venue_slug: string;
  venue_name: string;
  business_category: string;
  city: string | null;
  state: string | null;
  country: string;
  public_locality: string | null;
  public_venue_tagline: string | null;
  public_venue_address: string | null;
  description: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  website_url: string | null;
  instagram_url: string | null;
  is_verified: boolean;
  is_partner: boolean;
  upcoming_events: PublicLocalEvent[];
  past_events: PublicLocalEvent[];
}

export interface ArtistUpcomingPublicEvent {
  id: string;
  slug: string;
  title: string;
  category: string;
  event_date: string;
  start_time: string;
  end_time: string | null;
  event_timezone: string;
  starts_at: string;
  ends_at: string | null;
  city: string;
  venue_name: string;
  venue_slug: string | null;
  venue_verified: boolean;
  venue_partnered: boolean;
  poster_url: string | null;
  ticket_url: string | null;
}

export interface ArtistLocalEventItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string | null;
  event_timezone: string;
  starts_at: string;
  ends_at: string | null;
  city: string;
  state: string | null;
  venue_name: string;
  venue_address: string | null;
  venue_business_id: string | null;
  venue_link_status: LocalEventVenueLinkStatus;
  venue_slug: string | null;
  poster_url: string | null;
  ticket_url: string | null;
  status: LocalEventStatus;
  moderation_status: LocalEventModerationStatus;
  moderation_reason: string | null;
  organizer_role: "artist" | "business";
  is_organizer: boolean;
  association_status: LocalEventArtistAssociationStatus | null;
  billing_note: string | null;
  published_at: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface BusinessEventInvitedArtist {
  artist_id: string;
  stage_name: string;
  slug: string;
  category: string;
  is_verified: boolean;
  association_status: LocalEventArtistAssociationStatus;
  initiated_by: "artist" | "business";
  billing_note: string | null;
}

export interface BusinessLocalEventItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string | null;
  event_timezone: string;
  starts_at: string;
  ends_at: string | null;
  city: string;
  state: string | null;
  venue_name: string;
  venue_address: string | null;
  venue_link_status: LocalEventVenueLinkStatus;
  venue_slug: string | null;
  poster_url: string | null;
  ticket_url: string | null;
  status: LocalEventStatus;
  moderation_status: LocalEventModerationStatus;
  moderation_reason: string | null;
  organizer_role: "artist" | "business";
  is_organizer: boolean;
  published_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  artists: BusinessEventInvitedArtist[];
}

export interface BusinessEventVenueSettings {
  allow_artist_venue_requests: boolean;
  public_venue_tagline: string | null;
  public_venue_address: string | null;
}

export interface SearchableArtistForEvent {
  id: string;
  stage_name: string;
  slug: string;
  category: string;
  city: string;
  is_verified: boolean;
  profile_image_url: string | null;
}

export interface SearchableVenueForEvent {
  business_id: string;
  venue_slug: string;
  venue_name: string;
  city: string | null;
}

export interface AdminLocalEventItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  event_date: string;
  start_time: string;
  event_timezone: string;
  starts_at: string;
  city: string;
  venue_name: string;
  organizer_id: string;
  organizer_role: "artist" | "business";
  organizer_name: string;
  status: LocalEventStatus;
  moderation_status: LocalEventModerationStatus;
  moderation_reason: string | null;
  moderated_at: string | null;
  created_at: string;
}

const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const TIMEZONE_SHORT_LABEL: Record<string, string> = {
  "Asia/Kolkata": "IST",
  UTC: "UTC",
  "Asia/Dubai": "GST",
  "Asia/Singapore": "SGT",
  "Europe/London": "UK",
  "America/New_York": "ET",
};

export function getEventTimezoneShortLabel(tz?: string | null): string {
  const key = tz || "Asia/Kolkata";
  return TIMEZONE_SHORT_LABEL[key] || key;
}

/** Deterministic YYYY-MM-DD formatter immune to server/browser timezone drift. */
export function formatLocalEventDate(
  dateStr: string,
  options?: { includeWeekday?: boolean }
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return dateStr;
  const utc = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  if (Number.isNaN(utc.getTime())) return dateStr;

  const prefix = options?.includeWeekday
    ? `${SHORT_WEEKDAYS[utc.getUTCDay()]}, `
    : "";
  return `${prefix}${utc.getUTCDate()} ${SHORT_MONTHS[utc.getUTCMonth()]} ${utc.getUTCFullYear()}`;
}

/** Deterministic HH:MM(:SS) formatter in 12-hour clock. */
export function formatLocalEventClock(timeStr: string | null | undefined): string {
  if (!timeStr) return "";
  const match = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!match) return timeStr;
  const h24 = Number(match[1]);
  const mins = match[2];
  if (Number.isNaN(h24) || h24 < 0 || h24 > 23) return timeStr;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${suffix}`;
}

/** Format complete schedule label cleanly across SSR and browser without hydration drift. */
export function formatLocalEventSchedule(event: {
  event_date: string;
  start_time: string;
  end_time?: string | null;
  event_timezone?: string | null;
}): string {
  const datePart = formatLocalEventDate(event.event_date, { includeWeekday: true });
  const startPart = formatLocalEventClock(event.start_time);
  const endPart = event.end_time ? formatLocalEventClock(event.end_time) : "";
  const tzPart = getEventTimezoneShortLabel(event.event_timezone);

  if (endPart) {
    return `${datePart} • ${startPart} – ${endPart} ${tzPart}`;
  }
  return `${datePart} • ${startPart} ${tzPart}`;
}

export function isLocalEventUpcomingByInstant(
  startsAtIso: string,
  endsAtIso?: string | null
): boolean {
  const endMs = endsAtIso
    ? new Date(endsAtIso).getTime()
    : new Date(startsAtIso).getTime() + 2 * 60 * 60 * 1000;
  return !Number.isNaN(endMs) && endMs >= Date.now();
}
