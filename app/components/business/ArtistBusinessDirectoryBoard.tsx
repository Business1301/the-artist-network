"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import BusinessTrustBadges from "@/app/components/business/BusinessTrustBadges";
import ArtistVerificationRequiredCard from "@/app/components/artist/ArtistVerificationRequiredCard";
import {
  BUSINESS_CATEGORY_LABELS,
  type ActiveBusinessForArtist,
  type ArtistEligibilityState,
  type ArtistOpportunityViewerState,
  type BusinessDirectoryFilterParams,
  sanitizeHttpsUrl,
} from "@/lib/gigs/types";
import { getArtistBusinessDirectoryAction } from "@/app/actions/businessDirectory";

const BUSINESS_CATEGORIES = Object.entries(BUSINESS_CATEGORY_LABELS);

interface ArtistBusinessDirectoryBoardProps {
  viewerState: ArtistOpportunityViewerState;
  viewerRoleLabel?: string;
  initialBusinesses?: ActiveBusinessForArtist[];
  initialEligibility?: ArtistEligibilityState | null;
  initialLoadError?: string | null;
  loginRedirectPath?: string;
  onBrowseGigs?: () => void;
}

export default function ArtistBusinessDirectoryBoard({
  viewerState,
  viewerRoleLabel,
  initialBusinesses = [],
  initialEligibility = null,
  initialLoadError = null,
  loginRedirectPath = "/opportunities/businesses",
  onBrowseGigs,
}: ArtistBusinessDirectoryBoardProps) {
  const [businesses, setBusinesses] =
    useState<ActiveBusinessForArtist[]>(initialBusinesses);
  const [prevInitialBusinesses, setPrevInitialBusinesses] =
    useState<ActiveBusinessForArtist[]>(initialBusinesses);
  if (initialBusinesses !== prevInitialBusinesses) {
    setPrevInitialBusinesses(initialBusinesses);
    setBusinesses(initialBusinesses);
  }
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(initialLoadError);
  const [prevInitialLoadError, setPrevInitialLoadError] =
    useState<string | null>(initialLoadError);
  if (initialLoadError !== prevInitialLoadError) {
    setPrevInitialLoadError(initialLoadError);
    setLoadError(initialLoadError);
  }

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const [hasOpenGigsOnly, setHasOpenGigsOnly] = useState(false);

  const applyFilters = useCallback(
    async (params: BusinessDirectoryFilterParams) => {
      setIsLoading(true);
      setLoadError(null);
      const res = await getArtistBusinessDirectoryAction(params);
      if (res.success && res.data) {
        setBusinesses(res.data);
      } else {
        setLoadError(res.error ?? "Unable to load registered businesses.");
      }
      setIsLoading(false);
    },
    []
  );

  const handleSearch = useCallback(async () => {
    await applyFilters({
      search: search.trim() || undefined,
      category: category || undefined,
      city: city.trim() || undefined,
      hasOpenGigs: hasOpenGigsOnly ? true : null,
    });
  }, [applyFilters, search, category, city, hasOpenGigsOnly]);

  const handleReset = useCallback(async () => {
    setSearch("");
    setCategory("");
    setCity("");
    setHasOpenGigsOnly(false);
    await applyFilters({});
  }, [applyFilters]);

  if (viewerState === "unauthenticated") {
    return (
      <section className="max-w-2xl mx-auto bg-white rounded-3xl border border-gray-200 p-8 sm:p-10 text-center shadow-sm space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto text-2xl">
          🔒
        </div>
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900">
            Please log in as an Artist to browse Businesses.
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 max-w-md mx-auto leading-relaxed">
            The Artist-only Business Directory lets verified Artists discover venues, lounges, cafés, and event businesses — even before they post gigs.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href={`/login?redirectTo=${encodeURIComponent(loginRedirectPath)}`}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
          >
            Log in as Artist
          </Link>
          <Link
            href="/signup?role=artist"
            className="w-full sm:w-auto px-6 py-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs sm:text-sm font-semibold transition-colors"
          >
            Sign up as an Artist
          </Link>
        </div>
      </section>
    );
  }

  if (viewerState === "non_artist") {
    return (
      <section className="max-w-2xl mx-auto bg-white rounded-3xl border border-gray-200 p-8 sm:p-10 text-center shadow-sm space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto text-2xl">
          🛡️
        </div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900">
          Artist-Only Business Directory
        </h2>
        <p className="text-xs sm:text-sm text-gray-600 max-w-lg mx-auto leading-relaxed">
          The Business Directory is accessible exclusively to verified Artist accounts. You are currently signed in with{" "}
          <strong>
            {viewerRoleLabel === "business"
              ? "a Business account"
              : viewerRoleLabel === "admin"
                ? "an Admin account"
                : "a non-Artist account"}
          </strong>
          .
        </p>
        {viewerRoleLabel === "business" && (
          <div className="pt-2">
            <Link
              href="/dashboard/restaurant"
              className="inline-block px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors"
            >
              Manage Your Business Profile &amp; Visibility →
            </Link>
          </div>
        )}
      </section>
    );
  }

  if (viewerState === "unverified_artist") {
    return (
      <ArtistVerificationRequiredCard
        profileStatus={initialEligibility?.profileStatus}
        isVerified={initialEligibility?.isVerified}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Privacy & Directory Scope Banner */}
      <div className="bg-purple-50/70 border border-purple-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-purple-900">
        <div>
          <strong className="font-bold block text-purple-950">
            Artist-Only Registered Business Directory
          </strong>
          <span>
            Showing active Businesses that opted in to Artist discovery — including venues without active gig postings. Suspended accounts never appear. Personal contacts remain private.
          </span>
        </div>
        {onBrowseGigs ? (
          <button
            type="button"
            onClick={onBrowseGigs}
            className="shrink-0 px-4 py-2 rounded-xl bg-white border border-purple-200 text-purple-700 hover:bg-purple-100 font-bold text-xs transition-colors cursor-pointer"
          >
            Browse Open Gigs →
          </button>
        ) : (
          <Link
            href="/opportunities/business-gigs"
            className="shrink-0 px-4 py-2 rounded-xl bg-white border border-purple-200 text-purple-700 hover:bg-purple-100 font-bold text-xs transition-colors"
          >
            Browse Open Gigs →
          </Link>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            placeholder="Search by business name…"
            aria-label="Search by business name"
            className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 bg-gray-50"
          />

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by business category"
            className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 bg-gray-50 min-w-[170px]"
          >
            <option value="">All Categories</option>
            {BUSINESS_CATEGORIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            placeholder="City…"
            aria-label="Filter by city"
            className="w-full sm:w-40 px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 bg-gray-50"
          />

          <button
            type="button"
            onClick={handleSearch}
            disabled={isLoading}
            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isLoading ? "Searching…" : "Filter"}
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={isLoading}
            className="px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-sm font-semibold text-gray-600 disabled:opacity-50 transition-colors cursor-pointer"
          >
            Reset
          </button>
        </div>

        <label className="inline-flex items-center gap-2 mt-3 text-xs text-gray-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={hasOpenGigsOnly}
            onChange={(e) => {
              const checked = e.target.checked;
              setHasOpenGigsOnly(checked);
              applyFilters({
                search: search.trim() || undefined,
                category: category || undefined,
                city: city.trim() || undefined,
                hasOpenGigs: checked ? true : null,
              });
            }}
            className="rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
          />
          Only show businesses with open gig postings
        </label>
      </div>

      {loadError && (
        <div
          role="alert"
          className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3"
        >
          {loadError}
        </div>
      )}

      {!isLoading && businesses.length === 0 && !loadError && (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-2">
          <p className="text-sm font-bold text-gray-800">
            No discoverable businesses match your filters right now.
          </p>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            Businesses appear here once active and opted in to Artist discovery. You can also check active{" "}
            {onBrowseGigs ? (
              <button
                type="button"
                onClick={onBrowseGigs}
                className="text-purple-600 font-semibold underline cursor-pointer"
              >
                Business Gigs
              </button>
            ) : (
              <Link href="/opportunities/business-gigs" className="text-purple-600 font-semibold underline">
                Business Gigs
              </Link>
            )}
            .
          </p>
        </div>
      )}

      {isLoading && (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm text-gray-500">
          Loading registered businesses…
        </div>
      )}

      {!isLoading && businesses.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {businesses.map((biz) => (
              <BusinessDirectoryCard key={biz.id} business={biz} />
            ))}
          </div>
          <p className="text-xs text-gray-400 text-center">
            Showing {businesses.length} discoverable registered business
            {businesses.length === 1 ? "" : "es"}
          </p>
        </>
      )}
    </div>
  );
}

function BusinessDirectoryCard({
  business,
}: {
  business: ActiveBusinessForArtist;
}) {
  const catLabel =
    BUSINESS_CATEGORY_LABELS[business.business_category] ??
    business.business_category;
  const locationParts = [
    business.public_locality,
    business.city,
    business.state,
  ]
    .filter(Boolean)
    .join(", ");
  const safeLogo = sanitizeHttpsUrl(business.logo_url);

  return (
    <Link
      href={`/opportunities/businesses/${business.slug}`}
      className="group flex flex-col justify-between bg-white rounded-2xl border border-gray-200 hover:border-purple-300 hover:shadow-md transition-all p-5 space-y-3"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-700 border border-purple-100 flex items-center justify-center font-extrabold text-base shrink-0 overflow-hidden">
              {safeLogo ? (
                <SafeOptimizedImage
                  src={safeLogo}
                  alt={business.business_name}
                  width={44}
                  height={44}
                  sizes="44px"
                  className="w-full h-full object-cover"
                />
              ) : (
                business.business_name.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-gray-900 truncate group-hover:text-purple-700 transition-colors">
                {business.business_name}
              </h3>
              <p className="text-xs text-gray-500 truncate">{catLabel}</p>
            </div>
          </div>

          <BusinessTrustBadges
            isVerified={business.is_verified}
            isPartner={business.is_partner}
            compact
            className="justify-end"
          />
        </div>

        <p className="text-xs text-gray-500 flex items-center gap-1.5">
          <span aria-hidden="true">📍</span>
          <span>{locationParts || "City not specified yet"}</span>
        </p>

        {business.description ? (
          <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
            {business.description}
          </p>
        ) : (
          <p className="text-xs text-gray-400 italic">
            Registered hospitality or event business on The Artist Network.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-gray-100">
        {business.open_gig_count > 0 ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            🎵 {business.open_gig_count} open gig
            {business.open_gig_count === 1 ? "" : "s"}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-50 text-gray-500 border border-gray-200">
            No open gigs yet
          </span>
        )}
        <span className="text-xs text-purple-600 font-bold group-hover:underline">
          View Details →
        </span>
      </div>
    </Link>
  );
}
