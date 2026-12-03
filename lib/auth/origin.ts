import type { NextRequest } from "next/server";

export const PRODUCTION_CANONICAL_ORIGIN = "https://the-artist-network.vercel.app";
export const LEGACY_NETLIFY_ORIGIN = "https://artist-net-v1.netlify.app";

const TRUSTED_PRODUCTION_ORIGINS = new Set<string>([
  PRODUCTION_CANONICAL_ORIGIN,
  LEGACY_NETLIFY_ORIGIN,
]);

const LOOPBACK_HOST_REGEX = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;

function isCloudDeployment(): boolean {
  return process.env.VERCEL === "1" || process.env.NETLIFY === "true";
}

function resolveAllowedConfiguredOrigin(): string | null {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL?.trim(),
    process.env.NETLIFY === "true" ? process.env.URL?.trim() : undefined,
    process.env.VERCEL === "1" && process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
      : undefined,
  ];

  for (const envUrl of candidates) {
    if (!envUrl) continue;
    try {
      const parsed = new URL(envUrl);
      if (TRUSTED_PRODUCTION_ORIGINS.has(parsed.origin)) {
        return parsed.origin;
      }
      if (
        !isCloudDeployment() &&
        parsed.protocol === "http:" &&
        LOOPBACK_HOST_REGEX.test(parsed.host)
      ) {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed env value and continue through explicit allowlist
    }
  }

  return null;
}

/**
 * Resolves the canonical origin for auth callbacks and server-side redirects.
 * Strictly pinned to an explicit trusted-origin allowlist with Vercel as primary
 * Production origin so arbitrary Host, X-Forwarded-Host, Origin, Referer,
 * or untrusted preview subdomains can never hijack redirect destinations.
 */
export function getCanonicalSiteOrigin(request?: NextRequest): string {
  const configuredOrigin = resolveAllowedConfiguredOrigin();
  if (configuredOrigin) {
    return configuredOrigin;
  }

  if (process.env.VERCEL === "1") {
    return PRODUCTION_CANONICAL_ORIGIN;
  }

  if (process.env.NETLIFY === "true") {
    return LEGACY_NETLIFY_ORIGIN;
  }

  // Local development / self-hosted HTTP test harness: allow direct loopback hosts only
  if (request) {
    const headerHost = request.headers.get("host")?.split(",")[0]?.trim() || "";
    if (LOOPBACK_HOST_REGEX.test(headerHost)) {
      return `http://${headerHost}`;
    }
    const reqHost = request.nextUrl.host;
    if (LOOPBACK_HOST_REGEX.test(reqHost)) {
      return `http://${reqHost}`;
    }
  }

  return PRODUCTION_CANONICAL_ORIGIN;
}

/**
 * Resolves a canonical origin inside Server Actions without trusting
 * arbitrary Host/Origin/Referer/X-Forwarded-Host domains.
 */
export function getServerActionSiteOrigin(hostHeader?: string | null): string {
  const configuredOrigin = resolveAllowedConfiguredOrigin();
  if (configuredOrigin) {
    return configuredOrigin;
  }

  if (process.env.VERCEL === "1") {
    return PRODUCTION_CANONICAL_ORIGIN;
  }

  if (process.env.NETLIFY === "true") {
    return LEGACY_NETLIFY_ORIGIN;
  }

  const trimmedHost = hostHeader?.trim() || "";
  if (LOOPBACK_HOST_REGEX.test(trimmedHost)) {
    return `http://${trimmedHost}`;
  }

  return PRODUCTION_CANONICAL_ORIGIN;
}
