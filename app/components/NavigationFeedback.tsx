"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLinkStatus } from "next/link";

function SearchParamsChangeObserver({
  onRouteChange,
}: {
  onRouteChange: (searchStr: string) => void;
}) {
  const searchParams = useSearchParams();
  const searchStr = searchParams.toString();

  useEffect(() => {
    onRouteChange(searchStr);
  }, [searchStr, onRouteChange]);

  return null;
}

/**
 * Global instant click-to-navigation progress feedback.
 * Mounted directly in RootLayout (outside Suspense) so the capture-phase
 * click listener attaches immediately at root hydration (<16ms click response).
 */
export function NavigationFeedback() {
  const pathname = usePathname();
  const [searchStr, setSearchStr] = useState("");
  const routeKey = `${pathname}?${searchStr}`;

  const [navigatingState, setNavigatingState] = useState<{
    fromRoute: string;
    id: number;
  } | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = useCallback((nextSearch: string) => {
    setSearchStr(nextSearch);
  }, []);

  const isNavigating =
    navigatingState !== null && navigatingState.fromRoute === routeKey;

  useEffect(() => {
    if (!isNavigating && safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, [isNavigating]);

  useEffect(() => {
    const handleClickCapture = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      if (
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        anchor.getAttribute("data-no-progress") === "true"
      ) {
        return;
      }

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:") ||
        rawHref.startsWith("javascript:")
      ) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;

        const currentParams = new URLSearchParams(window.location.search).toString();
        const destParams = new URLSearchParams(dest.search).toString();
        const currentFull = `${window.location.pathname}?${currentParams}`;
        const destFull = `${dest.pathname}?${destParams}`;
        if (destFull === currentFull) {
          return;
        }

        if (safetyTimerRef.current) {
          clearTimeout(safetyTimerRef.current);
        }
        setSearchStr(currentParams);
        setNavigatingState((prev) => ({
          fromRoute: currentFull,
          id: (prev?.id ?? 0) + 1,
        }));

        safetyTimerRef.current = setTimeout(() => {
          setNavigatingState(null);
        }, 10000);
      } catch {
        // Ignore malformed URLs
      }
    };

    document.addEventListener("click", handleClickCapture, true);
    return () => {
      document.removeEventListener("click", handleClickCapture, true);
      if (safetyTimerRef.current) {
        clearTimeout(safetyTimerRef.current);
      }
    };
  }, []);

  return (
    <>
      <Suspense fallback={null}>
        <SearchParamsChangeObserver onRouteChange={handleSearchChange} />
      </Suspense>
      {isNavigating && navigatingState && (
        <div
          key={navigatingState.id}
          data-nav-progress="active"
          role="progressbar"
          aria-label="Navigating to page"
          className="fixed top-0 left-0 right-0 z-[100] h-[3px] pointer-events-none bg-purple-100/70"
        >
          <div className="h-full w-full bg-gradient-to-r from-purple-600 via-pink-500 to-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.6)] animate-nav-progress" />
        </div>
      )}
    </>
  );
}

/**
 * Optional inline pending indicator rendered inside any <Link> child
 * while Next.js is streaming the destination route segment.
 */
export function LinkPendingDot({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <span
      aria-hidden="true"
      className={`inline-block w-2 h-2 rounded-full bg-current animate-ping opacity-75 ${className}`}
    />
  );
}
