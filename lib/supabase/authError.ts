import { isAuthRetryableFetchError } from "@supabase/supabase-js";

const TRANSIENT_ERROR_PATTERNS = [
  "fetch failed",
  "failed to fetch",
  "networkerror",
  "network error",
  "network request failed",
  "econnreset",
  "econnrefused",
  "etimedout",
  "ehostunreach",
  "enotfound",
  "socket hang up",
  "timed out",
  "timeout",
  "aborted",
];

/**
 * Identifies transient network, transport, or upstream 5xx/timeout errors so
 * temporary connectivity glitches never falsely destroy valid auth cookies or
 * misreport a connection delay as an unauthorized/forbidden account error.
 *
 * Invalid/expired/revoked credentials (HTTP 400 validation_failed,
 * refresh_token_not_found, refresh_token_already_used, session_expired,
 * 401/403, missing session) MUST return false so auth always fails closed.
 */
export function isTransientAuthError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    if (typeof error === "string") {
      const lower = error.toLowerCase();
      return TRANSIENT_ERROR_PATTERNS.some((p) => lower.includes(p));
    }
    return false;
  }

  if (isAuthRetryableFetchError(error)) {
    return true;
  }

  const record = error as {
    name?: unknown;
    status?: unknown;
    code?: unknown;
    message?: unknown;
    cause?: unknown;
  };

  if (record.name === "AuthRetryableFetchError" || record.name === "AbortError") {
    return true;
  }

  if (typeof record.status === "number") {
    if (record.status === 0 || record.status >= 500) {
      return true;
    }
    if (record.status >= 400 && record.status < 500) {
      return false;
    }
  }

  const msg = typeof record.message === "string" ? record.message.toLowerCase() : "";
  if (TRANSIENT_ERROR_PATTERNS.some((p) => msg.includes(p))) {
    return true;
  }

  if (record.cause && isTransientAuthError(record.cause)) {
    return true;
  }

  return false;
}

export type TimedPromiseResult<T> =
  | { status: "resolved"; value: T }
  | { status: "rejected"; error: unknown }
  | { status: "timeout" };

/**
 * Races an async operation against a bounded timeout while ensuring the inner
 * promise's late rejection cannot surface as an unhandled rejection.
 */
export async function withPromiseTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<TimedPromiseResult<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const wrappedPromise: Promise<TimedPromiseResult<T>> = promise.then(
    (value) => ({ status: "resolved" as const, value }),
    (error: unknown) => ({ status: "rejected" as const, error })
  );

  const timeoutPromise: Promise<TimedPromiseResult<T>> = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ status: "timeout" as const }), timeoutMs);
  });

  try {
    return await Promise.race([wrappedPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
