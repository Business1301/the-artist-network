import { Suspense } from "react";
import { connection } from "next/server";
import { requireArtist } from "@/lib/auth/artist";
import { getArtistProfile } from "@/app/actions/artist";
import { getArtistEnquiriesAction } from "@/app/actions/enquiries";
import { getArtistGigApplicationsAction } from "@/app/actions/businessGigs";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import ArtistDashboardClient from "./ArtistDashboardClient";

export const instant = false;

async function ArtistDashboardLoader() {
  await connection();
  const [verifiedArtist, profileRes, enquiriesRes, appsRes] = await Promise.all([
    requireArtist("/dashboard/artist"),
    getArtistProfile(),
    getArtistEnquiriesAction({ status: "all", limit: 50 }),
    getArtistGigApplicationsAction(),
  ]);

  return (
    <ArtistDashboardClient
      initialUserEmail={verifiedArtist.email || null}
      initialProfile={profileRes.success ? profileRes.profile || null : null}
      initialPortfolio={profileRes.success ? profileRes.portfolio || [] : []}
      initialEnquiries={
        enquiriesRes.success && enquiriesRes.data ? enquiriesRes.data : []
      }
      initialGigApplications={
        appsRes.success && appsRes.data ? appsRes.data : []
      }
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
