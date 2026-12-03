import { createClient } from "@supabase/supabase-js";
import { getPublicSupabaseConfig } from "./config";

/**
 * Cookie-less Supabase anonymous client strictly for `"use cache"` queries
 * reading 100% public, published catalog data (`profile_status = 'published'`).
 * Never reads `cookies()`, never attaches user sessions, and never accesses private tables.
 */
export function createPublicAnonClient() {
  const config = getPublicSupabaseConfig();
  if (!config) {
    return null;
  }

  return createClient(config.url, config.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
