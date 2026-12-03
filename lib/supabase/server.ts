import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicSupabaseConfig } from "./config";

export function isSupabaseConfigured(): boolean {
  return getPublicSupabaseConfig() !== null;
}

export async function createClient() {
  const cookieStore = await cookies();
  const config = getPublicSupabaseConfig();
  const url = config?.url || "https://placeholder.supabase.co";
  const key = config?.key || "placeholder-key";

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have proxy/middleware refreshing sessions.
        }
      },
    },
  });
}

