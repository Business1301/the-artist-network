import { ZodError } from "zod";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import {
  getVerifiedArtistEligibility,
  getVerifiedUserProfile,
} from "@/lib/supabase/authCache";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(id: unknown): id is string {
  return typeof id === "string" && UUID_REGEX.test(id.trim());
}

export function formatZodErrors(error: ZodError): Record<string, string[]> {
  const formatted: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const field = issue.path.join(".") || "form";
    if (!formatted[field]) formatted[field] = [];
    formatted[field].push(issue.message);
  }
  return formatted;
}

/**
 * Verifies authenticated Supabase session AND exact database role in public.profiles.
 * Uses per-request React.cache() deduplication to avoid redundant auth round-trips
 * while never trusting user_metadata or client-side role hints.
 */
export async function requireRoleActionSession(
  requiredRole: "artist" | "business",
  options?: { unauthMsg?: string; wrongRoleMsg?: string }
): Promise<
  | {
      authorized: true;
      supabase: Awaited<ReturnType<typeof createClient>>;
      userId: string;
    }
  | { authorized: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return { authorized: false, error: "Database configuration is missing." };
  }

  const session = await getVerifiedUserProfile();
  if (!session) {
    return {
      authorized: false,
      error:
        options?.unauthMsg ||
        (requiredRole === "artist"
          ? "Please log in as an Artist to continue."
          : "Authentication required. Please log in with your Business account."),
    };
  }

  if (session.profile.role !== requiredRole) {
    return {
      authorized: false,
      error:
        options?.wrongRoleMsg ||
        (requiredRole === "artist"
          ? "Access Denied: Exclusively accessible to registered Artist accounts."
          : "Access Denied: Only registered Business accounts can perform this action."),
    };
  }

  return {
    authorized: true,
    supabase: session.supabase,
    userId: session.user.id,
  };
}

/**
 * Authoritative verified-Artist Server Action guard for Business Directory,
 * Business Gigs, and Gig Applications.
 * Enforces: authenticated + role='artist' + artist_profiles.is_verified=true
 * + profile_status='published' + not suspended/rejected.
 */
export async function requireVerifiedArtistActionSession(): Promise<
  | {
      authorized: true;
      supabase: Awaited<ReturnType<typeof createClient>>;
      userId: string;
    }
  | { authorized: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return { authorized: false, error: "Database configuration is missing." };
  }

  const eligibility = await getVerifiedArtistEligibility();

  if (eligibility.viewerState === "unauthenticated" || !eligibility.supabase || !eligibility.userId) {
    return {
      authorized: false,
      error: "Please log in as a verified Artist to continue.",
    };
  }

  if (eligibility.viewerState === "non_artist") {
    return {
      authorized: false,
      error:
        "Access Denied: Business opportunities are exclusively accessible to verified Artist accounts.",
    };
  }

  if (eligibility.profileStatus === "suspended") {
    return {
      authorized: false,
      error:
        "Account Suspended: Suspended artist profiles cannot access Business opportunities or discover Businesses.",
    };
  }

  if (eligibility.viewerState !== "verified_artist") {
    return {
      authorized: false,
      error:
        "Artist Verification Required: Only verified Artists can access Business opportunities and discover Businesses on The Artist Network.",
    };
  }

  return {
    authorized: true,
    supabase: eligibility.supabase,
    userId: eligibility.userId,
  };
}
