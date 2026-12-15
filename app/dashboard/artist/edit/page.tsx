import { Suspense } from "react";
import { connection } from "next/server";
import { requireArtist } from "@/lib/auth/artist";
import { getArtistProfile } from "@/app/actions/artist";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import EditProfileClient from "./EditProfileClient";

export const instant = false;

async function EditProfileLoader() {
  await connection();
  const [verifiedArtist, profileRes] = await Promise.all([
    requireArtist("/dashboard/artist/edit"),
    getArtistProfile(),
  ]);

  return (
    <EditProfileClient
      key={verifiedArtist.id}
      initialUserId={verifiedArtist.id}
      initialUserEmail={verifiedArtist.email || null}
      initialProfile={profileRes.success ? profileRes.profile || null : null}
      initialPortfolio={profileRes.success ? profileRes.portfolio || [] : []}
    />
  );
}

export default function ArtistProfileEditorPage() {
  return (
    <Suspense fallback={<DashboardPanelSkeleton />}>
      <EditProfileLoader />
    </Suspense>
  );
}
