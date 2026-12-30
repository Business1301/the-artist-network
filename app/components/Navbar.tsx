"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  signOutAction,
  type AuthUserCheckStatus,
  type CurrentUser,
} from "@/app/auth/actions";
import { useAuthSession } from "@/lib/auth/sessionContext";
import { hasSupabaseAuthCookieInDocument } from "@/lib/supabase/authCookie";

export type NavbarUser = CurrentUser;

interface NavbarProps {
  initialUser?: NavbarUser | null;
  initialAuthStatus?: AuthUserCheckStatus | "loading";
  fallbackMode?: boolean;
}

const primaryNavLinks = [
  { label: "Home", href: "/" },
  { label: "Discover Artists", href: "/artists" },
  { label: "Local Events", href: "/local-events" },
  { label: "Categories", href: "/categories" },
  { label: "Opportunities", href: "/opportunities" },
];

const secondaryNavLinks = [
  { label: "For Venues & Clients", href: "/#for-businesses" },
  { label: "How It Works", href: "/#how-it-works" },
];

const navLinks = [...primaryNavLinks, ...secondaryNavLinks];

function isNavLinkActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") {
    return pathname === "/";
  }
  if (href.startsWith("/#")) {
    return false;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function ActiveAwareNavLink({
  href,
  label,
  defaultClassName,
  activeClassName,
  onClick,
}: {
  href: string;
  label: string;
  defaultClassName: string;
  activeClassName: string;
  onClick?: () => void;
}) {
  const pathname = usePathname();
  const active = isNavLinkActive(pathname, href);

  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={active ? activeClassName : defaultClassName}
    >
      {label}
    </Link>
  );
}

export default function Navbar({
  initialUser,
  initialAuthStatus,
  fallbackMode = false,
}: NavbarProps) {
  const sessionCtx = useAuthSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const timeoutRetryAttemptedRef = useRef(false);
  const bareMountCheckedRef = useRef(false);

  useEffect(() => {
    if (!moreOpen && !menuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMoreOpen(false);
        setMenuOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        moreOpen &&
        moreMenuRef.current &&
        !moreMenuRef.current.contains(event.target as Node)
      ) {
        setMoreOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [moreOpen, menuOpen]);

  // Synchronize authoritative server verification into root UI continuity context after mount.
  useEffect(() => {
    if (!sessionCtx || fallbackMode) return;

    if (initialUser !== undefined) {
      const resolvedStatus: AuthUserCheckStatus =
        initialAuthStatus && initialAuthStatus !== "loading"
          ? initialAuthStatus
          : initialUser
            ? "authenticated"
            : "unauthenticated";
      sessionCtx.syncFromServer(initialUser, resolvedStatus);

      if (resolvedStatus === "timeout" && !timeoutRetryAttemptedRef.current) {
        timeoutRetryAttemptedRef.current = true;
        void sessionCtx.refreshAuthState();
      }
      return;
    }

    if (bareMountCheckedRef.current) return;
    bareMountCheckedRef.current = true;

    if (sessionCtx.status === "authenticated" && sessionCtx.user) {
      return;
    }

    if (hasSupabaseAuthCookieInDocument()) {
      void sessionCtx.refreshAuthState();
    } else {
      sessionCtx.syncFromServer(null, "unauthenticated");
    }
  }, [sessionCtx, fallbackMode, initialUser, initialAuthStatus]);

  // Determine display-only user & status without resetting authenticated state on fallback skeletons
  let user: NavbarUser | null = null;
  if (fallbackMode || initialUser === undefined) {
    user = sessionCtx?.user ?? null;
  } else if (initialUser) {
    user = initialUser;
  } else if (initialAuthStatus === "timeout") {
    user = sessionCtx?.user ?? null;
  } else {
    user = null;
  }

  const isSessionUnknown = !sessionCtx || sessionCtx.status === "unknown";

  const isAuthLoading =
    !user &&
    (fallbackMode || initialUser === undefined) &&
    (sessionCtx?.status === "loading" ||
      (isSessionUnknown && (fallbackMode || initialAuthStatus === "loading")));

  const isAuthTimeout =
    !user &&
    (initialAuthStatus === "timeout" ||
      (!fallbackMode && sessionCtx?.status === "timeout"));

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    sessionCtx?.markSignedOut();

    try {
      await signOutAction();
    } catch (err) {
      console.error("Sign out error:", err);
    }

    if (typeof window !== "undefined") {
      localStorage.removeItem("tan_auth_user");
      setIsLoggingOut(false);
      setMenuOpen(false);
      window.location.replace(`${window.location.origin}/`);
      return;
    }

    setIsLoggingOut(false);
    setMenuOpen(false);
  };

  const getDashboardDestination = (role?: string) => {
    switch (role) {
      case "admin":
        return { href: "/admin", label: "Admin Dashboard", badge: "🛡️" };
      case "business":
        return { href: "/dashboard/restaurant", label: "Business Dashboard", badge: "🏢" };
      case "individual":
        return { href: "/dashboard/client", label: "My Enquiries", badge: "👤" };
      default:
        return { href: "/dashboard/artist", label: "Artist Dashboard", badge: "🎨" };
    }
  };

  const dashboard = getDashboardDestination(user?.role);

  const desktopDefault =
    "px-2.5 py-1.5 rounded-lg text-[13px] xl:text-sm font-medium text-gray-600 hover:text-gray-950 hover:bg-gray-100/80 transition-colors whitespace-nowrap";
  const desktopActive =
    "px-2.5 py-1.5 rounded-lg text-[13px] xl:text-sm font-semibold text-blue-700 bg-blue-50/90 ring-1 ring-inset ring-blue-200/70 transition-colors whitespace-nowrap";

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 lg:gap-6 h-16 lg:h-[72px]">
          {/* Left Group: Brand Logo + Desktop Primary Navigation */}
          <div className="flex items-center gap-6 xl:gap-8 min-w-0">
            <Link
              href="/"
              onClick={() => {
                setMenuOpen(false);
                setMoreOpen(false);
              }}
              className="flex items-center group shrink-0 py-1"
            >
              <div className="flex flex-col leading-none">
                <span className="text-[8px] font-black tracking-widest text-gray-500 uppercase">
                  THE
                </span>
                <span className="text-2xl font-black text-gray-950 tracking-tighter group-hover:text-blue-600 transition-colors font-serif">
                  Artist
                </span>
                <span className="text-[8px] font-black tracking-[0.2em] text-gray-900 uppercase -mt-0.5">
                  NETWORK
                </span>
              </div>
            </Link>

            {/* Desktop Nav Links (hidden below lg to avoid crowding tablet headers) */}
            <div
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-1 xl:gap-1.5"
            >
              {primaryNavLinks.map((link) => (
                <Suspense
                  key={link.label}
                  fallback={
                    <Link href={link.href} className={desktopDefault}>
                      {link.label}
                    </Link>
                  }
                >
                  <ActiveAwareNavLink
                    href={link.href}
                    label={link.label}
                    defaultClassName={desktopDefault}
                    activeClassName={desktopActive}
                  />
                </Suspense>
              ))}

              {/* Secondary links render inline on wide desktop (xl+), collapse into More menu on lg */}
              {secondaryNavLinks.map((link) => (
                <div key={link.label} className="hidden xl:flex">
                  <Suspense
                    fallback={
                      <Link href={link.href} className={desktopDefault}>
                        {link.label}
                      </Link>
                    }
                  >
                    <ActiveAwareNavLink
                      href={link.href}
                      label={link.label}
                      defaultClassName={desktopDefault}
                      activeClassName={desktopActive}
                    />
                  </Suspense>
                </div>
              ))}

              <div ref={moreMenuRef} className="relative xl:hidden">
                <button
                  type="button"
                  onClick={() => setMoreOpen((prev) => !prev)}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-gray-600 hover:text-gray-950 hover:bg-gray-100/80 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>More</span>
                  <svg
                    className={`w-3.5 h-3.5 text-gray-500 transition-transform ${moreOpen ? "rotate-180" : ""
                      }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {moreOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 mt-2 w-56 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg shadow-gray-900/5 z-50"
                  >
                    {secondaryNavLinks.map((link) => (
                      <Suspense
                        key={link.label}
                        fallback={
                          <Link
                            href={link.href}
                            onClick={() => setMoreOpen(false)}
                            className="block px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-blue-600 transition-colors whitespace-nowrap"
                          >
                            {link.label}
                          </Link>
                        }
                      >
                        <ActiveAwareNavLink
                          href={link.href}
                          label={link.label}
                          defaultClassName="block px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-blue-600 transition-colors whitespace-nowrap"
                          activeClassName="block px-3 py-2 rounded-lg text-sm font-semibold bg-blue-50 text-blue-700 transition-colors whitespace-nowrap"
                          onClick={() => setMoreOpen(false)}
                        />
                      </Suspense>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Controls: Authenticated Dashboard vs Guest Buttons + Mobile/Tablet Hamburger */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {user ? (
              <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                <Link
                  href={dashboard.href}
                  prefetch={false}
                  className={`inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-lg text-white font-semibold text-xs sm:text-[13px] shadow-xs transition-colors whitespace-nowrap shrink-0 ${user.role === "admin"
                    ? "bg-purple-600 hover:bg-purple-700"
                    : user.role === "business"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : user.role === "individual"
                        ? "bg-indigo-600 hover:bg-indigo-700"
                        : "bg-blue-600 hover:bg-blue-700"
                    }`}
                >
                  <span aria-hidden="true">{dashboard.badge}</span>
                  <span>{dashboard.label}</span>
                </Link>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={isLoggingOut}
                  className="hidden sm:inline-flex items-center h-9 px-2.5 rounded-lg text-[13px] font-medium text-gray-600 hover:text-rose-600 hover:bg-rose-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoggingOut ? "Signing out..." : "Log Out"}
                </button>
              </div>
            ) : isAuthLoading ? (
              <div
                aria-label="Verifying session"
                className="flex items-center gap-2 shrink-0"
              >
                <div className="h-9 w-28 sm:w-36 rounded-lg bg-gray-100 border border-gray-200/70 animate-pulse" />
              </div>
            ) : (
              <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                {isAuthTimeout && (
                  <button
                    type="button"
                    onClick={() => void sessionCtx?.refreshAuthState()}
                    title="Temporary authentication timeout — click to retry session verification"
                    className="hidden md:inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Retry session</span>
                  </button>
                )}

                <Link
                  href="/login"
                  className="hidden min-[360px]:inline-flex items-center h-9 px-2 sm:px-2.5 rounded-lg text-xs sm:text-[13px] font-semibold text-gray-700 hover:text-blue-600 hover:bg-gray-100/70 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </Link>

                <Link
                  href="/signup?role=business"
                  className="hidden md:inline-flex items-center h-9 px-3.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 hover:border-gray-400 text-gray-800 font-semibold text-[13px] transition-colors whitespace-nowrap shrink-0"
                >
                  Join as Business
                </Link>

                <Link
                  href="/signup?role=artist"
                  className="inline-flex items-center h-9 px-3 sm:px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-[13px] shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  Join as Artist
                </Link>
              </div>
            )}

            {/* Hamburger Button (only on mobile and narrow tablet below lg) */}
            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              className="lg:hidden p-2 rounded-lg text-gray-700 hover:text-gray-950 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
              aria-label="Toggle navigation menu"
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation-drawer"
            >
              <svg
                className="w-6 h-6 stroke-current"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
              >
                {menuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Drawer */}
      {menuOpen && (
        <div
          id="mobile-navigation-drawer"
          className="lg:hidden border-t border-gray-100 bg-white px-4 pt-3 pb-6 shadow-xl space-y-3 animate-fadeIn"
        >
          <div className="flex flex-col space-y-1.5">
            {navLinks.map((link) => {
              const mobileDefault =
                "px-3 py-2.5 rounded-xl border border-transparent text-sm font-semibold text-gray-800 hover:bg-gray-50 hover:text-blue-600 transition-colors";
              const mobileActive =
                "px-3 py-2.5 rounded-xl border border-blue-200/80 bg-blue-50 text-sm font-bold text-blue-700 transition-colors";

              return (
                <Suspense
                  key={link.label}
                  fallback={
                    <Link
                      href={link.href}
                      onClick={() => setMenuOpen(false)}
                      className={mobileDefault}
                    >
                      {link.label}
                    </Link>
                  }
                >
                  <ActiveAwareNavLink
                    href={link.href}
                    label={link.label}
                    defaultClassName={mobileDefault}
                    activeClassName={mobileActive}
                    onClick={() => setMenuOpen(false)}
                  />
                </Suspense>
              );
            })}
          </div>

          <div className="pt-3 border-t border-gray-100 flex flex-col gap-2">
            {user ? (
              <>
                <div className="px-3 py-1.5 text-xs text-gray-500 flex items-center justify-between">
                  <span className="truncate font-medium">{user.fullName || user.email}</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-gray-100 text-gray-700">
                    {user.role}
                  </span>
                </div>

                <Link
                  href={dashboard.href}
                  prefetch={false}
                  onClick={() => setMenuOpen(false)}
                  className={`w-full text-center py-2.5 rounded-xl text-white text-sm font-bold shadow-xs transition-colors ${user.role === "admin"
                    ? "bg-purple-600 hover:bg-purple-700"
                    : user.role === "business"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : user.role === "individual"
                        ? "bg-indigo-600 hover:bg-indigo-700"
                        : "bg-blue-600 hover:bg-blue-700"
                    }`}
                >
                  {dashboard.badge} {dashboard.label}
                </Link>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={isLoggingOut}
                  className="w-full text-center py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  {isLoggingOut ? "Signing out..." : "Log Out"}
                </button>
              </>
            ) : isAuthLoading ? (
              <div className="py-3 text-center text-xs font-semibold text-gray-500">
                Verifying your session...
              </div>
            ) : (
              <>
                {isAuthTimeout && (
                  <button
                    type="button"
                    onClick={() => void sessionCtx?.refreshAuthState()}
                    className="w-full text-center py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold"
                  >
                    Session check timed out · Retry verification
                  </button>
                )}
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-800 hover:bg-gray-50 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup?role=individual"
                  onClick={() => setMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-sm font-bold shadow-xs transition-colors"
                >
                  Join as Individual
                </Link>
                <Link
                  href="/signup?role=business"
                  onClick={() => setMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-xl border border-purple-200 bg-purple-50 text-purple-700 text-sm font-bold shadow-xs transition-colors"
                >
                  Join as Business
                </Link>
                <Link
                  href="/signup?role=artist"
                  onClick={() => setMenuOpen(false)}
                  className="w-full text-center py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-xs transition-colors"
                >
                  Join as Artist
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
