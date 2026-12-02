import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { AuthNavbar, AuthFooter } from "../components/AuthShellWrappers";
import OpportunitiesClient from "../components/OpportunitiesClient";
import { DashboardPanelSkeleton } from "../components/RouteSkeletons";
import { getVerifiedArtistEligibility } from "@/lib/supabase/authCache";
import {
  getArtistBusinessGigsAction,
  getArtistEligibilityAction,
} from "@/app/actions/businessGigs";
import { getArtistBusinessDirectoryAction } from "@/app/actions/businessDirectory";
import type {
  ActiveBusinessForArtist,
  ArtistEligibilityState,
  ArtistOpportunityViewerState,
  ArtistVisibleGig,
} from "@/lib/gigs/types";

export const instant = false;

export const metadata: Metadata = {
  title: "Opportunities & Business Gigs | The Artist Network",
  description: "Explore creative opportunities and private Artist gig listings across India.",
  robots: { index: false, follow: false },
};

async function OpportunitiesContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const [authEligibility, sp] = await Promise.all([
    getVerifiedArtistEligibility(),
    searchParams,
  ]);

  const initialTab: "curated" | "business-gigs" | "businesses" =
    sp?.tab === "business-gigs"
      ? "business-gigs"
      : sp?.tab === "businesses"
      ? "businesses"
      : "curated";

  const viewerState: ArtistOpportunityViewerState = authEligibility.viewerState;

  let initialBusinessGigs: ArtistVisibleGig[] = [];
  let initialEligibility: ArtistEligibilityState | null =
    viewerState === "unverified_artist" || viewerState === "verified_artist"
      ? {
          canApply: authEligibility.canAccessBusinessOpportunities,
          canDiscoverBusinesses: authEligibility.canAccessBusinessOpportunities,
          isVerified: authEligibility.isVerified,
          profileStatus: authEligibility.profileStatus,
        }
      : null;
  let initialGigsError: string | null = null;
  let initialBusinesses: ActiveBusinessForArtist[] = [];
  let initialBusinessesError: string | null = null;

  // Strictly fetch private Business Gigs & Business Directory ONLY when DB-verified Artist eligibility passes
  if (viewerState === "verified_artist") {
    const [gigsRes, eligRes, dirRes] = await Promise.all([
      getArtistBusinessGigsAction({}),
      getArtistEligibilityAction(),
      getArtistBusinessDirectoryAction({}),
    ]);
    if (gigsRes.success && gigsRes.data) {
      initialBusinessGigs = gigsRes.data;
    } else {
      initialGigsError = gigsRes.error || "Unable to fetch business gigs.";
    }
    if (eligRes.success && eligRes.data) {
      initialEligibility = eligRes.data;
    }
    if (dirRes.success && dirRes.data) {
      initialBusinesses = dirRes.data;
    } else {
      initialBusinessesError =
        dirRes.error || "Unable to load registered businesses.";
    }
  }

  return (
    <OpportunitiesClient
      initialTab={initialTab}
      viewerState={viewerState}
      viewerRoleLabel={authEligibility.role ?? undefined}
      initialBusinessGigs={initialBusinessGigs}
      initialEligibility={initialEligibility}
      initialGigsError={initialGigsError}
      initialBusinesses={initialBusinesses}
      initialBusinessesError={initialBusinessesError}
    />
  );
}

export default function OpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <>
      <Suspense fallback={<Navbar initialUser={null} />}>
        <AuthNavbar />
      </Suspense>
      <Suspense fallback={<DashboardPanelSkeleton />}>
        <OpportunitiesContent searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Footer user={null} />}>
        <AuthFooter />
      </Suspense>
    </>
  );
}
