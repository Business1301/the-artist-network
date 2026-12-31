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
 * Reads Supabase auth cookies ONLY as a non-authoritative token-refresh hint
 * so edge proxy can skip redundant remote `getUser()` calls when the access
 * token `exp` is fresh. Server layouts/actions STILL strictly execute live
 * `supabase.auth.getUser()` + `public.profiles` DB verification.
 */
export function hasFreshSupabaseAccessTokenCookie(
  cookies: ReadonlyArray<{ name: string; value: string }>,
  minRemainingSeconds = 60
): boolean {
  const tokenGroups = new Map<string, Array<{ index: number; value: string }>>();

  for (const cookie of cookies) {
    if (!isSupabaseAuthCookieName(cookie.name)) {
      continue;
    }
    const chunkMatch = cookie.name.match(/^(.*-auth-token)(?:\.(\d+))?$/);
    if (!chunkMatch) {
      continue;
    }
    const baseName = chunkMatch[1];
    const index = chunkMatch[2] ? Number(chunkMatch[2]) : 0;
    const list = tokenGroups.get(baseName) || [];
    list.push({ index, value: cookie.value });
    tokenGroups.set(baseName, list);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  for (const chunks of tokenGroups.values()) {
    chunks.sort((a, b) => a.index - b.index);
    const rawCombined = chunks.map((c) => c.value).join("");
    if (!rawCombined) continue;

    let decoded = rawCombined;
    try {
      if (decoded.startsWith("base64-")) {
        decoded = Buffer.from(decoded.slice(7), "base64url").toString("utf8");
      } else if (decoded.includes("%")) {
        const uriDecoded = decodeURIComponent(decoded);
        decoded = uriDecoded.startsWith("base64-")
          ? Buffer.from(uriDecoded.slice(7), "base64url").toString("utf8")
          : uriDecoded;
      }

      const sessionObj = JSON.parse(decoded) as {
        access_token?: unknown;
        expires_at?: unknown;
      };
      if (
        !sessionObj ||
        typeof sessionObj.access_token !== "string" ||
        !sessionObj.access_token
      ) {
        continue;
      }

      let exp =
        typeof sessionObj.expires_at === "number" &&
        Number.isFinite(sessionObj.expires_at)
          ? sessionObj.expires_at
          : null;

      if (exp === null) {
        const parts = sessionObj.access_token.split(".");
        if (parts.length !== 3) continue;
        const payloadJson = Buffer.from(parts[1], "base64url").toString("utf8");
        const jwtPayload = JSON.parse(payloadJson) as { exp?: unknown };
        if (
          typeof jwtPayload.exp === "number" &&
          Number.isFinite(jwtPayload.exp)
        ) {
          exp = jwtPayload.exp;
        }
      }

      if (exp !== null && exp - nowSec > minRemainingSeconds) {
        return true;
      }
    } catch {
      // Unreadable/malformed cookie value falls back fail-safe to remote verification
      continue;
    }
  }

  return false;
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
