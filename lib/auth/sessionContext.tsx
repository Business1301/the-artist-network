"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  getCurrentUserWithStatus,
  type AuthUserCheckStatus,
  type CurrentUser,
} from "@/app/auth/actions";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export type AuthUiStatus =
  | "unknown"
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "timeout";

interface AuthSessionContextValue {
  status: AuthUiStatus;
  user: CurrentUser | null;
  syncFromServer: (user: CurrentUser | null, status: AuthUserCheckStatus) => void;
  markSignedOut: () => void;
  refreshAuthState: () => Promise<void>;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

const AUTH_CHANNEL_NAME = "tan-auth-sync";

/**
 * UI-only presentation mirror keeping authenticated display state consistent across
 * Next.js route transitions, Suspense skeletons, and cross-tab logout/account switches.
 *
 * SECURITY: Never use this context or client state to grant access to protected
 * data, Server Actions, dashboards, or database queries. All security decisions
 * stay strictly on the server (`supabase.auth.getUser()` + `public.profiles` + RLS).
 */
export function AuthSessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<AuthUiStatus>("unknown");
  const [user, setUser] = useState<CurrentUser | null>(null);

  const userRef = useRef<CurrentUser | null>(null);
  const statusRef = useRef<AuthUiStatus>("unknown");
  const pendingBrowserAuthUserIdRef = useRef<string | null>(null);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const broadcastAuthEvent = useCallback((type: "SIGNED_OUT" | "ACCOUNT_CHANGED", userId?: string | null) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.removeItem("tan_auth_user");
      if ("BroadcastChannel" in window) {
        const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.postMessage({ type, userId: userId ?? null });
        channel.close();
      }
    } catch {
      // BroadcastChannel unavailable or blocked; ignore safely
    }
  }, []);

  const applyServerResult = useCallback(
    (nextUser: CurrentUser | null, serverStatus: AuthUserCheckStatus) => {
      if (serverStatus === "authenticated" && nextUser) {
        const switchedAccount =
          userRef.current !== null && userRef.current.id !== nextUser.id;
        userRef.current = nextUser;
        statusRef.current = "authenticated";
        setUser((prev) =>
          prev &&
          prev.id === nextUser.id &&
          prev.role === nextUser.role &&
          prev.email === nextUser.email &&
          prev.fullName === nextUser.fullName
            ? prev
            : nextUser
        );
        setStatus("authenticated");
        if (switchedAccount) {
          broadcastAuthEvent("ACCOUNT_CHANGED", nextUser.id);
        }
        return;
      }

      if (serverStatus === "timeout") {
        // Surface transient timeout cleanly without falsely claiming signed out
        const resolvedTimeoutStatus =
          statusRef.current === "authenticated" ? "authenticated" : "timeout";
        statusRef.current = resolvedTimeoutStatus;
        setStatus((prev) => (prev === "authenticated" ? "authenticated" : "timeout"));
        return;
      }

      // Confirmed signed out by server
      userRef.current = null;
      statusRef.current = "unauthenticated";
      setUser(null);
      setStatus("unauthenticated");
    },
    [broadcastAuthEvent]
  );

  const markSignedOut = useCallback(() => {
    pendingBrowserAuthUserIdRef.current = null;
    userRef.current = null;
    statusRef.current = "unauthenticated";
    setUser(null);
    setStatus("unauthenticated");
    broadcastAuthEvent("SIGNED_OUT", null);
  }, [broadcastAuthEvent]);

  const refreshAuthState = useCallback(async () => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }

    const work = (async () => {
      pendingBrowserAuthUserIdRef.current = null;
      if (statusRef.current !== "authenticated") {
        statusRef.current = "loading";
      }
      setStatus((prev) => (prev === "authenticated" ? prev : "loading"));
      try {
        const res = await getCurrentUserWithStatus();
        applyServerResult(res.user, res.status);
      } catch {
        if (statusRef.current !== "authenticated") {
          statusRef.current = "timeout";
        }
        setStatus((prev) => (prev === "authenticated" ? "authenticated" : "timeout"));
      } finally {
        inFlightRefreshRef.current = null;
      }
    })();

    inFlightRefreshRef.current = work;
    return work;
  }, [applyServerResult]);

  const syncFromServer = useCallback(
    (nextUser: CurrentUser | null, serverStatus: AuthUserCheckStatus) => {
      const pendingBrowserUserId = pendingBrowserAuthUserIdRef.current;
      pendingBrowserAuthUserIdRef.current = null;

      applyServerResult(nextUser, serverStatus);

      // Reconcile only if browser Supabase reported a different session during initial hydration
      if (
        pendingBrowserUserId &&
        ((serverStatus === "unauthenticated") ||
          (serverStatus === "authenticated" &&
            nextUser &&
            nextUser.id !== pendingBrowserUserId))
      ) {
        void refreshAuthState().then(() => router.refresh());
      }
    },
    [applyServerResult, refreshAuthState, router]
  );

  // Listen to browser Supabase auth transitions & cross-tab BroadcastChannel events
  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.removeItem("tan_auth_user");

    let channel: BroadcastChannel | null = null;
    if ("BroadcastChannel" in window) {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (event) => {
          const payload = event.data as { type?: string; userId?: string | null } | null;
          if (!payload) return;
          if (payload.type === "SIGNED_OUT") {
            pendingBrowserAuthUserIdRef.current = null;
            userRef.current = null;
            statusRef.current = "unauthenticated";
            setUser(null);
            setStatus("unauthenticated");
            router.refresh();
          } else if (
            payload.type === "ACCOUNT_CHANGED" &&
            payload.userId &&
            userRef.current?.id !== payload.userId
          ) {
            void refreshAuthState().then(() => router.refresh());
          }
        };
      } catch {
        channel = null;
      }
    }

    if (!isSupabaseConfigured()) {
      return () => {
        channel?.close();
      };
    }

    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // Ignore INITIAL_SESSION so transient local browser hydration delays
      // never overwrite an authoritative server-verified session.
      if (event === "INITIAL_SESSION") {
        return;
      }

      if (event === "SIGNED_OUT") {
        const hadUser = userRef.current !== null;
        pendingBrowserAuthUserIdRef.current = null;
        userRef.current = null;
        statusRef.current = "unauthenticated";
        setUser(null);
        setStatus("unauthenticated");
        if (hadUser) {
          router.refresh();
        }
        return;
      }

      if (
        (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") &&
        session?.user?.id
      ) {
        if (userRef.current?.id === session.user.id) {
          return;
        }
        // Defer during initial SSR hydration (status === "unknown") so server-verified
        // Navbar sync can claim the matching session without a duplicate POST/router.refresh().
        if (statusRef.current === "unknown") {
          pendingBrowserAuthUserIdRef.current = session.user.id;
          return;
        }
        void refreshAuthState().then(() => router.refresh());
      }
    });

    return () => {
      subscription.unsubscribe();
      channel?.close();
    };
  }, [refreshAuthState, router]);

  return (
    <AuthSessionContext.Provider
      value={{
        status,
        user,
        syncFromServer,
        markSignedOut,
        refreshAuthState,
      }}
    >
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionContextValue | null {
  return useContext(AuthSessionContext);
}

/**
 * Lightweight side-effect helper for SSR-authenticated layouts/components
 * to mirror verified server session state into the root UI context after mount.
 */
export function AuthSessionSync({
  user,
  status = user ? "authenticated" : "unauthenticated",
}: {
  user: CurrentUser | null;
  status?: AuthUserCheckStatus;
}) {
  const ctx = useAuthSession();
  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const userEmail = user?.email ?? null;
  const userName = user?.fullName ?? null;

  useEffect(() => {
    if (!ctx) return;
    const syncedUser =
      userId && userRole
        ? {
            id: userId,
            email: userEmail || "",
            role: userRole,
            fullName: userName || "",
          }
        : null;
    ctx.syncFromServer(syncedUser, status);
  }, [ctx, userId, userRole, userEmail, userName, status]);

  return null;
}
