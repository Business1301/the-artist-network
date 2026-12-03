import { createBrowserClient } from "@supabase/ssr";
import { getPublicSupabaseConfig } from "./config";

export function isSupabaseConfigured(): boolean {
  return getPublicSupabaseConfig() !== null;
}

export function createClient() {
  const config = getPublicSupabaseConfig();
  const url = config?.url || "https://placeholder.supabase.co";
  const key = config?.key || "placeholder-key";

  return createBrowserClient(url, key, {
    auth: {
      // Never auto-consume session credentials from shareable URLs in browser JS.
      // Email verification and password recovery go through /auth/callback server-side.
      detectSessionInUrl: false,
    },
  });
}

