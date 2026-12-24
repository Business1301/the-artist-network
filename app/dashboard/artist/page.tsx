import { Suspense } from "react";
import { connection } from "next/server";
import { requireArtist } from "@/lib/auth/artist";
import { getVerifiedArtistEligibility } from "@/lib/supabase/authCache";
import { getArtistProfile } from "@/app/actions/artist";
import { getArtistEnquiriesAction } from "@/app/actions/enquiries";
import { getArtistGigApplicationsAction } from "@/app/actions/businessGigs";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import ArtistDashboardClient from "./ArtistDashboardClient";

export const instant = false;

async function ArtistDashboardLoader() {
  await connection();
  const [verifiedArtist, eligibility, profileRes, enquiriesRes] = await Promise.all([
    requireArtist("/dashboard/artist"),
    getVerifiedArtistEligibility(),
    getArtistProfile(),
    getArtistEnquiriesAction({ status: "all", limit: 50 }),
  ]);

  const canAccessBusinessOpportunities =
    eligibility.canAccessBusinessOpportunities;

  // Strictly fetch Business Gig Applications ONLY when the Artist is admin-verified,
  // published, and active — unverified Artists never receive private Business info.
  const appsRes = canAccessBusinessOpportunities
    ? await getArtistGigApplicationsAction()
    : { success: true as const, data: [] };

  return (
    <ArtistDashboardClient
      key={verifiedArtist.id}
      initialUserId={verifiedArtist.id}
      initialUserEmail={verifiedArtist.email || null}
      initialProfile={profileRes.success ? profileRes.profile || null : null}
      initialPortfolio={profileRes.success ? profileRes.portfolio || [] : []}
      initialEnquiries={
        enquiriesRes.success && enquiriesRes.data ? enquiriesRes.data : []
      }
      initialGigApplications={
        appsRes.success && appsRes.data ? appsRes.data : []
      }
      canAccessBusinessOpportunities={canAccessBusinessOpportunities}
    />
  );
}

export default function ArtistDashboardPage() {
  return (
    <Suspense fallback={<DashboardPanelSkeleton />}>
      <ArtistDashboardLoader />
    </Suspense>
  );
}
