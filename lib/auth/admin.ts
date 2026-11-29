import { requireRoleSessionOrRedirect } from "@/lib/supabase/authCache";

export interface VerifiedAdmin {
  id: string;
  email: string;
  fullName: string;
  role: "admin";
}

/**
 * Server-side admin authorization guard.
 * Reads Supabase Auth session + verifies `public.profiles.role === 'admin'`
 * via per-request memoized DB lookup (never trusts `user_metadata`).
 */
export async function requireAdmin(): Promise<VerifiedAdmin> {
  return requireRoleSessionOrRedirect(
    "admin",
    "/admin",
    "Platform Administrator"
  );
}
