import { Suspense } from "react";
import { connection } from "next/server";
import { requireBusiness } from "@/lib/auth/business";
import { getBusinessEnquiriesAction } from "@/app/actions/enquiries";
import { getMyBusinessProfileAction } from "@/app/actions/businessDirectory";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import RestaurantDashboardClient from "./RestaurantDashboardClient";

export const instant = false;

async function RestaurantDashboardLoader() {
  await connection();
  const [verifiedBusiness, enquiriesRes, profileRes] = await Promise.all([
    requireBusiness("/dashboard/restaurant"),
    getBusinessEnquiriesAction({ status: "all", limit: 50 }),
    getMyBusinessProfileAction(),
  ]);

  return (
    <RestaurantDashboardClient
      key={verifiedBusiness.id}
      initialUserEmail={verifiedBusiness.email || null}
      initialEnquiries={
        enquiriesRes.success && enquiriesRes.data ? enquiriesRes.data : []
      }
      initialGigs={null}
      initialGigsError={null}
      initialProfile={profileRes.success ? profileRes.data ?? null : null}
      initialProfileError={
        !profileRes.success
          ? profileRes.error || "Unable to load your business profile."
          : null
      }
      initialVerificationApps={null}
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
