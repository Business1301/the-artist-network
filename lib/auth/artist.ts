import { requireRoleSessionOrRedirect } from "@/lib/supabase/authCache";

export interface VerifiedArtist {
  id: string;
  email: string;
  fullName: string;
  role: "artist";
}

/**
 * Server-side artist authorization guard.
 * Reads Supabase Auth session + verifies `public.profiles.role === 'artist'`
 * via per-request memoized DB lookup (never trusts `user_metadata`).
 */
export async function requireArtist(
  returnPath = "/dashboard/artist"
): Promise<VerifiedArtist> {
  return requireRoleSessionOrRedirect("artist", returnPath);
}
