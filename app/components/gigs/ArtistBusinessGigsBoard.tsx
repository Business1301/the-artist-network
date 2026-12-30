"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  GIG_ARTIST_CATEGORIES,
  type ArtistEligibilityState,
  type ArtistOpportunityViewerState,
  type ArtistVisibleGig,
} from "@/lib/gigs/types";
import { getArtistBusinessGigsAction } from "@/app/actions/businessGigs";
import VerifiedArtistOpportunityGate from "@/app/components/artist/VerifiedArtistOpportunityGate";
import BusinessGigCard from "./BusinessGigCard";

const GigApplicationModal = dynamic(() => import("./GigApplicationModal"), {
  ssr: false,
});

interface ArtistBusinessGigsBoardProps {
  viewerState: ArtistOpportunityViewerState;
  viewerRoleLabel?: string;
  initialGigs?: ArtistVisibleGig[];
  initialEligibility?: ArtistEligibilityState | null;
  initialLoadError?: string | null;
  loginRedirectPath?: string;
  onGigApplicationCreated?: (gigId: string, applicationId: string) => void;
}

export default function ArtistBusinessGigsBoard({
  viewerState,
  viewerRoleLabel,
  initialGigs = [],
  initialEligibility = null,
  initialLoadError = null,
  loginRedirectPath = "/opportunities/business-gigs",
  onGigApplicationCreated,
}: ArtistBusinessGigsBoardProps) {
  const [gigs, setGigs] = useState<ArtistVisibleGig[]>(initialGigs);
  const [prevInitialGigs, setPrevInitialGigs] =
    useState<ArtistVisibleGig[]>(initialGigs);
  if (initialGigs !== prevInitialGigs) {
    setPrevInitialGigs(initialGigs);
    setGigs(initialGigs);
  }
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(initialLoadError);
  const [prevInitialLoadError, setPrevInitialLoadError] =
    useState<string | null>(initialLoadError);
  if (initialLoadError !== prevInitialLoadError) {
    setPrevInitialLoadError(initialLoadError);
    setLoadError(initialLoadError);
  }
  const [notice, setNotice] = useState<string | null>(null);
  const [applyingGig, setApplyingGig] = useState<ArtistVisibleGig | null>(null);

  // Filter controls
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minBudget, setMinBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState("");

  if (viewerState !== "verified_artist") {
    return (
      <VerifiedArtistOpportunityGate
        viewerState={viewerState}
        viewerRoleLabel={viewerRoleLabel}
        eligibility={initialEligibility}
        loginRedirectPath={loginRedirectPath}
        featureLabel="business gigs"
      />
    );
  }

  async function applyFilters(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setIsLoading(true);
    setLoadError(null);
    const res = await getArtistBusinessGigsAction({
      query: query.trim() || undefined,
      category: category || undefined,
      city: city.trim() || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      minBudget: minBudget.trim() ? Number(minBudget) : null,
      maxBudget: maxBudget.trim() ? Number(maxBudget) : null,
    });
    setIsLoading(false);
    if (res.success && res.data) {
      setGigs(res.data);
    } else {
      setLoadError(res.error || "Unable to fetch business gigs.");
    }
  }

  async function clearFilters() {
    setQuery("");
    setCategory("");
    setCity("");
    setDateFrom("");
    setDateTo("");
    setMinBudget("");
    setMaxBudget("");
    setIsLoading(true);
    setLoadError(null);
    const res = await getArtistBusinessGigsAction({});
    setIsLoading(false);
    if (res.success && res.data) {
      setGigs(res.data);
    } else {
      setLoadError(res.error || "Unable to refresh business gigs.");
    }
  }

  function handleApplicationCreated(
    gigId: string,
    applicationId: string,
    message: string
  ) {
    setApplyingGig(null);
    setNotice(message);
    setGigs((prev) =>
      prev.map((g) =>
        g.id === gigId
          ? {
            ...g,
            my_application_id: applicationId,
            my_application_status: "submitted",
          }
          : g
      )
    );
    onGigApplicationCreated?.(gigId, applicationId);
  }

  return (
    <div className="space-y-6">
      {/* Artist Eligibility Callout */}
      {initialEligibility && !initialEligibility.canApply && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-amber-900">
              Artist Verification Required
            </p>
            <p className="text-amber-800 mt-0.5">
              {initialEligibility.message ||
                "Only verified Artists can access Business opportunities and discover Businesses on The Artist Network."}
            </p>
          </div>
          {initialEligibility.profileStatus !== "suspended" && (
            <Link
              href="/dashboard/artist/edit"
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold whitespace-nowrap self-start sm:self-center"
            >
              Complete Artist Profile →
            </Link>
          )}
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-sm flex items-center justify-between gap-3">
          <span>✓ {notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-white/80 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Search & Filter Panel */}
      <form
        onSubmit={applyFilters}
        className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block font-semibold text-gray-600 mb-1">Search</label>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Title, venue, style..."
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-600 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900"
            >
              <option value="">All Categories</option>
              {GIG_ARTIST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-gray-600 mb-1">City</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Bengaluru, Mumbai"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-600 mb-1">Min Budget (₹)</label>
            <input
              type="number"
              min={0}
              value={minBudget}
              onChange={(e) => setMinBudget(e.target.value)}
              placeholder="e.g., 10000"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block font-semibold text-gray-600 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-600 mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-600 mb-1">Max Budget (₹)</label>
            <input
              type="number"
              min={0}
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
              placeholder="Optional upper bound"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isLoading}
              className="flex-1 py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold transition-colors cursor-pointer"
            >
              {isLoading ? "Searching…" : "Apply Filters"}
            </button>
            <button
              type="button"
              onClick={clearFilters}
              disabled={isLoading}
              className="py-2.5 px-3.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-600 font-semibold cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      </form>

      {/* Header count + Dashboard shortcut */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
        <span>
          Showing <strong className="text-gray-900">{gigs.length}</strong> live{" "}
          {gigs.length === 1 ? "gig" : "gigs"}
        </span>
        <Link
          href="/dashboard/artist"
          className="font-bold text-purple-600 hover:text-purple-800"
        >
          View My Applications in Artist Dashboard →
        </Link>
      </div>

      {/* Results */}
      {loadError ? (
        <div className="bg-white rounded-2xl border border-amber-200 p-6 text-xs text-amber-800 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => applyFilters()}
            className="px-4 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : gigs.length === 0 ? (
        <div className="bg-white rounded-3xl border border-gray-200 p-10 text-center space-y-2 shadow-xs">
          <div className="text-3xl mb-1">🎶</div>
          <h3 className="text-base font-bold text-gray-900">
            No live business gigs match your criteria right now
          </h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            Try broadening your city, date range, or category filters — or check back shortly as venues publish new slots directly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {gigs.map((gig) => (
            <BusinessGigCard
              key={gig.id}
              gig={gig}
              onApply={(selectedGig) => setApplyingGig(selectedGig)}
            />
          ))}
        </div>
      )}

      {applyingGig && (
        <GigApplicationModal
          key={applyingGig.id}
          gig={applyingGig}
          eligibility={initialEligibility}
          onClose={() => setApplyingGig(null)}
          onSuccess={handleApplicationCreated}
        />
      )}
    </div>
  );
}
