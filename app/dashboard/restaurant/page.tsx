import { Suspense } from "react";
import { connection } from "next/server";
import { requireBusiness } from "@/lib/auth/business";
import { getBusinessEnquiriesAction } from "@/app/actions/enquiries";
import { getBusinessPostedGigsAction } from "@/app/actions/businessGigs";
import { getMyBusinessProfileAction } from "@/app/actions/businessDirectory";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import RestaurantDashboardClient from "./RestaurantDashboardClient";

export const instant = false;

async function RestaurantDashboardLoader() {
  await connection();
  const [verifiedBusiness, enquiriesRes, gigsRes, profileRes] =
    await Promise.all([
      requireBusiness("/dashboard/restaurant"),
      getBusinessEnquiriesAction({ status: "all", limit: 50 }),
      getBusinessPostedGigsAction(),
      getMyBusinessProfileAction(),
    ]);

  return (
    <RestaurantDashboardClient
      initialUserEmail={verifiedBusiness.email || null}
      initialEnquiries={
        enquiriesRes.success && enquiriesRes.data ? enquiriesRes.data : []
      }
      initialGigs={gigsRes.success && gigsRes.data ? gigsRes.data : []}
      initialGigsError={
        gigsRes.success ? null : gigsRes.error || "Unable to load posted gigs."
      }
      initialProfile={profileRes.success ? profileRes.data ?? null : null}
    />
  );
}

export default function RestaurantDashboardPage() {
  return (
    <Suspense fallback={<DashboardPanelSkeleton />}>
      <RestaurantDashboardLoader />
    </Suspense>
  );
}
