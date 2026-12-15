/**
 * Shared predicate identifying genuine Supabase session cookies while excluding
 * transient PKCE flow artifacts such as `*-auth-token-code-verifier`.
 */
export function isSupabaseAuthCookieName(name: string): boolean {
  if (!name.startsWith("sb-") || name.endsWith("-code-verifier")) {
    return false;
  }
  return name.includes("-auth-token") || name.endsWith("-token");
}

/**
 * Checks browser document cookies safely on client mounts only.
 * Never call during SSR render paths where `document` is undefined.
 */
export function hasSupabaseAuthCookieInDocument(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  return document.cookie.split(";").some((cookie) => {
    const eqIdx = cookie.indexOf("=");
    const rawName = eqIdx === -1 ? cookie : cookie.slice(0, eqIdx);
    return isSupabaseAuthCookieName(rawName.trim());
  });
}
