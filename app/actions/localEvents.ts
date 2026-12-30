"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { getVerifiedUserProfile } from "@/lib/supabase/authCache";
import { formatZodErrors, isValidUuid } from "@/lib/auth/actionSession";
import {
  eventVenueSettingsSchema,
  upsertLocalEventSchema,
} from "@/lib/events/schemas";
import type {
  ArtistLocalEventItem,
  BusinessEventVenueSettings,
  BusinessLocalEventItem,
  SearchableArtistForEvent,
  SearchableVenueForEvent,
} from "@/lib/events/types";
import { revalidatePublicLocalEvents } from "@/lib/revalidate/publicCache";

export interface LocalEventActionResult<T = undefined> {
  success: boolean;
  data?: T;
  error?: string;
}

async function requireRoleSession(expectedRole: "artist" | "business") {
  if (!isSupabaseConfigured()) {
    return { supabase: null, user: null, error: "Database is not configured." };
  }
  const verified = await getVerifiedUserProfile();
  if (!verified) {
    return {
      supabase: null,
      user: null,
      error: "Please sign in to manage Local Events.",
    };
  }
  if (verified.profile.role !== expectedRole) {
    return {
      supabase: null,
      user: null,
      error:
        expectedRole === "artist"
          ? "Artist account required for this action."
          : "Business / Venue account required for this action.",
    };
  }
  return { supabase: verified.supabase, user: verified.user, error: null };
}

function mapEventDbError(rawMessage?: string | null): string {
  const msg = rawMessage || "";
  if (msg.includes("idx_local_events_no_duplicate_active")) {
    return "You already have an active or draft event with this exact title and start time.";
  }
  if (msg.toLowerCase().includes("rate limit")) {
    return msg;
  }
  return msg || "Unable to save Local Event. Please verify all fields and retry.";
}

function revalidateAllEventSurfaces(options?: {
  eventSlug?: string | null;
  venueSlug?: string | null;
  artistSlugs?: string[];
}) {
  revalidatePublicLocalEvents(options);
  revalidatePath("/dashboard/artist");
  revalidatePath("/dashboard/restaurant");
  revalidatePath("/admin/events");
}

// ==============================================================================
// ARTIST EVENT ACTIONS
// ==============================================================================

export async function getMyArtistLocalEventsAction(): Promise<
  LocalEventActionResult<ArtistLocalEventItem[]>
> {
  const { supabase, user, error } = await requireRoleSession("artist");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  const { data, error: rpcErr } = await supabase.rpc(
    "get_my_artist_local_events"
  );

  if (rpcErr) {
    return {
      success: false,
      error: rpcErr.message || "Unable to load your live events.",
    };
  }

  return {
    success: true,
    data: (data || []) as ArtistLocalEventItem[],
  };
}

export async function upsertArtistLocalEventAction(input: {
  eventId?: string | null;
  title: string;
  category: string;
  description: string;
  eventDate: string;
  startTime: string;
  endTime?: string | null;
  eventTimezone?: string;
  city: string;
  state?: string | null;
  venueName: string;
  venueAddress?: string | null;
  requestedVenueId?: string | null;
  posterUrl?: string | null;
  ticketUrl?: string | null;
  status: "draft" | "published";
}): Promise<LocalEventActionResult<{ id: string }>> {
  const { supabase, user, error } = await requireRoleSession("artist");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  const parsed = upsertLocalEventSchema.safeParse({
    ...input,
    invitedArtistIds: null,
  });

  if (!parsed.success) {
    const firstMsg =
      Object.values(formatZodErrors(parsed.error)).flat()[0] ||
      "Invalid event details.";
    return { success: false, error: firstMsg };
  }

  const v = parsed.data;
  const { data, error: rpcErr } = await supabase.rpc("upsert_local_event", {
    p_event_id: v.eventId || null,
    p_title: v.title,
    p_category: v.category,
    p_description: v.description,
    p_event_date: v.eventDate,
    p_start_time: v.startTime,
    p_end_time: v.endTime || null,
    p_event_timezone: v.eventTimezone,
    p_city: v.city,
    p_state: v.state || null,
    p_venue_name: v.venueName,
    p_venue_address: v.venueAddress || null,
    p_requested_venue_id: v.requestedVenueId || null,
    p_poster_url: v.posterUrl || null,
    p_ticket_url: v.ticketUrl || null,
    p_status: v.status,
    p_invited_artist_ids: null,
  });

  if (rpcErr || !data) {
    return { success: false, error: mapEventDbError(rpcErr?.message) };
  }

  const { data: artistRow } = await supabase
    .from("artist_profiles")
    .select("slug")
    .eq("id", user.id)
    .maybeSingle();

  revalidateAllEventSurfaces({
    artistSlugs: artistRow?.slug ? [artistRow.slug] : undefined,
  });

  return { success: true, data: { id: String(data) } };
}

export async function respondLocalEventInvitationAction(
  eventId: string,
  decision: "confirmed" | "declined"
): Promise<LocalEventActionResult> {
  const { supabase, user, error } = await requireRoleSession("artist");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  if (!isValidUuid(eventId)) {
    return { success: false, error: "Invalid event ID." };
  }

  if (decision !== "confirmed" && decision !== "declined") {
    return { success: false, error: "Decision must be confirmed or declined." };
  }

  const { error: rpcErr } = await supabase.rpc(
    "respond_local_event_invitation",
    {
      p_event_id: eventId,
      p_decision: decision,
    }
  );

  if (rpcErr) {
    return {
      success: false,
      error: rpcErr.message || "Could not update invitation response.",
    };
  }

  const { data: artistRow } = await supabase
    .from("artist_profiles")
    .select("slug")
    .eq("id", user.id)
    .maybeSingle();

  revalidateAllEventSurfaces({
    artistSlugs: artistRow?.slug ? [artistRow.slug] : undefined,
  });

  return { success: true };
}

export async function searchPublicEventVenuesAction(
  query: string
): Promise<LocalEventActionResult<SearchableVenueForEvent[]>> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: "Database is not configured." };
  }
  const verified = await getVerifiedUserProfile();
  if (
    !verified ||
    (verified.profile.role !== "artist" && verified.profile.role !== "business")
  ) {
    return { success: false, error: "Artist or Business account required." };
  }

  const { data, error } = await verified.supabase.rpc(
    "search_public_event_venues",
    { p_query: query?.trim() || "" }
  );

  if (error) {
    return {
      success: false,
      error: error.message || "Unable to search public event venues.",
    };
  }

  return {
    success: true,
    data: (data || []) as SearchableVenueForEvent[],
  };
}

// ==============================================================================
// SHARED ORGANIZER STATUS ACTION (ARTIST OR BUSINESS)
// ==============================================================================

export async function setMyLocalEventStatusAction(
  eventId: string,
  status: "draft" | "published" | "cancelled"
): Promise<LocalEventActionResult> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: "Database is not configured." };
  }
  const verified = await getVerifiedUserProfile();
  if (
    !verified ||
    (verified.profile.role !== "artist" && verified.profile.role !== "business")
  ) {
    return { success: false, error: "Artist or Business account required." };
  }

  if (!isValidUuid(eventId)) {
    return { success: false, error: "Invalid event ID." };
  }

  if (!["draft", "published", "cancelled"].includes(status)) {
    return { success: false, error: "Invalid event status." };
  }

  const { error } = await verified.supabase.rpc("set_my_local_event_status", {
    p_event_id: eventId,
    p_status: status,
  });

  if (error) {
    return {
      success: false,
      error: error.message || "Unable to update event status.",
    };
  }

  revalidateAllEventSurfaces();
  return { success: true };
}

// ==============================================================================
// BUSINESS / VENUE EVENT ACTIONS
// ==============================================================================

export async function getMyBusinessLocalEventsAction(): Promise<
  LocalEventActionResult<{
    events: BusinessLocalEventItem[];
    settings: BusinessEventVenueSettings;
  }>
> {
  const { supabase, user, error } = await requireRoleSession("business");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  const [eventsRes, settingsRes] = await Promise.all([
    supabase.rpc("get_my_business_local_events"),
    supabase
      .from("local_event_venue_settings")
      .select(
        "allow_artist_venue_requests, public_venue_tagline, public_venue_address"
      )
      .eq("business_id", user.id)
      .maybeSingle(),
  ]);

  if (eventsRes.error) {
    return {
      success: false,
      error: eventsRes.error.message || "Unable to load venue events.",
    };
  }

  const rawSettings = settingsRes.data as BusinessEventVenueSettings | null;
  const settings: BusinessEventVenueSettings = rawSettings || {
    allow_artist_venue_requests: false,
    public_venue_tagline: null,
    public_venue_address: null,
  };

  return {
    success: true,
    data: {
      events: (eventsRes.data || []) as BusinessLocalEventItem[],
      settings,
    },
  };
}

export async function upsertBusinessLocalEventAction(input: {
  eventId?: string | null;
  title: string;
  category: string;
  description: string;
  eventDate: string;
  startTime: string;
  endTime?: string | null;
  eventTimezone?: string;
  city: string;
  state?: string | null;
  venueName: string;
  venueAddress?: string | null;
  posterUrl?: string | null;
  ticketUrl?: string | null;
  status: "draft" | "published";
  invitedArtistIds?: string[];
}): Promise<LocalEventActionResult<{ id: string }>> {
  const { supabase, user, error } = await requireRoleSession("business");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  const parsed = upsertLocalEventSchema.safeParse({
    ...input,
    requestedVenueId: null,
  });

  if (!parsed.success) {
    const firstMsg =
      Object.values(formatZodErrors(parsed.error)).flat()[0] ||
      "Invalid venue event details.";
    return { success: false, error: firstMsg };
  }

  const v = parsed.data;
  const { data, error: rpcErr } = await supabase.rpc("upsert_local_event", {
    p_event_id: v.eventId || null,
    p_title: v.title,
    p_category: v.category,
    p_description: v.description,
    p_event_date: v.eventDate,
    p_start_time: v.startTime,
    p_end_time: v.endTime || null,
    p_event_timezone: v.eventTimezone,
    p_city: v.city,
    p_state: v.state || null,
    p_venue_name: v.venueName,
    p_venue_address: v.venueAddress || null,
    p_requested_venue_id: null,
    p_poster_url: v.posterUrl || null,
    p_ticket_url: v.ticketUrl || null,
    p_status: v.status,
    p_invited_artist_ids:
      v.invitedArtistIds && v.invitedArtistIds.length > 0
        ? v.invitedArtistIds
        : null,
  });

  if (rpcErr || !data) {
    return { success: false, error: mapEventDbError(rpcErr?.message) };
  }

  revalidateAllEventSurfaces();
  return { success: true, data: { id: String(data) } };
}

export async function searchArtistsForLocalEventAction(
  query: string
): Promise<LocalEventActionResult<SearchableArtistForEvent[]>> {
  const { supabase, user, error } = await requireRoleSession("business");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  const { data, error: rpcErr } = await supabase.rpc(
    "search_artists_for_local_event",
    {
      p_query: query?.trim() || "",
    }
  );

  if (rpcErr) {
    return {
      success: false,
      error: rpcErr.message || "Unable to search published Artists.",
    };
  }

  return {
    success: true,
    data: (data || []) as SearchableArtistForEvent[],
  };
}

export async function manageBusinessEventArtistInviteAction(input: {
  eventId: string;
  artistId: string;
  action: "invite" | "remove";
  billingNote?: string | null;
}): Promise<LocalEventActionResult> {
  const { supabase, user, error } = await requireRoleSession("business");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  if (!isValidUuid(input.eventId) || !isValidUuid(input.artistId)) {
    return { success: false, error: "Invalid event or Artist ID." };
  }

  const { error: rpcErr } = await supabase.rpc(
    "manage_local_event_artist_invite",
    {
      p_event_id: input.eventId,
      p_artist_id: input.artistId,
      p_action: input.action,
      p_note: input.billingNote?.trim() || null,
    }
  );

  if (rpcErr) {
    return {
      success: false,
      error: rpcErr.message || "Unable to update Artist lineup invitation.",
    };
  }

  revalidateAllEventSurfaces();
  return { success: true };
}

export async function respondLocalEventVenueLinkAction(
  eventId: string,
  decision: "confirmed" | "declined"
): Promise<LocalEventActionResult> {
  const { supabase, user, error } = await requireRoleSession("business");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  if (!isValidUuid(eventId)) {
    return { success: false, error: "Invalid event ID." };
  }

  const { error: rpcErr } = await supabase.rpc(
    "respond_local_event_venue_link",
    {
      p_event_id: eventId,
      p_decision: decision,
    }
  );

  if (rpcErr) {
    return {
      success: false,
      error: rpcErr.message || "Unable to update venue link request.",
    };
  }

  revalidateAllEventSurfaces();
  return { success: true };
}

export async function updateMyEventVenueSettingsAction(input: {
  allowArtistVenueRequests: boolean;
  publicVenueTagline?: string | null;
  publicVenueAddress?: string | null;
}): Promise<LocalEventActionResult> {
  const { supabase, user, error } = await requireRoleSession("business");
  if (!supabase || !user) {
    return { success: false, error: error || "Unauthorized." };
  }

  const parsed = eventVenueSettingsSchema.safeParse(input);
  if (!parsed.success) {
    const firstMsg =
      Object.values(formatZodErrors(parsed.error)).flat()[0] ||
      "Invalid venue settings.";
    return { success: false, error: firstMsg };
  }

  const { error: rpcErr } = await supabase.rpc(
    "update_my_event_venue_settings",
    {
      p_allow_artist_requests: parsed.data.allowArtistVenueRequests,
      p_public_tagline: parsed.data.publicVenueTagline || null,
      p_public_address: parsed.data.publicVenueAddress || null,
    }
  );

  if (rpcErr) {
    return {
      success: false,
      error: rpcErr.message || "Unable to update public venue settings.",
    };
  }

  revalidateAllEventSurfaces();
  return { success: true };
}
