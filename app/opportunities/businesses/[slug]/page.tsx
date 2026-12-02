import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { AuthNavbar, AuthFooter } from "@/app/components/AuthShellWrappers";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import { getVerifiedArtistEligibility } from "@/lib/supabase/authCache";
import {
  getArtistBusinessDirectoryGigsAction,
  getArtistBusinessProfileAction,
} from "@/app/actions/businessDirectory";
import { getArtistEligibilityAction } from "@/app/actions/businessGigs";
import ArtistVerificationRequiredCard from "@/app/components/artist/ArtistVerificationRequiredCard";
import {
  BUSINESS_CATEGORY_LABELS,
  type ArtistEligibilityState,
  type ArtistVisibleGig,
  sanitizeHttpsUrl,
} from "@/lib/gigs/types";
import ArtistBusinessGigsBoard from "@/app/components/gigs/ArtistBusinessGigsBoard";
import BusinessTrustBadges from "@/app/components/business/BusinessTrustBadges";

export const instant = false;

export const metadata: Metadata = {
  title: "Business Profile | The Artist Network",
  description: "Artist-only Business Profile details and open gig postings.",
  robots: { index: false, follow: false },
};

async function BusinessPublicProfileContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const [{ slug }, authEligibility] = await Promise.all([
    params,
    getVerifiedArtistEligibility(),
  ]);

  const viewerState = authEligibility.viewerState;

  if (viewerState === "unauthenticated" || viewerState === "non_artist") {
    return (
      <main className="min-h-screen bg-gray-50 pt-24 pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <section className="max-w-2xl mx-auto bg-white rounded-3xl border border-gray-200 p-8 sm:p-10 text-center shadow-sm space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto text-2xl">
              {viewerState === "unauthenticated" ? "🔒" : "🛡️"}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
              {viewerState === "unauthenticated"
                ? "Please log in as a Verified Artist to view Business profiles."
                : "Verified Artist-Only Business Profile"}
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto leading-relaxed">
              Business profile details and open gigs are accessible exclusively to admin-verified, published Artist accounts.
            </p>
            {viewerState === "unauthenticated" && (
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Link
                  href={`/login?redirectTo=${encodeURIComponent(
                    `/opportunities/businesses/${slug}`
                  )}`}
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
                >
                  Log in as Artist
                </Link>
                <Link
                  href="/signup?role=artist"
                  className="w-full sm:w-auto px-6 py-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs sm:text-sm font-semibold transition-colors"
                >
                  Sign up as an Artist
                </Link>
              </div>
            )}
          </section>
        </div>
      </main>
    );
  }

  if (viewerState === "unverified_artist") {
    return (
      <main className="min-h-screen bg-gray-50 pt-24 pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-6">
            <Link
              href="/opportunities"
              className="text-xs font-semibold text-purple-600 hover:text-purple-800"
            >
              ← Back to Opportunities
            </Link>
          </div>
          <ArtistVerificationRequiredCard
            profileStatus={authEligibility.profileStatus}
            isVerified={authEligibility.isVerified}
          />
        </div>
      </main>
    );
  }

  const profileRes = await getArtistBusinessProfileAction(slug);
  if (!profileRes.success || !profileRes.data) {
    notFound();
  }

  const biz = profileRes.data;
  const catLabel =
    BUSINESS_CATEGORY_LABELS[biz.business_category] ?? biz.business_category;
  const locationParts = [biz.public_locality, biz.city, biz.state]
    .filter(Boolean)
    .join(", ");

  const safeCover = sanitizeHttpsUrl(biz.cover_image_url);
  const safeLogo = sanitizeHttpsUrl(biz.logo_url);
  const safeWebsite = sanitizeHttpsUrl(biz.website_url);
  const safeInstagram = sanitizeHttpsUrl(biz.instagram_url);

  let openGigs: ArtistVisibleGig[] = [];
  let gigsError: string | null = null;
  let eligibility: ArtistEligibilityState | null = null;

  const [gigsRes, eligRes] = await Promise.all([
    getArtistBusinessDirectoryGigsAction(biz.id),
    getArtistEligibilityAction(),
  ]);

  if (gigsRes.success && gigsRes.data) {
    openGigs = gigsRes.data;
  } else {
    gigsError = gigsRes.error ?? null;
  }
  if (eligRes.success && eligRes.data) {
    eligibility = eligRes.data;
  }

  return (
    <main className="min-h-screen bg-gray-50 pt-24 pb-20">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/opportunities/businesses"
            className="text-xs text-purple-600 hover:text-purple-800 font-semibold transition-colors"
          >
            ← Back to Business Directory
          </Link>
          <Link
            href="/opportunities/business-gigs"
            className="text-xs text-gray-500 hover:text-purple-700 font-semibold transition-colors"
          >
            All Business Gigs →
          </Link>
        </div>

        <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden mb-8">
          {safeCover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={safeCover}
              alt={`${biz.business_name} cover`}
              className="w-full h-44 object-cover"
            />
          )}
          <div className="p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-2xl bg-purple-50 text-purple-700 flex items-center justify-center font-extrabold text-xl shrink-0 overflow-hidden border border-purple-100">
                {safeLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={safeLogo}
                    alt={biz.business_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  biz.business_name.charAt(0).toUpperCase()
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
                    {biz.business_name}
                  </h1>
                  <BusinessTrustBadges
                    isVerified={biz.is_verified}
                    isPartner={biz.is_partner}
                    showDisclaimer
                  />
                </div>
                <p className="text-xs sm:text-sm text-gray-600 font-medium">
                  {catLabel}
                  {locationParts ? ` · 📍 ${locationParts}` : ""}
                </p>

                {(safeWebsite || safeInstagram) && (
                  <div className="flex flex-wrap gap-3 mt-3">
                    {safeWebsite && (
                      <a
                        href={safeWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gray-50 border border-gray-200 text-xs text-purple-700 hover:bg-purple-50 font-semibold transition-colors"
                      >
                        🌐 Website ↗
                      </a>
                    )}
                    {safeInstagram && (
                      <a
                        href={safeInstagram}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gray-50 border border-gray-200 text-xs text-purple-700 hover:bg-purple-50 font-semibold transition-colors"
                      >
                        📸 Instagram ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            {biz.description && (
              <div className="mt-5 pt-5 border-t border-gray-100">
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                  About the Business
                </h2>
                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                  {biz.description}
                </p>
              </div>
            )}

            <p className="mt-5 text-[11px] text-gray-400 bg-gray-50 border border-gray-100 rounded-xl px-3.5 py-2.5">
              🔒 <strong>Privacy Protected:</strong> Personal contact details, phone numbers, email addresses, verification documents, and moderation records are never shared in the Business Directory. Apply to an open gig below if published.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-lg font-extrabold text-gray-900 mb-4">
            Open Gigs from {biz.business_name} ({openGigs.length})
          </h2>

          {gigsError && (
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 mb-4">
              {gigsError}
            </p>
          )}

          {openGigs.length === 0 && !gigsError ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-gray-700">
                {biz.business_name} has not posted any open gigs right now.
              </p>
              <p className="text-xs text-gray-400">
                Registered businesses without current openings still appear in the Artist Business Directory so you can explore potential venues and check back for upcoming gigs.
              </p>
            </div>
          ) : (
            <ArtistBusinessGigsBoard
              viewerState="verified_artist"
              initialGigs={openGigs}
              initialEligibility={eligibility}
              loginRedirectPath={`/opportunities/businesses/${slug}`}
            />
          )}
        </div>
      </div>
    </main>
  );
}

export default function BusinessPublicProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <>
      <Suspense fallback={<Navbar initialUser={null} />}>
        <AuthNavbar />
      </Suspense>
      <Suspense fallback={<DashboardPanelSkeleton />}>
        <BusinessPublicProfileContent params={params} />
      </Suspense>
      <Suspense fallback={<Footer user={null} />}>
        <AuthFooter />
      </Suspense>
    </>
  );
}
