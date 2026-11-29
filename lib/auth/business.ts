import { requireRoleSessionOrRedirect } from "@/lib/supabase/authCache";

export interface VerifiedBusiness {
  id: string;
  email: string;
  fullName: string;
  role: "business";
}

/**
 * Server-side business authorization guard.
 * Reads Supabase Auth session + verifies `public.profiles.role === 'business'`
 * via per-request memoized DB lookup (never trusts `user_metadata`).
 */
export async function requireBusiness(
  returnPath = "/dashboard/restaurant"
): Promise<VerifiedBusiness> {
  return requireRoleSessionOrRedirect("business", returnPath);
}
