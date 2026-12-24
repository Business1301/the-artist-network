import { revalidatePath, updateTag } from "next/cache";

/**
 * Immediately expires cached public artist directory/profile data and
 * revalidates public pages affected by artist profile or moderation changes.
 */
export function revalidatePublicArtistCatalog(slug?: string | null) {
  updateTag("public-artists");
  revalidatePath("/");
  revalidatePath("/artists");
  revalidatePath("/artists/[slug]", "page");
  if (slug && slug.trim()) {
    revalidatePath(`/artists/${slug.trim()}`);
  }
}

/**
 * Immediately revalidates Artist workspace and Business discovery/gig routes
 * when an Artist's verification or publication/suspension status changes.
 */
export function revalidateArtistAccessRoutes() {
  revalidatePath("/dashboard/artist");
  revalidatePath("/dashboard/artist/edit");
  revalidatePath("/opportunities");
  revalidatePath("/opportunities/businesses");
  revalidatePath("/opportunities/businesses/[slug]", "page");
  revalidatePath("/opportunities/business-gigs");
  revalidatePath("/opportunities/business-gigs/[id]", "page");
}

/**
 * Immediately invalidates cached public Local Events listings, event detail pages,
 * public venue pages, and any associated Artist profile Upcoming Performances.
 */
export function revalidatePublicLocalEvents(options?: {
  eventSlug?: string | null;
  venueSlug?: string | null;
  artistSlugs?: string[];
}) {
  updateTag("public-events");
  revalidatePath("/local-events");
  revalidatePath("/local-events/[slug]", "page");
  revalidatePath("/local-events/venues/[slug]", "page");
  revalidatePath("/artists/[slug]", "page");
  if (options?.eventSlug?.trim()) {
    revalidatePath(`/local-events/${options.eventSlug.trim()}`);
  }
  if (options?.venueSlug?.trim()) {
    revalidatePath(`/local-events/venues/${options.venueSlug.trim()}`);
  }
  for (const artistSlug of options?.artistSlugs || []) {
    if (artistSlug?.trim()) {
      revalidatePath(`/artists/${artistSlug.trim()}`);
    }
  }
}
