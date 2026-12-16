import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { isSupabaseAuthCookieName } from "@/lib/supabase/authCookie";

export type AppRole = "admin" | "artist" | "business" | "individual";
export type AuthLookupStatus = "authenticated" | "unauthenticated" | "timeout";

export interface VerifiedProfileRecord {
  id: string;
  role: string;
  full_name: string | null;
}

export interface VerifiedSessionContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: User;
  profile: VerifiedProfileRecord;
}

export type ArtistOpportunityViewerState =
  | "unauthenticated"
  | "non_artist"
  | "unverified_artist"
  | "verified_artist";

export interface VerifiedArtistEligibilityContext {
  viewerState: ArtistOpportunityViewerState;
  role: string | null;
  userId: string | null;
  supabase: Awaited<ReturnType<typeof createClient>> | null;
  profileStatus: string | null;
  isVerified: boolean;
  canAccessBusinessOpportunities: boolean;
}

const AUTH_GET_USER_TIMEOUT_MS = 4000;

/**
 * Checks whether the incoming request has at least one Supabase session cookie
 * (excluding PKCE verifier artifacts). Allows anonymous requests to bail out
 * cleanly without remote Auth calls.
 */
export async function hasSupabaseAuthCookie(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.getAll().some((c) => isSupabaseAuthCookieName(c.name));
}

async function getUserWithTimeoutStatus(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<{ status: AuthLookupStatus; user: User | null }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const authPromise = supabase.auth
      .getUser()
      .then((result) => ({ kind: "resolved" as const, result }));
    const timeoutPromise = new Promise<{ kind: "timeout" }>((resolve) => {
      timer = setTimeout(() => resolve({ kind: "timeout" }), AUTH_GET_USER_TIMEOUT_MS);
    });

    const outcome = await Promise.race([authPromise, timeoutPromise]);
    if (outcome.kind === "timeout") {
      return { status: "timeout", user: null };
    }

    const { result } = outcome;
    if (!result || result.error || !result.data.user) {
      return { status: "unauthenticated", user: null };
    }

    return { status: "authenticated", user: result.data.user };
  } catch {
    return { status: "unauthenticated", user: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Per-request memoized (`React.cache`) Supabase user verification preserving
 * whether failure was due to confirmed signed-out vs transient timeout.
 */
export const getVerifiedAuthUserWithStatus = cache(
  async (): Promise<{
    status: AuthLookupStatus;
    supabase: Awaited<ReturnType<typeof createClient>> | null;
    user: User | null;
  }> => {
    if (!isSupabaseConfigured()) {
      return { status: "unauthenticated", supabase: null, user: null };
    }

    const hasCookie = await hasSupabaseAuthCookie();
    if (!hasCookie) {
      return { status: "unauthenticated", supabase: null, user: null };
    }

    await connection();

    const supabase = await createClient();
    const { status, user } = await getUserWithTimeoutStatus(supabase);
    if (status !== "authenticated" || !user) {
      return { status, supabase: status === "timeout" ? null : supabase, user: null };
    }

    return { status: "authenticated", supabase, user };
  }
);

/**
 * Per-request fail-closed Supabase user verification (`React.cache`).
 * Returns null on BOTH unauthenticated requests AND transient timeouts so
 * protected server guards never treat a timeout as authenticated.
 */
export const getVerifiedAuthUser = cache(
  async (): Promise<{
    supabase: Awaited<ReturnType<typeof createClient>>;
    user: User | null;
  } | null> => {
    const res = await getVerifiedAuthUserWithStatus();
    if (res.status !== "authenticated" || !res.supabase || !res.user) {
      return null;
    }
    return { supabase: res.supabase, user: res.user };
  }
);

/**
 * Per-request memoized (`React.cache`) user + `public.profiles` role check
 * exposing whether lookup failed due to transient timeout vs unauthenticated state.
 */
export const getVerifiedUserProfileWithStatus = cache(
  async (): Promise<{
    status: AuthLookupStatus;
    context: VerifiedSessionContext | null;
  }> => {
    const authRes = await getVerifiedAuthUserWithStatus();
    if (authRes.status === "timeout") {
      return { status: "timeout", context: null };
    }
    if (authRes.status !== "authenticated" || !authRes.supabase || !authRes.user) {
      return { status: "unauthenticated", context: null };
    }

    const { supabase, user } = authRes;
    try {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("id, role, full_name")
        .eq("id", user.id)
        .single();

      if (error || !profile) {
        return { status: "unauthenticated", context: null };
      }

      return {
        status: "authenticated",
        context: {
          supabase,
          user,
          profile: {
            id: profile.id,
            role: profile.role,
            full_name: profile.full_name,
          },
        },
      };
    } catch {
      return { status: "timeout", context: null };
    }
  }
);

/**
 * Per-request memoized (`React.cache`) user + `public.profiles` role check.
 * Strictly fail-closed (`null` on any unauthenticated or timeout state).
 * Always queries `public.profiles` — never trusts `user_metadata`.
 */
export const getVerifiedUserProfile = cache(
  async (): Promise<VerifiedSessionContext | null> => {
    const res = await getVerifiedUserProfileWithStatus();
    if (res.status !== "authenticated" || !res.context) {
      return null;
    }
    return res.context;
  }
);

/**
 * Shared fail-closed role verification helper for server layouts/pages.
 * Verifies live Supabase Auth user + `public.profiles.role`, redirecting
 * unauthorized visitors to `/login` or their legitimate role dashboard.
 */
export async function requireRoleSessionOrRedirect<R extends AppRole>(
  expectedRole: R,
  returnPath: string,
  fallbackName = ""
): Promise<{
  id: string;
  email: string;
  fullName: string;
  role: R;
}> {
  await connection();

  const authRes = await getVerifiedAuthUserWithStatus();
  if (authRes.status === "timeout") {
    redirect(
      `/login?redirectTo=${encodeURIComponent(returnPath)}&authTimeout=true`
    );
  }
  if (authRes.status !== "authenticated" || !authRes.user) {
    redirect(`/login?redirectTo=${encodeURIComponent(returnPath)}`);
  }

  const verified = await getVerifiedUserProfile();
  if (!verified) {
    redirect("/login?unauthorized=true");
  }

  const { user, profile } = verified;
  if (profile.role !== expectedRole) {
    if (profile.role === "admin") redirect("/admin");
    if (profile.role === "artist") redirect("/dashboard/artist");
    if (profile.role === "business") redirect("/dashboard/restaurant");
    if (profile.role === "individual") redirect("/dashboard/client");
    redirect("/login?unauthorized=true");
  }

  return {
    id: user.id,
    email: user.email || "",
    fullName: profile.full_name || fallbackName,
    role: expectedRole,
  };
}

/**
 * Per-request memoized (`React.cache`) authoritative Artist verification check.
 * Enforces all 5 conditions for Business Directory, Business Gigs, and Applications:
 *   1. Authenticated user (`auth.getUser()`)
 *   2. `public.profiles.role = 'artist'`
 *   3. `public.artist_profiles.is_verified = true`
 *   4. `public.artist_profiles.profile_status = 'published'`
 *   5. Account is not suspended or rejected
 * Never cached across requests so Admin verification/revocation takes effect immediately.
 */
export const getVerifiedArtistEligibility = cache(
  async (): Promise<VerifiedArtistEligibilityContext> => {
    const verified = await getVerifiedUserProfile();
    if (!verified) {
      return {
        viewerState: "unauthenticated",
        role: null,
        userId: null,
        supabase: null,
        profileStatus: null,
        isVerified: false,
        canAccessBusinessOpportunities: false,
      };
    }

    if (verified.profile.role !== "artist") {
      return {
        viewerState: "non_artist",
        role: verified.profile.role,
        userId: verified.user.id,
        supabase: verified.supabase,
        profileStatus: null,
        isVerified: false,
        canAccessBusinessOpportunities: false,
      };
    }

    const { data: ap, error } = await verified.supabase
      .from("artist_profiles")
      .select("profile_status, is_verified")
      .eq("id", verified.user.id)
      .maybeSingle();

    if (error || !ap) {
      return {
        viewerState: "unverified_artist",
        role: "artist",
        userId: verified.user.id,
        supabase: verified.supabase,
        profileStatus: null,
        isVerified: false,
        canAccessBusinessOpportunities: false,
      };
    }

    const profileStatus = ap.profile_status ?? null;
    const isVerified = ap.is_verified === true;
    const isPublishedActive =
      profileStatus === "published" &&
      profileStatus !== "suspended" &&
      profileStatus !== "rejected";
    const eligible = isVerified && isPublishedActive;

    return {
      viewerState: eligible ? "verified_artist" : "unverified_artist",
      role: "artist",
      userId: verified.user.id,
      supabase: verified.supabase,
      profileStatus,
      isVerified,
      canAccessBusinessOpportunities: eligible,
    };
  }
);
