import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { createPublicAnonClient } from "@/lib/supabase/public";
import type {
  ArtistUpcomingPublicEvent,
  LocalEventConfirmedArtist,
  PublicEventVenue,
  PublicLocalEvent,
} from "@/lib/events/types";

export interface PublicLocalEventsFilters {
  view?: "upcoming" | "past";
  city?: string;
  category?: string;
  date?: string; // YYYY-MM-DD
  query?: string;
  page?: number;
  pageSize?: number;
}

export interface PublicLocalEventsResult {
  events: PublicLocalEvent[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

function normalizeConfirmedArtists(raw: unknown): LocalEventConfirmedArtist[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is LocalEventConfirmedArtist =>
      !!item && typeof item === "object" && typeof (item as { slug?: unknown }).slug === "string"
  );
}

function mapPublicEventRow(row: Record<string, unknown>): PublicLocalEvent {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    category: String(row.category),
    description: String(row.description || ""),
    event_date: String(row.event_date),
    start_time: String(row.start_time),
    end_time: row.end_time ? String(row.end_time) : null,
    event_timezone: String(row.event_timezone || "Asia/Kolkata"),
    starts_at: String(row.starts_at),
    ends_at: row.ends_at ? String(row.ends_at) : null,
    city: String(row.city),
    state: row.state ? String(row.state) : null,
    country: String(row.country || "India"),
    venue_name: String(row.venue_name),
    venue_address: row.venue_address ? String(row.venue_address) : null,
    venue_slug: row.venue_slug ? String(row.venue_slug) : null,
    venue_verified: Boolean(row.venue_verified),
    venue_partnered: Boolean(row.venue_partnered),
    poster_url: row.poster_url ? String(row.poster_url) : null,
    ticket_url: row.ticket_url ? String(row.ticket_url) : null,
    organizer_role: row.organizer_role === "business" ? "business" : "artist",
    published_at: row.published_at ? String(row.published_at) : null,
    confirmed_artists: normalizeConfirmedArtists(row.confirmed_artists),
    total_count: row.total_count !== undefined ? Number(row.total_count) : undefined,
  };
}

async function fetchCachedPublicLocalEvents(
  filters: PublicLocalEventsFilters
): Promise<PublicLocalEventsResult> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag("public-events");

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(1, filters.pageSize ?? 24), 48);
  const empty: PublicLocalEventsResult = {
    events: [],
    totalCount: 0,
    page,
    pageSize,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: page > 1,
  };

  const supabase = createPublicAnonClient();
  if (!supabase) return empty;

  const { data, error } = await supabase.rpc("get_public_local_events", {
    p_view: filters.view === "past" ? "past" : "upcoming",
    p_city: filters.city?.trim() || null,
    p_category: filters.category?.trim() || null,
    p_date:
      filters.date && /^\d{4}-\d{2}-\d{2}$/.test(filters.date.trim())
        ? filters.date.trim()
        : null,
    p_query: filters.query?.trim() || null,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });

  if (error || !Array.isArray(data)) {
    return empty;
  }

  const events = data.map((row) =>
    mapPublicEventRow(row as Record<string, unknown>)
  );
  const totalCount =
    events.length > 0 && typeof events[0].total_count === "number"
      ? events[0].total_count
      : events.length;
  const totalPages = totalCount > 0 ? Math.ceil(totalCount / pageSize) : 0;

  return {
    events,
    totalCount,
    page,
    pageSize,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

const getDedupedPublicLocalEvents = cache(
  async (
    view: "upcoming" | "past",
    city: string,
    category: string,
    date: string,
    query: string,
    page: number,
    pageSize: number
  ): Promise<PublicLocalEventsResult> => {
    const empty: PublicLocalEventsResult = {
      events: [],
      totalCount: 0,
      page,
      pageSize,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: page > 1,
    };

    if (!isSupabaseConfigured()) {
      return empty;
    }

    try {
      return await fetchCachedPublicLocalEvents({
        view,
        city,
        category,
        date,
        query,
        page,
        pageSize,
      });
    } catch {
      return empty;
    }
  }
);

export async function getPublicLocalEvents(
  filters: PublicLocalEventsFilters = {}
): Promise<PublicLocalEventsResult> {
  const view = filters.view === "past" ? "past" : "upcoming";
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(1, filters.pageSize ?? 24), 48);
  return getDedupedPublicLocalEvents(
    view,
    filters.city?.trim() || "",
    filters.category?.trim() || "",
    filters.date?.trim() || "",
    filters.query?.trim() || "",
    page,
    pageSize
  );
}

async function fetchCachedLocalEventFilters(): Promise<{
  cities: string[];
  categories: string[];
}> {
  "use cache";
  cacheLife({ stale: 120, revalidate: 300, expire: 3600 });
  cacheTag("public-events");

  const supabase = createPublicAnonClient();
  if (!supabase) return { cities: [], categories: [] };

  const { data, error } = await supabase.rpc("get_public_local_event_filters");
  if (error || !Array.isArray(data) || data.length === 0) {
    return { cities: [], categories: [] };
  }

  const first = data[0] as { cities?: string[]; categories?: string[] };
  return {
    cities: Array.isArray(first.cities) ? first.cities : [],
    categories: Array.isArray(first.categories) ? first.categories : [],
  };
}

export const getPublicLocalEventFilters = cache(async (): Promise<{
  cities: string[];
  categories: string[];
}> => {
  if (!isSupabaseConfigured()) {
    return { cities: [], categories: [] };
  }
  try {
    return await fetchCachedLocalEventFilters();
  } catch {
    return { cities: [], categories: [] };
  }
});

async function fetchCachedPublicLocalEventBySlug(
  slug: string
): Promise<PublicLocalEvent | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag("public-events");

  const supabase = createPublicAnonClient();
  if (!supabase || !slug) return null;

  const { data, error } = await supabase.rpc("get_public_local_event_by_slug", {
    p_slug: slug.trim(),
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  return mapPublicEventRow(data[0] as Record<string, unknown>);
}

const getDedupedPublicLocalEventBySlug = cache(
  async (trimmedSlug: string): Promise<PublicLocalEvent | null> => {
    if (!isSupabaseConfigured() || !trimmedSlug) return null;
    try {
      return await fetchCachedPublicLocalEventBySlug(trimmedSlug);
    } catch {
      return null;
    }
  }
);

export async function getPublicLocalEventBySlug(
  slug: string
): Promise<PublicLocalEvent | null> {
  return getDedupedPublicLocalEventBySlug(slug.trim());
}

async function fetchCachedPublicEventVenueBySlug(
  venueSlug: string
): Promise<PublicEventVenue | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag("public-events");

  const supabase = createPublicAnonClient();
  if (!supabase || !venueSlug) return null;

  const { data, error } = await supabase.rpc("get_public_event_venue_by_slug", {
    p_venue_slug: venueSlug.trim(),
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  const row = data[0] as Record<string, unknown>;
  return {
    venue_slug: String(row.venue_slug),
    venue_name: String(row.venue_name),
    business_category: String(row.business_category || "general_business"),
    city: row.city ? String(row.city) : null,
    state: row.state ? String(row.state) : null,
    country: String(row.country || "India"),
    public_locality: row.public_locality ? String(row.public_locality) : null,
    public_venue_tagline: row.public_venue_tagline
      ? String(row.public_venue_tagline)
      : null,
    public_venue_address: row.public_venue_address
      ? String(row.public_venue_address)
      : null,
    description: row.description ? String(row.description) : null,
    logo_url: row.logo_url ? String(row.logo_url) : null,
    cover_image_url: row.cover_image_url ? String(row.cover_image_url) : null,
    website_url: row.website_url ? String(row.website_url) : null,
    instagram_url: row.instagram_url ? String(row.instagram_url) : null,
    is_verified: Boolean(row.is_verified),
    is_partner: Boolean(row.is_partner),
    upcoming_events: Array.isArray(row.upcoming_events)
      ? row.upcoming_events.map((e) =>
          mapPublicEventRow({
            ...(e as Record<string, unknown>),
            venue_slug: row.venue_slug,
            venue_verified: row.is_verified,
            venue_partnered: row.is_partner,
          })
        )
      : [],
    past_events: Array.isArray(row.past_events)
      ? row.past_events.map((e) =>
          mapPublicEventRow({
            ...(e as Record<string, unknown>),
            venue_slug: row.venue_slug,
            venue_verified: row.is_verified,
            venue_partnered: row.is_partner,
          })
        )
      : [],
  };
}

const getDedupedPublicEventVenueBySlug = cache(
  async (trimmedVenueSlug: string): Promise<PublicEventVenue | null> => {
    if (!isSupabaseConfigured() || !trimmedVenueSlug) return null;
    try {
      return await fetchCachedPublicEventVenueBySlug(trimmedVenueSlug);
    } catch {
      return null;
    }
  }
);

export async function getPublicEventVenueBySlug(
  venueSlug: string
): Promise<PublicEventVenue | null> {
  return getDedupedPublicEventVenueBySlug(venueSlug.trim());
}

async function fetchCachedArtistUpcomingPublicEvents(
  artistId: string
): Promise<ArtistUpcomingPublicEvent[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag("public-events");

  const supabase = createPublicAnonClient();
  if (!supabase || !artistId) return [];

  const { data, error } = await supabase.rpc(
    "get_artist_upcoming_public_events",
    {
      p_artist_id: artistId,
    }
  );

  if (error || !Array.isArray(data)) {
    return [];
  }

  return data.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      category: String(r.category),
      event_date: String(r.event_date),
      start_time: String(r.start_time),
      end_time: r.end_time ? String(r.end_time) : null,
      event_timezone: String(r.event_timezone || "Asia/Kolkata"),
      starts_at: String(r.starts_at),
      ends_at: r.ends_at ? String(r.ends_at) : null,
      city: String(r.city),
      venue_name: String(r.venue_name),
      venue_slug: r.venue_slug ? String(r.venue_slug) : null,
      venue_verified: Boolean(r.venue_verified),
      venue_partnered: Boolean(r.venue_partnered),
      poster_url: r.poster_url ? String(r.poster_url) : null,
      ticket_url: r.ticket_url ? String(r.ticket_url) : null,
    };
  });
}

export const getArtistUpcomingPublicEvents = cache(
  async (artistId: string): Promise<ArtistUpcomingPublicEvent[]> => {
    if (!isSupabaseConfigured() || !artistId) return [];
    try {
      return await fetchCachedArtistUpcomingPublicEvents(artistId);
    } catch {
      return [];
    }
  }
);
