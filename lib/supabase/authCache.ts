import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type AppRole = "admin" | "artist" | "business" | "individual";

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

const AUTH_GET_USER_TIMEOUT_MS = 4000;

export function isSupabaseAuthCookieName(name: string): boolean {
  return name.startsWith("sb-") && name.includes("-auth-token");
}

/**
 * Checks whether the incoming request has at least one Supabase auth cookie.
 * Allows anonymous requests to bail out cleanly without remote Auth calls.
 */
export async function hasSupabaseAuthCookie(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.getAll().some((c) => isSupabaseAuthCookieName(c.name));
}

async function getUserWithTimeout(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<User | null> {
  try {
    const authPromise = supabase.auth.getUser();
    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), AUTH_GET_USER_TIMEOUT_MS)
    );
    const result = await Promise.race([authPromise, timeoutPromise]);
    if (!result || typeof result !== "object" || !("data" in result)) {
      return null;
    }
    if (result.error || !result.data.user) {
      return null;
    }
    return result.data.user;
  } catch {
    return null;
  }
}

/**
 * Per-request memoized (`React.cache`) Supabase user verification.
 * Deduplicates `supabase.auth.getUser()` across layouts, pages, Navbar, Footer,
 * and server-invoked actions within the same request. Never shared across requests.
 */
export const getVerifiedAuthUser = cache(
  async (): Promise<{
    supabase: Awaited<ReturnType<typeof createClient>>;
    user: User | null;
  } | null> => {
    if (!isSupabaseConfigured()) {
      return null;
    }

    const hasCookie = await hasSupabaseAuthCookie();
    if (!hasCookie) {
      return null;
    }

    const supabase = await createClient();
    const user = await getUserWithTimeout(supabase);
    return { supabase, user };
  }
);

/**
 * Per-request memoized (`React.cache`) user + `public.profiles` role check.
 * Always queries `public.profiles` — never trusts `user_metadata`.
 */
export const getVerifiedUserProfile = cache(
  async (): Promise<VerifiedSessionContext | null> => {
    const authCtx = await getVerifiedAuthUser();
    if (!authCtx || !authCtx.user) {
      return null;
    }

    const { supabase, user } = authCtx;
    try {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("id, role, full_name")
        .eq("id", user.id)
        .single();

      if (error || !profile) {
        return null;
      }

      return {
        supabase,
        user,
        profile: {
          id: profile.id,
          role: profile.role,
          full_name: profile.full_name,
        },
      };
    } catch {
      return null;
    }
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

  const authCtx = await getVerifiedAuthUser();
  if (!authCtx || !authCtx.user) {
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
