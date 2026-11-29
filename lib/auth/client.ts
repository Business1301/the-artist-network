import { requireRoleSessionOrRedirect } from "@/lib/supabase/authCache";

export interface VerifiedClient {
  id: string;
  email: string;
  fullName: string;
  role: "individual";
}

/**
 * Server-side individual client authorization guard.
 * Reads Supabase Auth session + verifies `public.profiles.role === 'individual'`
 * via per-request memoized DB lookup (never trusts `user_metadata`).
 */
export async function requireClient(
  returnPath = "/dashboard/client"
): Promise<VerifiedClient> {
  return requireRoleSessionOrRedirect("individual", returnPath);
}
