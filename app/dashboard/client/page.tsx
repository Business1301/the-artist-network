import { Suspense } from "react";
import { connection } from "next/server";
import { requireClient } from "@/lib/auth/client";
import { getClientEnquiriesAction } from "@/app/actions/enquiries";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import ClientDashboardClient from "./ClientDashboardClient";

export const instant = false;

async function ClientDashboardLoader() {
  await connection();
  const [verifiedClient, enquiriesRes] = await Promise.all([
    requireClient("/dashboard/client"),
    getClientEnquiriesAction({ status: "all", limit: 50 }),
  ]);

  return (
    <ClientDashboardClient
      key={verifiedClient.id}
      initialUserEmail={verifiedClient.email || null}
      initialUserName={verifiedClient.fullName || null}
      initialEnquiries={
        enquiriesRes.success && enquiriesRes.data ? enquiriesRes.data : []
      }
      initialError={
        enquiriesRes.success ? null : enquiriesRes.error || null
      }
    />
  );
}

export default function ClientDashboardPage() {
  return (
    <Suspense fallback={<DashboardPanelSkeleton />}>
      <ClientDashboardLoader />
    </Suspense>
  );
}
