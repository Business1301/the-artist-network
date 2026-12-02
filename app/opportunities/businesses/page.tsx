import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { AuthNavbar, AuthFooter } from "@/app/components/AuthShellWrappers";
import ArtistBusinessDirectoryBoard from "@/app/components/business/ArtistBusinessDirectoryBoard";
import { DirectoryCardsSkeleton } from "@/app/components/RouteSkeletons";
import { getVerifiedArtistEligibility } from "@/lib/supabase/authCache";
import { getArtistBusinessDirectoryAction } from "@/app/actions/businessDirectory";
import type {
  ActiveBusinessForArtist,
  ArtistEligibilityState,
} from "@/lib/gigs/types";

export const instant = false;

export const metadata: Metadata = {
  title: "Business Directory for Verified Artists | The Artist Network",
  description:
    "Verified Artist-only directory of registered restaurants, hospitality venues, and event businesses on The Artist Network.",
  robots: { index: false, follow: false },
};

async function BusinessesDirectoryLoader() {
  await connection();
  const authEligibility = await getVerifiedArtistEligibility();
  const viewerState = authEligibility.viewerState;

  let initialBusinesses: ActiveBusinessForArtist[] = [];
  let initialLoadError: string | null = null;
  const initialEligibility: ArtistEligibilityState | null =
    viewerState === "unverified_artist" || viewerState === "verified_artist"
      ? {
          canApply: authEligibility.canAccessBusinessOpportunities,
          canDiscoverBusinesses: authEligibility.canAccessBusinessOpportunities,
          isVerified: authEligibility.isVerified,
          profileStatus: authEligibility.profileStatus,
        }
      : null;

  // Enforce strict Verified Artist-only data fetch on server — zero directory data sent to unverified artists, non-artists, or guests
  if (viewerState === "verified_artist") {
    const res = await getArtistBusinessDirectoryAction({});
    if (res.success && res.data) {
      initialBusinesses = res.data;
    } else {
      initialLoadError = res.error ?? "Unable to load registered businesses.";
    }
  }

  return (
    <ArtistBusinessDirectoryBoard
      viewerState={viewerState}
      viewerRoleLabel={authEligibility.role ?? undefined}
      initialBusinesses={initialBusinesses}
      initialEligibility={initialEligibility}
      initialLoadError={initialLoadError}
      loginRedirectPath="/opportunities/businesses"
    />
  );
}

export default function ArtistBusinessesDirectoryPage() {
  return (
    <>
      <Suspense fallback={<Navbar initialUser={null} />}>
        <AuthNavbar />
      </Suspense>
      <main className="min-h-screen bg-gray-50 pt-24 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <Link
                href="/opportunities"
                className="text-xs font-semibold text-purple-600 hover:text-purple-800 inline-block mb-2"
              >
                ← Back to Opportunities
              </Link>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-gray-900">
                  Business Directory
                </h1>
                <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                  Verified Artists Only
                </span>
              </div>
              <p className="text-xs sm:text-sm text-gray-600 mt-1.5 max-w-2xl">
                Browse active, registered hospitality venues and event businesses across India — including businesses without active gig postings.
              </p>
            </div>
          </div>

          <Suspense fallback={<DirectoryCardsSkeleton />}>
            <BusinessesDirectoryLoader />
          </Suspense>
        </div>
      </main>
      <Suspense fallback={<Footer user={null} />}>
        <AuthFooter />
      </Suspense>
    </>
  );
}
