export interface PublicSupabaseEnvConfig {
  url: string;
  key: string;
}

/**
 * Resolves and validates public Supabase project URL and client API key.
 * Supports either `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
 * consistently across SSR, `"use cache"` public catalog queries, Edge proxy, and Client bundles.
 */
export function getPublicSupabaseConfig(): PublicSupabaseEnvConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (
    !url ||
    !key ||
    url.includes("your-project-ref") ||
    key.includes("your-anon-key") ||
    !url.startsWith("https://")
  ) {
    return null;
  }

  return { url, key };
}
