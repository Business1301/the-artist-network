"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";

import { ArtistProfileData, PortfolioItemData } from "@/app/actions/artist";
import { getArtistGigApplicationsAction } from "@/app/actions/businessGigs";
import { BookingEnquiryWithDetails } from "@/lib/enquiries/types";
import type { ArtistGigApplicationItem } from "@/lib/gigs/types";
import { withPromiseTimeout } from "@/lib/supabase/authError";
import ArtistVerificationRequiredCard from "@/app/components/artist/ArtistVerificationRequiredCard";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import { getSafeGoogleDriveUrls, getSafeYouTubeEmbedSrc } from "@/lib/utils/mediaUrls";

const ArtistEnquiriesInbox = dynamic(
  () => import("@/app/components/ArtistEnquiriesInbox"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm">
        <p className="text-xs font-medium text-gray-500">Loading booking enquiries…</p>
      </div>
    ),
  }
);
const ArtistGigApplicationsPanel = dynamic(
  () => import("@/app/components/artist/ArtistGigApplicationsPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm">
        <p className="text-xs font-medium text-gray-500">Loading gig applications…</p>
      </div>
    ),
  }
);
const ArtistLiveEventsPanel = dynamic(
  () => import("@/app/components/artist/ArtistLiveEventsPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm">
        <p className="text-xs font-medium text-gray-500">Loading live events…</p>
      </div>
    ),
  }
);
const GoogleDriveVideoEmbed = dynamic(
  () => import("@/app/components/GoogleDriveVideoEmbed"),
  { ssr: false }
);

const GIG_APPS_TIMEOUT_MS = 10_000;

interface ArtistDashboardClientProps {
  initialUserId?: string;
  initialUserEmail: string | null;
  initialProfile: ArtistProfileData | null;
  initialPortfolio: PortfolioItemData[];
  initialEnquiries: BookingEnquiryWithDetails[];
  initialGigApplications: ArtistGigApplicationItem[];
  canAccessBusinessOpportunities?: boolean;
}

// Completeness field definitions — each has a key, label, weight, and check function
interface CompletenessField {
  key: string;
  label: string;
  weight: number;
  check: (profile: ArtistProfileData, portfolio: PortfolioItemData[]) => boolean;
}

const COMPLETENESS_FIELDS: CompletenessField[] = [
  { key: "stage_name", label: "Stage name", weight: 15, check: (p) => !!p.stage_name?.trim() },
  { key: "category", label: "Category", weight: 10, check: (p) => !!p.category?.trim() },
  { key: "city", label: "City / location", weight: 10, check: (p) => !!p.city?.trim() },
  { key: "bio", label: "Bio (30+ characters)", weight: 20, check: (p) => !!(p.bio && p.bio.trim().length >= 30) },
  { key: "starting_price", label: "Starting price", weight: 15, check: (p) => !!(p.starting_price && Number(p.starting_price) > 0) },
  { key: "genres", label: "Genres", weight: 10, check: (p) => !!(p.genres && p.genres.length > 0) },
  { key: "profile_image", label: "Profile photo", weight: 10, check: (p) => !!p.profile_image_url?.trim() },
  { key: "portfolio", label: "Portfolio item(s)", weight: 10, check: (_p, port) => port.length > 0 },
];

export default function ArtistDashboardClient({
  initialUserId,
  initialUserEmail,
  initialProfile,
  initialPortfolio,
  initialEnquiries,
  initialGigApplications,
  canAccessBusinessOpportunities,
}: ArtistDashboardClientProps) {
  const [activeTab, setActiveTab] = useState<
    "overview" | "portfolio" | "enquiries" | "applications" | "events"
  >("overview");

  // Preloaded Database State — keep read-only sections synchronized cleanly with SSR updates
  const isLoading = false;
  const userEmail = initialUserEmail;
  const profile = initialProfile;
  const portfolio = initialPortfolio;
  const enquiries = initialEnquiries;
  const [gigApplications, setGigApplications] = useState<ArtistGigApplicationItem[]>(
    initialGigApplications
  );
  const [hasLoadedGigApps, setHasLoadedGigApps] = useState(
    initialGigApplications.length > 0
  );
  const [isLoadingGigApps, setIsLoadingGigApps] = useState(false);
  const [gigAppsError, setGigAppsError] = useState<string | null>(null);
  const [gigAppsFetchEpoch, setGigAppsFetchEpoch] = useState(0);
  const gigAppsLoadedRef = useRef(initialGigApplications.length > 0);
  const gigAppsInFlightRef = useRef<Promise<void> | null>(null);
  const gigAppsReqIdRef = useRef(0);
  const [prevInitialGigApps, setPrevInitialGigApps] =
    useState<ArtistGigApplicationItem[]>(initialGigApplications);
  if (initialGigApplications !== prevInitialGigApps) {
    setPrevInitialGigApps(initialGigApplications);
    if (initialGigApplications.length > 0) {
      setGigApplications(initialGigApplications);
      setHasLoadedGigApps(true);
    }
  }

  useEffect(() => {
    if (hasLoadedGigApps) {
      gigAppsLoadedRef.current = true;
    }
  }, [hasLoadedGigApps]);

  const isVerifiedArtistEligible =
    canAccessBusinessOpportunities ??
    Boolean(
      profile &&
        profile.is_verified === true &&
        profile.profile_status === "published"
    );

  const fetchGigApplications = useCallback(
    async (forceRefresh: boolean) => {
      if (!isVerifiedArtistEligible) {
        return;
      }
      if (!forceRefresh && gigAppsLoadedRef.current) {
        return;
      }
      if (gigAppsInFlightRef.current && !forceRefresh) {
        return gigAppsInFlightRef.current;
      }

      const reqId = ++gigAppsReqIdRef.current;
      setIsLoadingGigApps(true);
      setGigAppsError(null);
      const work = (async () => {
        try {
          const outcome = await withPromiseTimeout(
            getArtistGigApplicationsAction(),
            GIG_APPS_TIMEOUT_MS
          );
          if (gigAppsReqIdRef.current !== reqId) {
            return;
          }
          if (outcome.status === "timeout") {
            setGigAppsError(
              "Gig applications took too long to load. Please retry."
            );
            return;
          }
          if (outcome.status === "rejected") {
            setGigAppsError(
              "Unable to load gig applications due to a network error."
            );
            return;
          }
          if (outcome.value.success && outcome.value.data) {
            setGigApplications(outcome.value.data);
            setGigAppsError(null);
            gigAppsLoadedRef.current = true;
            setHasLoadedGigApps(true);
            setGigAppsFetchEpoch((epoch) => epoch + 1);
          } else {
            setGigAppsError(
              outcome.value.error || "Unable to load gig applications."
            );
          }
        } finally {
          if (gigAppsReqIdRef.current === reqId) {
            gigAppsInFlightRef.current = null;
            setIsLoadingGigApps(false);
          }
        }
      })();

      gigAppsInFlightRef.current = work;
      return work;
    },
    [isVerifiedArtistEligible]
  );

  const preloadTabChunk = useCallback(
    (tab: "overview" | "portfolio" | "enquiries" | "applications" | "events") => {
      if (tab === "enquiries") {
        void import("@/app/components/ArtistEnquiriesInbox");
      } else if (tab === "applications") {
        void import("@/app/components/artist/ArtistGigApplicationsPanel");
      } else if (tab === "events") {
        void import("@/app/components/artist/ArtistLiveEventsPanel");
      } else if (tab === "portfolio") {
        void import("@/app/components/GoogleDriveVideoEmbed");
      }
    },
    []
  );

  const handleSelectTab = useCallback(
    (tab: "overview" | "portfolio" | "enquiries" | "applications" | "events") => {
      preloadTabChunk(tab);
      setActiveTab(tab);
      if (tab === "applications" && isVerifiedArtistEligible) {
        void fetchGigApplications(false);
      }
    },
    [preloadTabChunk, isVerifiedArtistEligible, fetchGigApplications]
  );

  // Calculate real completion score (0 to 100%) based strictly on completed fields
  const getCompleteness = () => {
    if (!profile) return { score: 0, completed: [] as string[], missing: COMPLETENESS_FIELDS.map((f) => f.label) };
    let score = 0;
    const completed: string[] = [];
    const missing: string[] = [];
    for (const field of COMPLETENESS_FIELDS) {
      if (field.check(profile, portfolio)) {
        score += field.weight;
        completed.push(field.label);
      } else {
        missing.push(field.label);
      }
    }
    return { score: Math.min(score, 100), completed, missing };
  };

  const { score: completeness, missing: missingFields } = getCompleteness();

  // Derived enquiry counts from real database records
  const unseenCount = enquiries.filter((e) => e.status === "submitted").length;
  const openEnquiriesCount = enquiries.filter((e) =>
    ["submitted", "seen", "info_requested", "clarified"].includes(e.status)
  ).length;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-gray-500 font-semibold">Loading artist workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pt-20 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* User Status / Account Bar */}
        <div className="mb-6 mt-4 p-4 rounded-2xl bg-white border border-gray-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-gray-700">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              Authenticated as <strong className="text-gray-900">{userEmail}</strong> (Artist Account)
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard/artist/edit"
              prefetch={false}
              className="text-blue-600 hover:text-blue-800 font-bold transition-colors"
            >
              Edit Profile &amp; Portfolio →
            </Link>
          </div>
        </div>

        {/* FIRST TIME ONBOARDING CALLOUT (if profile not yet created) */}
        {!profile ? (
          <div
            id="verification-status"
            className="mb-8 p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-purple-900 via-indigo-900 to-purple-950 text-white shadow-xl"
          >
            <div className="max-w-2xl">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-purple-200 uppercase tracking-wider inline-block mb-3">
                🎨 Onboarding Step 1 of 2
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold mb-2">
                Welcome to The Artist Network!
              </h2>
              <p className="text-purple-200 text-xs sm:text-sm mb-6 leading-relaxed">
                Your artist account is active. Complete your stage profile, upload your portfolio, and set your starting fees to get discovered and hired by top event planners and venues.
              </p>
              <Link
                href="/dashboard/artist/edit"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-400 hover:to-pink-400 text-white text-xs sm:text-sm font-bold shadow-lg transition-transform hover:scale-105"
              >
                <span>Complete Artist Profile Now</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Suspended Alert Banner */}
            {profile.profile_status === "suspended" && (
              <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 shadow-sm flex items-start gap-3">
                <span className="text-xl">🚫</span>
                <div>
                  <h3 className="text-sm font-bold text-rose-900">Your artist profile has been suspended</h3>
                  <p className="text-xs text-rose-700 mt-0.5">
                    {profile.rejection_reason
                      ? `Administrative reason: "${profile.rejection_reason}"`
                      : "Your profile has been suspended due to a moderation review. Your public profile and portfolio edits are currently frozen."}
                  </p>
                  <p className="text-xs text-rose-600 mt-2 font-semibold">
                    Please contact platform administration if you believe this was in error.
                  </p>
                </div>
              </div>
            )}

            {/* Legacy Pending Review Banner */}
            {profile.profile_status === "pending_review" && (
              <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 shadow-sm flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="text-xl">⏳</span>
                  <div>
                    <h3 className="text-sm font-bold text-amber-900">Platform Update: Admin Approval No Longer Required!</h3>
                    <p className="text-xs text-amber-700 mt-0.5">
                      The Artist Network is now an open marketplace. You can publish your profile immediately to go live.
                    </p>
                  </div>
                </div>
                <Link
                  href="/dashboard/artist/edit"
                  className="shrink-0 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm transition-colors"
                >
                  Publish Now &rarr;
                </Link>
              </div>
            )}

            {/* REAL ARTIST PROFILE HEADER CARD */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm mb-8">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center text-white font-extrabold text-2xl shadow-md flex-shrink-0">
                    {profile.profile_image_url ? (
                      <SafeOptimizedImage
                        src={profile.profile_image_url}
                        alt={profile.stage_name}
                        width={80}
                        height={80}
                        sizes="80px"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{profile.stage_name.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
                        {profile.stage_name}
                      </h1>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                          profile.profile_status === "published"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : profile.profile_status === "suspended"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : profile.profile_status === "pending_review"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : profile.profile_status === "rejected"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : "bg-gray-100 text-gray-700 border border-gray-200"
                        }`}
                      >
                        {profile.profile_status === "published"
                          ? "● Live on Marketplace"
                          : profile.profile_status === "suspended"
                          ? "🚫 Suspended by Admin"
                          : profile.profile_status === "pending_review"
                          ? "⏳ In Review"
                          : profile.profile_status === "rejected"
                          ? "⚠️ Changes Needed"
                          : "📝 Draft in Progress"}
                      </span>
                    {profile.is_verified ? (
                      <span
                        id="verification-status"
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300"
                        title="Your profile is officially verified by platform administration."
                      >
                        <svg className="w-3 h-3 text-emerald-600" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                        Verified Artist
                      </span>
                    ) : (
                      <span
                        id="verification-status"
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 text-zinc-700 border border-zinc-200"
                        title="Your profile is published as a community artist. Administrative verification is granted by the platform team."
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" aria-hidden="true" />
                        Not Verified
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-gray-500">
                    {profile.category} • {profile.city}
                    {profile.state ? `, ${profile.state}` : ""}
                  </p>
                  <p className="text-xs text-purple-600 font-medium mt-1">
                    Public Slug: <code className="bg-purple-50 px-2 py-0.5 rounded">/artists/{profile.slug}</code>
                  </p>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                {profile.profile_status === "published" && (
                  <Link
                    href={`/artists/${profile.slug}`}
                    prefetch={false}
                    target="_blank"
                    className="flex-1 md:flex-none text-center px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors"
                  >
                    View Public Profile ↗
                  </Link>
                )}
                <Link
                  href="/dashboard/artist/edit"
                  prefetch={false}
                  className="flex-1 md:flex-none text-center px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  Edit Profile &amp; Rates
                </Link>
              </div>
            </div>

              {/* Profile Completeness Bar */}
              <div className="mt-6 pt-6 border-t border-gray-100">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-gray-700">Profile Completeness</span>
                  <span className="font-bold text-purple-600">{completeness}% Complete</span>
                </div>
                <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
                    style={{ width: `${completeness}%` }}
                  />
                </div>
                {completeness < 100 && missingFields.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="text-[11px] text-gray-500 mr-1">Missing:</span>
                    {missingFields.map((field) => (
                      <span
                        key={field}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200"
                      >
                        ○ {field}
                      </span>
                    ))}
                    <Link
                      href="/dashboard/artist/edit"
                      prefetch={false}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition-colors"
                    >
                      Complete now →
                    </Link>
                  </div>
                ) : completeness >= 100 ? (
                  <p className="text-[11px] text-emerald-600 mt-2 font-semibold">
                    ✓ Excellent! Your profile is 100% complete.
                  </p>
                ) : null}
              </div>
            </div>
            </>
          )}

        {/* KPI Cards — Only real database data */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4 mb-8">
          {/* 1. Enquiries Card */}
          <div
            onClick={() => setActiveTab("enquiries")}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm hover:border-purple-300 hover:shadow-md transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-gray-500">Booking Enquiries</span>
              {unseenCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse">
                  {unseenCount} new
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold text-gray-900 group-hover:text-purple-600 transition-colors">
                {openEnquiriesCount}
              </span>
              <span className="text-[11px] font-semibold text-purple-600">active open</span>
            </div>
          </div>

          {/* 2. Gig Applications Card */}
          <div
            onClick={() => handleSelectTab("applications")}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm hover:border-purple-300 hover:shadow-md transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-gray-500">Gig Applications</span>
              {isVerifiedArtistEligible &&
                hasLoadedGigApps &&
                gigApplications.some((a) => a.application_status === "shortlisted") && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-emerald-600 text-white">
                    Shortlisted
                  </span>
                )}
            </div>
            {isVerifiedArtistEligible ? (
              hasLoadedGigApps ? (
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-extrabold text-gray-900 group-hover:text-purple-600 transition-colors">
                    {
                      gigApplications.filter(
                        (a) =>
                          a.application_status === "submitted" ||
                          a.application_status === "shortlisted"
                      ).length
                    }
                  </span>
                  <span className="text-[11px] font-semibold text-purple-600">
                    of {gigApplications.length} applied
                  </span>
                </div>
              ) : (
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-extrabold text-purple-700 group-hover:text-purple-800 transition-colors">
                    View Applications →
                  </span>
                </div>
              )
            ) : (
              <div className="flex items-baseline gap-2">
                <span className="text-xs sm:text-sm font-extrabold text-amber-700">
                  Verification Required
                </span>
              </div>
            )}
          </div>

          {/* 3. Portfolio Items */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
            <span className="text-xs font-medium text-gray-500 block mb-1">Portfolio Items</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold text-gray-900">
                {portfolio.length}
              </span>
              <span className="text-[11px] font-semibold text-purple-600">media assets</span>
            </div>
          </div>

          {/* 4. Indicative Fee */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
            <span className="text-xs font-medium text-gray-500 block mb-1">Starting Rate</span>
            <div className="flex items-baseline gap-2">
              <span className="text-xl sm:text-2xl font-extrabold text-gray-900">
                {profile?.starting_price ? `₹${profile.starting_price.toLocaleString("en-IN")}` : "Not Set"}
              </span>
            </div>
          </div>

          {/* 5. Profile Status */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
            <span className="text-xs font-medium text-gray-500 block mb-1">Profile Status</span>
            <div className="flex items-baseline gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-purple-700 capitalize">
                {profile ? profile.profile_status.replace("_", " ") : "Not Started"}
              </span>
            </div>
          </div>

          {/* 6. Profile Completion */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
            <span className="text-xs font-medium text-gray-500 block mb-1">Profile Completion</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold text-gray-900">{completeness}%</span>
              <span className="text-[11px] font-semibold text-purple-600">complete</span>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3 mb-6">
          <button
            onClick={() => setActiveTab("overview")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "overview"
                ? "bg-purple-600 text-white shadow-sm"
                : "bg-white text-gray-600 hover:bg-gray-100"
            }`}
          >
            Overview &amp; Actions
          </button>
          <button
            onMouseEnter={() => preloadTabChunk("applications")}
            onFocus={() => preloadTabChunk("applications")}
            onClick={() => handleSelectTab("applications")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === "applications"
                ? "bg-purple-600 text-white shadow-sm"
                : "bg-white text-gray-600 hover:bg-gray-100"
            }`}
          >
            <span>Gig Applications</span>
            {isVerifiedArtistEligible && hasLoadedGigApps && gigApplications.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-700">
                {gigApplications.length}
              </span>
            )}
          </button>
          <button
            onMouseEnter={() => preloadTabChunk("enquiries")}
            onFocus={() => preloadTabChunk("enquiries")}
            onClick={() => handleSelectTab("enquiries")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === "enquiries"
                ? "bg-purple-600 text-white shadow-sm"
                : "bg-white text-gray-600 hover:bg-gray-100"
            }`}
          >
            <span>Booking Enquiries</span>
            {unseenCount > 0 ? (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse">
                {unseenCount}
              </span>
            ) : openEnquiriesCount > 0 ? (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-700">
                {openEnquiriesCount}
              </span>
            ) : null}
          </button>
          <button
            onMouseEnter={() => preloadTabChunk("portfolio")}
            onFocus={() => preloadTabChunk("portfolio")}
            onClick={() => handleSelectTab("portfolio")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "portfolio"
                ? "bg-purple-600 text-white shadow-sm"
                : "bg-white text-gray-600 hover:bg-gray-100"
            }`}
          >
            Portfolio Media ({portfolio.length})
          </button>
          <button
            onMouseEnter={() => preloadTabChunk("events")}
            onFocus={() => preloadTabChunk("events")}
            onClick={() => handleSelectTab("events")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "events"
                ? "bg-purple-600 text-white shadow-sm"
                : "bg-white text-gray-600 hover:bg-gray-100"
            }`}
          >
            My Live Events
          </button>
        </div>

        {/* TAB 1: Overview & Actions */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Quick Actions Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Link
                href="/dashboard/artist/edit"
                prefetch={false}
                className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm hover:border-purple-200 hover:shadow-md transition-all group"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-lg group-hover:bg-purple-100 transition-colors">
                    ✏️
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Edit Profile &amp; Rates</h3>
                    <p className="text-[11px] text-gray-500">Update your bio, pricing, and details</p>
                  </div>
                </div>
                <span className="text-xs text-purple-600 font-semibold">Open Editor →</span>
              </Link>

              <Link
                href="/dashboard/artist/edit"
                prefetch={false}
                className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm hover:border-purple-200 hover:shadow-md transition-all group"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-pink-50 flex items-center justify-center text-lg group-hover:bg-pink-100 transition-colors">
                    📸
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Manage Portfolio</h3>
                    <p className="text-[11px] text-gray-500">Upload photos, videos, and media</p>
                  </div>
                </div>
                <span className="text-xs text-purple-600 font-semibold">Open Portfolio Manager →</span>
              </Link>

              {profile?.profile_status === "published" && profile.slug ? (
                <Link
                  href={`/artists/${profile.slug}`}
                  prefetch={false}
                  target="_blank"
                  className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm hover:border-emerald-200 hover:shadow-md transition-all group"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-lg group-hover:bg-emerald-100 transition-colors">
                      🌐
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900">View Public Profile</h3>
                      <p className="text-[11px] text-gray-500">See how clients view your page</p>
                    </div>
                  </div>
                  <span className="text-xs text-emerald-600 font-semibold">Open Public Page ↗</span>
                </Link>
              ) : (
                <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-6 shadow-sm">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center text-lg">
                      🌐
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-gray-900">Public Profile</h3>
                      <p className="text-[11px] text-gray-500">
                        {profile?.profile_status === "draft" || !profile
                          ? "Publish your profile to go live on the marketplace"
                          : profile.profile_status === "suspended"
                          ? "Profile suspended — not publicly visible"
                          : "Profile is not yet published"}
                      </p>
                    </div>
                  </div>
                  {(profile?.profile_status === "draft" || !profile) && (
                    <Link
                      href="/dashboard/artist/edit"
                      className="text-xs text-purple-600 font-semibold"
                    >
                      Complete &amp; Publish →
                    </Link>
                  )}
                </div>
              )}
            </div>

            {/* Booking Enquiries — Live Management */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm hover:border-purple-200 transition-all">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-lg">
                    💬
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900">Booking Enquiries</h3>
                      {unseenCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white animate-pulse">
                          {unseenCount} New
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Direct event enquiries submitted by verified businesses
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("enquiries")}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                >
                  <span>Open Inbox</span>
                  {enquiries.length > 0 && <span>({enquiries.length})</span>}
                  <span>→</span>
                </button>
              </div>

              {enquiries.length === 0 ? (
                <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 text-xs text-gray-500">
                  <p>
                    No enquiries received yet. When restaurants or venues discover your profile and submit a booking enquiry, it will appear here for you to review and respond.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-4 text-gray-600">
                    <span>
                      <strong className="text-gray-900 font-bold">{openEnquiriesCount}</strong> Action Needed / Open
                    </span>
                    <span className="text-gray-300">•</span>
                    <span>
                      <strong className="text-gray-900 font-bold">{unseenCount}</strong> Unopened
                    </span>
                    <span className="text-gray-300">•</span>
                    <span>
                      <strong className="text-gray-900 font-bold">{enquiries.length}</strong> Total
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("enquiries")}
                    className="text-purple-600 hover:text-purple-800 font-bold text-xs"
                  >
                    View All Enquiries →
                  </button>
                </div>
              )}
            </div>

            {/* Business Gigs & Applications — Restricted to Admin-Verified Artists */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm hover:border-purple-200 transition-all space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-lg">
                    🎤
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900">Business Discovery &amp; Gigs Board</h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                        Verified Artists Only
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Browse verified businesses, explore open venue gigs, and track your applications
                    </p>
                  </div>
                </div>

                {isVerifiedArtistEligible && (
                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => handleSelectTab("applications")}
                      className="px-4 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {hasLoadedGigApps
                        ? `My Applications (${gigApplications.length})`
                        : "My Applications"}
                    </button>
                    <Link
                      href="/opportunities/businesses"
                      prefetch={false}
                      className="px-4 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold transition-colors"
                    >
                      Browse Businesses →
                    </Link>
                    <Link
                      href="/opportunities/business-gigs"
                      prefetch={false}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors"
                    >
                      Browse Gigs →
                    </Link>
                  </div>
                )}
              </div>

              {!isVerifiedArtistEligible && (
                <ArtistVerificationRequiredCard
                  compact
                  profileStatus={profile?.profile_status ?? null}
                  isVerified={profile?.is_verified ?? false}
                  showPreserveApplicationsNote
                />
              )}
            </div>

            {/* Public Local Events & Live Performances */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm hover:border-purple-200 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-lg shrink-0">
                  🎭
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    My Live Events &amp; Public Performances
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Publish upcoming live shows to Local Events or confirm venue invitations for your public profile.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href="/local-events"
                  prefetch={false}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700"
                >
                  View Local Events →
                </Link>
                <button
                  type="button"
                  onMouseEnter={() => preloadTabChunk("events")}
                  onFocus={() => preloadTabChunk("events")}
                  onClick={() => handleSelectTab("events")}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
                >
                  Manage Live Events →
                </button>
              </div>
            </div>

            {/* Gig Schedule & Calendar — Live */}
            <Link
              href="/dashboard/artist/calendar"
              prefetch={false}
              className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm hover:border-purple-200 hover:shadow-md transition-all group flex flex-col gap-3 no-underline"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 group-hover:bg-purple-100 transition-colors flex items-center justify-center text-lg shrink-0">
                  📅
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-gray-900">Gig Schedule &amp; Calendar</h3>
                  <p className="text-[11px] text-gray-500">Manage your availability and external bookings</p>
                </div>
              </div>
              <span className="text-xs text-purple-600 font-semibold group-hover:underline">
                Open Calendar →
              </span>
            </Link>
          </div>
        )}

        {/* TAB 2: Portfolio Media Overview */}
        {activeTab === "portfolio" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-base font-bold text-gray-900">Your Portfolio Showcase</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Media items currently uploaded to your public profile.
                </p>
              </div>
              <Link
                href="/dashboard/artist/edit"
                prefetch={false}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors"
              >
                Manage Portfolio Media →
              </Link>
            </div>

            {portfolio.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-gray-200 rounded-2xl">
                <span className="text-3xl block mb-2">📸</span>
                <p className="text-xs font-semibold text-gray-700">No media items uploaded yet.</p>
                <p className="text-[11px] text-gray-400 mt-1 mb-4">
                  Add performance photos, YouTube links, and public Google Drive videos to show venues your talent.
                </p>
                <Link
                  href="/dashboard/artist/edit"
                  className="inline-block px-4 py-2 rounded-xl bg-purple-50 text-purple-700 font-bold text-xs border border-purple-200 hover:bg-purple-100"
                >
                  Open Profile Editor &amp; Upload Media
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {portfolio.map((item) => {
                  const safeYoutubeSrc =
                    item.media_type === "youtube"
                      ? getSafeYouTubeEmbedSrc(item.media_url)
                      : null;
                  const driveUrls =
                    item.media_type === "gdrive"
                      ? getSafeGoogleDriveUrls(item.media_url)
                      : null;

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-gray-200 overflow-hidden shadow-sm flex flex-col justify-between"
                    >
                      <div className="aspect-video bg-gray-100 relative overflow-hidden">
                        {item.media_type === "image" ? (
                          <SafeOptimizedImage
                            src={item.media_url}
                            alt={item.title}
                            fill
                            sizes="(max-width: 768px) 100vw, 33vw"
                            className="object-cover"
                          />
                        ) : item.media_type === "youtube" ? (
                          safeYoutubeSrc ? (
                            <iframe
                              src={safeYoutubeSrc}
                              title={item.title}
                              loading="lazy"
                              className="w-full h-full border-0"
                              allowFullScreen
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-gray-500">
                              Invalid YouTube URL
                            </div>
                          )
                        ) : item.media_type === "gdrive" ? (
                          <GoogleDriveVideoEmbed
                            mediaUrl={item.media_url}
                            title={item.title}
                            compact
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-gray-500">
                            🎵 Audio / Link
                          </div>
                        )}
                        <span className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded text-[10px] font-bold bg-black/60 text-white uppercase tracking-wider">
                          {item.media_type === "gdrive" ? "Google Drive" : item.media_type}
                        </span>
                      </div>
                      <div className="p-3 space-y-1">
                        <h4 className="text-xs font-bold text-gray-900 truncate">{item.title}</h4>
                        {driveUrls && (
                          <a
                            href={driveUrls.viewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block text-[11px] font-semibold text-purple-700 hover:underline"
                          >
                            Open in Google Drive ↗
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Booking Enquiries Inbox */}
        {activeTab === "enquiries" && (
          <ArtistEnquiriesInbox initialEnquiries={enquiries} />
        )}

        {/* TAB 4: Business Gig Applications */}
        {activeTab === "applications" &&
          (isVerifiedArtistEligible ? (
            !hasLoadedGigApps ? (
              gigAppsError && !isLoadingGigApps ? (
                <div className="bg-white rounded-2xl border border-red-200 p-8 text-center shadow-sm space-y-3">
                  <p className="text-xs font-semibold text-red-700">
                    {gigAppsError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void fetchGigApplications(true)}
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm">
                  <p className="text-xs font-medium text-gray-500">
                    Loading your business gig applications…
                  </p>
                </div>
              )
            ) : (
              <ArtistGigApplicationsPanel
                key={gigAppsFetchEpoch}
                initialApplications={gigApplications}
                onCountChange={(apps) => setGigApplications(apps)}
              />
            )
          ) : (
            <ArtistVerificationRequiredCard
              profileStatus={profile?.profile_status ?? null}
              isVerified={profile?.is_verified ?? false}
              showPreserveApplicationsNote
            />
          ))}

        {/* TAB 5: My Live Events (Lazy-loaded, isolated from private Calendar) */}
        {activeTab === "events" && (
          <ArtistLiveEventsPanel
            artistId={initialUserId || profile?.id || ""}
            artistCity={profile?.city}
            artistState={profile?.state}
            profileStatus={profile?.profile_status}
            hasProfileRow={Boolean(profile)}
          />
        )}
      </div>
    </main>
  );
}
