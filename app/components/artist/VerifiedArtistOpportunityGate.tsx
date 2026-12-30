"use client";

import Link from "next/link";
import type {
  ArtistEligibilityState,
  ArtistOpportunityViewerState,
} from "@/lib/gigs/types";
import ArtistVerificationRequiredCard from "@/app/components/artist/ArtistVerificationRequiredCard";

interface VerifiedArtistOpportunityGateProps {
  viewerState: ArtistOpportunityViewerState;
  viewerRoleLabel?: string;
  eligibility?: ArtistEligibilityState | null;
  loginRedirectPath: string;
  featureLabel?: string;
  compact?: boolean;
}

/**
 * Shared inline fail-closed requirement card for private Business Gigs views
 * when an unauthorized visitor (guest, non-artist, or unverified artist) accesses them.
 */
export default function VerifiedArtistOpportunityGate({
  viewerState,
  viewerRoleLabel,
  eligibility = null,
  loginRedirectPath,
  featureLabel = "business gigs",
  compact = false,
}: VerifiedArtistOpportunityGateProps) {
  if (viewerState === "unauthenticated") {
    return (
      <section
        className={`${
          compact ? "rounded-2xl p-6 sm:p-7" : "max-w-2xl mx-auto rounded-3xl p-8 sm:p-10"
        } bg-white border border-gray-200 text-center shadow-sm space-y-4`}
      >
        <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto text-xl">
          🔒
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-gray-900">
            Please log in as an Artist to see {featureLabel}.
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 max-w-lg mx-auto leading-relaxed">
            Private hospitality and venue performance opportunities posted by businesses are exclusively accessible to verified Artist accounts.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <Link
            href={`/login?redirectTo=${encodeURIComponent(loginRedirectPath)}`}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
          >
            Log in as Artist
          </Link>
          <Link
            href="/signup?role=artist"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs sm:text-sm font-semibold transition-colors"
          >
            Sign up as an Artist
          </Link>
        </div>
      </section>
    );
  }

  if (viewerState === "non_artist") {
    return (
      <section
        className={`${
          compact ? "rounded-2xl p-6 sm:p-7" : "max-w-2xl mx-auto rounded-3xl p-8 sm:p-10"
        } bg-white border border-gray-200 text-center shadow-sm space-y-4`}
      >
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto text-xl">
          🛡️
        </div>
        <h2 className="text-lg sm:text-xl font-extrabold text-gray-900">
          Verified Artist Access Only
        </h2>
        <p className="text-xs sm:text-sm text-gray-600 max-w-lg mx-auto leading-relaxed">
          Business Gigs are private to verified Artist accounts. You are currently logged in with{" "}
          <strong>
            {viewerRoleLabel === "business"
              ? "a Business account"
              : viewerRoleLabel === "admin"
                ? "an Admin account"
                : "a non-Artist account"}
          </strong>
          .
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {viewerRoleLabel === "business" ? (
            <Link
              href="/dashboard/restaurant"
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm"
            >
              Manage Your Venue Gigs →
            </Link>
          ) : (
            <Link
              href="/artists"
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm"
            >
              Browse Public Artists
            </Link>
          )}
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold"
          >
            Return Home
          </Link>
        </div>
      </section>
    );
  }

  if (viewerState === "unverified_artist") {
    return (
      <ArtistVerificationRequiredCard
        profileStatus={eligibility?.profileStatus}
        isVerified={eligibility?.isVerified}
        compact={compact}
      />
    );
  }

  return null;
}
