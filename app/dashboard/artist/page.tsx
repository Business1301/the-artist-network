import { Suspense } from "react";
import { connection } from "next/server";
import { requireArtist } from "@/lib/auth/artist";
import { getArtistProfile } from "@/app/actions/artist";
import { getArtistEnquiriesAction } from "@/app/actions/enquiries";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import ArtistDashboardClient from "./ArtistDashboardClient";

export const instant = false;

async function ArtistDashboardLoader() {
  await connection();
  const [verifiedArtist, profileRes, enquiriesRes] = await Promise.all([
    requireArtist("/dashboard/artist"),
    getArtistProfile(),
    getArtistEnquiriesAction({ status: "all", limit: 50 }),
  ]);

  const profile = profileRes.success ? profileRes.profile || null : null;
  const canAccessBusinessOpportunities = Boolean(
    profile &&
      profile.is_verified === true &&
      profile.profile_status === "published"
  );

  return (
    <ArtistDashboardClient
      key={verifiedArtist.id}
      initialUserId={verifiedArtist.id}
      initialUserEmail={verifiedArtist.email || null}
      initialProfile={profile}
      initialPortfolio={profileRes.success ? profileRes.portfolio || [] : []}
      initialEnquiries={
        enquiriesRes.success && enquiriesRes.data ? enquiriesRes.data : []
      }
      initialGigApplications={[]}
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
