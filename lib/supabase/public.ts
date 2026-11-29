import { createClient } from "@supabase/supabase-js";

/**
 * Cookie-less Supabase anonymous client strictly for `"use cache"` queries
 * reading 100% public, published catalog data (`profile_status = 'published'`).
 * Never reads `cookies()`, never attaches user sessions, and never accesses private tables.
 */
export function createPublicAnonClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
