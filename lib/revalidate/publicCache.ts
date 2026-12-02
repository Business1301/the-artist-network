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
