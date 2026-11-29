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
