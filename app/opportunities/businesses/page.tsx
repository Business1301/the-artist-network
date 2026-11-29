import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { AuthNavbar, AuthFooter } from "@/app/components/AuthShellWrappers";
import ArtistBusinessDirectoryBoard from "@/app/components/business/ArtistBusinessDirectoryBoard";
import { DirectoryCardsSkeleton } from "@/app/components/RouteSkeletons";
import { getCurrentUser } from "@/app/auth/actions";
import { getArtistBusinessDirectoryAction } from "@/app/actions/businessDirectory";
import type { ActiveBusinessForArtist } from "@/lib/gigs/types";

export const instant = false;

export const metadata: Metadata = {
  title: "Business Directory for Artists | The Artist Network",
  description:
    "Artist-only directory of registered restaurants, hospitality venues, and event businesses on The Artist Network.",
  robots: { index: false, follow: false },
};

async function BusinessesDirectoryLoader() {
  await connection();
  const currentUser = await getCurrentUser();

  const viewerState: "unauthenticated" | "non_artist" | "artist" = !currentUser
    ? "unauthenticated"
    : currentUser.role === "artist"
    ? "artist"
    : "non_artist";

  let initialBusinesses: ActiveBusinessForArtist[] = [];
  let initialLoadError: string | null = null;

  // Enforce strict Artist-only data fetch on server — zero directory data sent to non-artists or guests
  if (viewerState === "artist") {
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
      viewerRoleLabel={currentUser?.role}
      initialBusinesses={initialBusinesses}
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
                  Artist Only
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
