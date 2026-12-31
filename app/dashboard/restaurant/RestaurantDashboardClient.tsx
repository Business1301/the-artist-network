"use client";

import { useState, useCallback, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { BookingEnquiryWithDetails } from "@/lib/enquiries/types";
import BusinessEnquiriesPanel from "@/app/components/BusinessEnquiriesPanel";
import { getBusinessPostedGigsAction } from "@/app/actions/businessGigs";
import {
  getMyBusinessProfileAction,
  getMyBusinessVerificationApplicationsAction,
  setArtistDirectoryVisibilityAction,
} from "@/app/actions/businessDirectory";
import {
  BUSINESS_CATEGORY_LABELS,
  BUSINESS_VERIFICATION_STATUS_META,
  type BusinessOwnProfile,
  type BusinessPostedGig,
  type BusinessVerificationApplication,
  type BusinessVerificationStatus,
} from "@/lib/gigs/types";
import BusinessTrustBadges from "@/app/components/business/BusinessTrustBadges";
import { getMyBusinessLocalEventsAction } from "@/app/actions/localEvents";
import type {
  BusinessEventVenueSettings,
  BusinessLocalEventItem,
} from "@/lib/events/types";
import {
  withPromiseTimeout,
  type TimedPromiseResult,
} from "@/lib/supabase/authError";

const DASHBOARD_ACTION_TIMEOUT_MS = 10_000;

function unwrapTimedGigAction<T>(
  outcome: TimedPromiseResult<{ success: boolean; data?: T; error?: string }>,
  messages: { timeout: string; network: string; fallback: string }
): { ok: true; data: T | undefined } | { ok: false; error: string } {
  if (outcome.status === "timeout") {
    return { ok: false, error: messages.timeout };
  }
  if (outcome.status === "rejected") {
    return { ok: false, error: messages.network };
  }
  if (!outcome.value.success) {
    return { ok: false, error: outcome.value.error || messages.fallback };
  }
  return { ok: true, data: outcome.value.data };
}

const GigFormModal = dynamic(
  () => import("@/app/components/business/GigFormModal"),
  { ssr: false }
);
const BusinessProfileSettingsModal = dynamic(
  () => import("@/app/components/business/BusinessProfileSettingsModal"),
  { ssr: false }
);
const BusinessGigsManager = dynamic(
  () => import("@/app/components/business/BusinessGigsManager"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm">
        <p className="text-xs font-medium text-gray-500">Loading posted gigs…</p>
      </div>
    ),
  }
);
const BusinessPartnershipPanel = dynamic(
  () => import("@/app/components/business/BusinessPartnershipPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm">
        <p className="text-xs font-medium text-gray-500">Loading partnership panel…</p>
      </div>
    ),
  }
);
const BusinessVerificationPanel = dynamic(
  () => import("@/app/components/business/BusinessVerificationPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm">
        <p className="text-xs font-medium text-gray-500">
          Loading business verification panel…
        </p>
      </div>
    ),
  }
);
const BusinessLiveEventsPanel = dynamic(
  () => import("@/app/components/business/BusinessLiveEventsPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm">
        <p className="text-xs font-medium text-gray-500">Loading live events…</p>
      </div>
    ),
  }
);

type DashboardTab =
  | "lineup"
  | "enquiries"
  | "gigs"
  | "events"
  | "verification"
  | "partnership"
  | "shortlist"
  | "specs";

interface RestaurantDashboardClientProps {
  initialUserEmail: string | null;
  initialEnquiries: BookingEnquiryWithDetails[];
  initialGigs?: BusinessPostedGig[] | null;
  initialGigsError?: string | null;
  initialProfile: BusinessOwnProfile | null;
  initialProfileError?: string | null;
  initialVerificationApps?: BusinessVerificationApplication[] | null;
}

// ⚠️ MOCK DEMONSTRATION DATA for non-enquiry sections only
// (Weekend Lineup, Shortlist, Stage Specs remain mockups until Phase 5.2+)
const mockLineup = [
  {
    day: "Friday Night",
    date: "Nov 13, 2026",
    slot: "8:00 PM – 11:00 PM",
    theme: "Acoustic Unplugged Night",
    artist: "Dev Singh",
    category: "Acoustic Fingerstyle Guitar",
    fee: "₹18,000",
    status: "Confirmed",
    statusColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  {
    day: "Saturday Night",
    date: "Nov 14, 2026",
    slot: "8:30 PM – 11:30 PM",
    theme: "Sufi & Bollywood Dinner Special",
    artist: "Arjun Sharma",
    category: "Lead Vocalist & Playback",
    fee: "₹22,000",
    status: "Awaiting Artist Response",
    statusColor: "bg-amber-100 text-amber-800 border-amber-200",
  },
  {
    day: "Sunday Brunch",
    date: "Nov 15, 2026",
    slot: "1:00 PM – 4:00 PM",
    theme: "Sunset & Retro Jazz Brunch",
    artist: "Priya Nair",
    category: "Chillout & Lounge DJ",
    fee: "₹16,000",
    status: "Confirmed",
    statusColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
];

const mockSavedArtists = [
  {
    name: "Priya Nair",
    category: "DJ & Producer",
    location: "Bangalore",
    rate: "₹15k – ₹40k",
    tag: "High Energy",
  },
  {
    name: "Sneha Kulkarni",
    category: "Classical Vocalist",
    location: "Pune",
    rate: "₹12k – ₹28k",
    tag: "Cultural Repertoire",
  },
  {
    name: "Kabir Joshi",
    category: "Live Sketch Artist",
    location: "Jaipur",
    rate: "₹6k – ₹18k",
    tag: "Guest Favors",
  },
];

export default function RestaurantDashboardClient({
  initialUserEmail,
  initialEnquiries,
  initialGigs = null,
  initialGigsError = null,
  initialProfile,
  initialProfileError = null,
  initialVerificationApps = null,
}: RestaurantDashboardClientProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("enquiries");
  const [showGigModal, setShowGigModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editingGig, setEditingGig] = useState<BusinessPostedGig | null>(null);
  const [gigBanner, setGigBanner] = useState<string | null>(null);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [isTogglingVisibility, setIsTogglingVisibility] = useState(false);

  // Preloaded authenticated user state (kept synced when SSR re-validates)
  const userEmail = initialUserEmail;
  const [myProfile, setMyProfile] = useState<BusinessOwnProfile | null>(
    initialProfile
  );
  const [profileError, setProfileError] = useState<string | null>(
    initialProfileError
  );
  const [isRefreshingProfile, setIsRefreshingProfile] = useState(false);
  const [prevInitialProfile, setPrevInitialProfile] =
    useState<BusinessOwnProfile | null>(initialProfile);
  if (initialProfile !== prevInitialProfile) {
    setPrevInitialProfile(initialProfile);
    setMyProfile(initialProfile);
    setProfileError(initialProfileError);
  }

  const [verificationApps, setVerificationApps] = useState<
    BusinessVerificationApplication[]
  >(() => (Array.isArray(initialVerificationApps) ? initialVerificationApps : []));
  const [hasLoadedVerificationApps, setHasLoadedVerificationApps] = useState<boolean>(
    () => Array.isArray(initialVerificationApps)
  );
  const [isLoadingVerificationApps, setIsLoadingVerificationApps] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const verificationLoadedRef = useRef<boolean>(
    Array.isArray(initialVerificationApps)
  );
  const verificationInFlightRef = useRef<Promise<void> | null>(null);
  const verificationReqIdRef = useRef<number>(0);

  const enquiries = initialEnquiries;
  const isLoadingEnquiries = false;

  const [postedGigs, setPostedGigs] = useState<BusinessPostedGig[]>(() =>
    Array.isArray(initialGigs) ? initialGigs : []
  );
  const [hasLoadedGigs, setHasLoadedGigs] = useState<boolean>(() =>
    Array.isArray(initialGigs)
  );
  const [isLoadingGigs, setIsLoadingGigs] = useState(false);
  const [gigsError, setGigsError] = useState<string | null>(
    initialGigsError ?? null
  );
  const gigsLoadedRef = useRef<boolean>(Array.isArray(initialGigs));
  const gigsInFlightRef = useRef<Promise<void> | null>(null);
  const gigsReqIdRef = useRef<number>(0);
  const profileReqIdRef = useRef<number>(0);

  // Lazy-loaded Manage Live Events state (0ms added to initial Business login/Enquiries load)
  const [liveEvents, setLiveEvents] = useState<BusinessLocalEventItem[]>([]);
  const [eventVenueSettings, setEventVenueSettings] =
    useState<BusinessEventVenueSettings>({
      allow_artist_venue_requests: false,
      public_venue_tagline: null,
      public_venue_address: null,
    });
  const [hasLoadedLiveEvents, setHasLoadedLiveEvents] = useState(false);
  const [isLoadingLiveEvents, setIsLoadingLiveEvents] = useState(false);
  const [liveEventsError, setLiveEventsError] = useState<string | null>(null);
  const liveEventsLoadedRef = useRef<boolean>(false);
  const liveEventsInFlightRef = useRef<Promise<void> | null>(null);
  const liveEventsReqIdRef = useRef<number>(0);

  const refreshMyProfile = useCallback(async () => {
    const reqId = ++profileReqIdRef.current;
    setIsRefreshingProfile(true);
    setProfileError(null);
    try {
      const outcome = await withPromiseTimeout(
        getMyBusinessProfileAction(),
        DASHBOARD_ACTION_TIMEOUT_MS
      );
      if (profileReqIdRef.current !== reqId) return;
      const resolved = unwrapTimedGigAction(outcome, {
        timeout: "Loading your business profile timed out. Please retry.",
        network: "Network error while loading your business profile. Please retry.",
        fallback: "Unable to load your business profile.",
      });
      if (resolved.ok) {
        setMyProfile(resolved.data ?? null);
        setProfileError(null);
      } else {
        setProfileError(resolved.error);
      }
    } finally {
      if (profileReqIdRef.current === reqId) {
        setIsRefreshingProfile(false);
      }
    }
  }, []);

  const fetchVerificationApps = useCallback(async (forceRefresh: boolean) => {
    if (!forceRefresh && verificationLoadedRef.current) {
      return;
    }
    if (verificationInFlightRef.current && !forceRefresh) {
      return verificationInFlightRef.current;
    }

    const reqId = ++verificationReqIdRef.current;
    setIsLoadingVerificationApps(true);
    setVerificationError(null);
    const work = (async () => {
      try {
        const outcome = await withPromiseTimeout(
          getMyBusinessVerificationApplicationsAction(),
          DASHBOARD_ACTION_TIMEOUT_MS
        );
        if (verificationReqIdRef.current !== reqId) {
          return;
        }
        const resolved = unwrapTimedGigAction(outcome, {
          timeout:
            "Business Verification took too long to load. Please check your connection and retry.",
          network:
            "Unable to load business verification applications due to a network error. Please retry.",
          fallback: "Unable to load business verification applications.",
        });
        if (resolved.ok && resolved.data) {
          setVerificationApps(resolved.data);
          setVerificationError(null);
          verificationLoadedRef.current = true;
          setHasLoadedVerificationApps(true);
        } else {
          setVerificationError(
            resolved.ok
              ? "Unable to load business verification applications."
              : resolved.error
          );
        }
      } finally {
        if (verificationReqIdRef.current === reqId) {
          verificationInFlightRef.current = null;
          setIsLoadingVerificationApps(false);
        }
      }
    })();

    verificationInFlightRef.current = work;
    return work;
  }, []);

  const ensureVerificationAppsLoaded = useCallback(
    () => fetchVerificationApps(false),
    [fetchVerificationApps]
  );

  const refreshVerificationAndProfile = useCallback(async () => {
    await Promise.all([refreshMyProfile(), fetchVerificationApps(true)]);
  }, [refreshMyProfile, fetchVerificationApps]);

  const handleToggleDirectoryVisibility = useCallback(async () => {
    if (
      !myProfile ||
      myProfile.account_status === "suspended" ||
      isTogglingVisibility
    ) {
      return;
    }
    const nextVisible = !myProfile.artist_directory_visible;
    const prevProfile = myProfile;
    setVisibilityError(null);
    setIsTogglingVisibility(true);
    setMyProfile({ ...myProfile, artist_directory_visible: nextVisible });
    try {
      const res = await setArtistDirectoryVisibilityAction({
        visible: nextVisible,
      });
      if (!res.success) {
        setMyProfile(prevProfile);
        setVisibilityError(
          res.error || "Unable to update Visible to Artists toggle."
        );
        return;
      }
      setGigBanner(res.message || null);
    } catch {
      setMyProfile(prevProfile);
      setVisibilityError("Unable to update Visible to Artists toggle.");
    } finally {
      setIsTogglingVisibility(false);
    }
  }, [myProfile, isTogglingVisibility]);

  const fetchPostedGigs = useCallback(async (forceRefresh: boolean) => {
    if (!forceRefresh && gigsLoadedRef.current) {
      return;
    }
    if (gigsInFlightRef.current && !forceRefresh) {
      return gigsInFlightRef.current;
    }

    const reqId = ++gigsReqIdRef.current;
    setIsLoadingGigs(true);
    setGigsError(null);
    const work = (async () => {
      try {
        const outcome = await withPromiseTimeout(
          getBusinessPostedGigsAction(),
          DASHBOARD_ACTION_TIMEOUT_MS
        );
        if (gigsReqIdRef.current !== reqId) {
          return;
        }
        const resolved = unwrapTimedGigAction(outcome, {
          timeout:
            "Posted gigs took too long to load. Please check your connection and retry.",
          network: "Unable to load posted gigs due to a network error.",
          fallback: "Unable to load posted gigs.",
        });
        if (resolved.ok && resolved.data) {
          setPostedGigs(resolved.data);
          setGigsError(null);
          gigsLoadedRef.current = true;
          setHasLoadedGigs(true);
        } else {
          setGigsError(
            resolved.ok ? "Unable to load posted gigs." : resolved.error
          );
        }
      } finally {
        if (gigsReqIdRef.current === reqId) {
          gigsInFlightRef.current = null;
          setIsLoadingGigs(false);
        }
      }
    })();

    gigsInFlightRef.current = work;
    return work;
  }, []);

  const ensurePostedGigsLoaded = useCallback(
    () => fetchPostedGigs(false),
    [fetchPostedGigs]
  );

  const fetchLiveEvents = useCallback(async (forceRefresh: boolean) => {
    if (!forceRefresh && liveEventsLoadedRef.current) {
      return;
    }
    if (liveEventsInFlightRef.current && !forceRefresh) {
      return liveEventsInFlightRef.current;
    }

    const reqId = ++liveEventsReqIdRef.current;
    setIsLoadingLiveEvents(true);
    setLiveEventsError(null);
    const work = (async () => {
      try {
        const outcome = await withPromiseTimeout(
          getMyBusinessLocalEventsAction(),
          DASHBOARD_ACTION_TIMEOUT_MS
        );
        if (liveEventsReqIdRef.current !== reqId) {
          return;
        }
        if (outcome.status === "timeout") {
          setLiveEventsError("Live events took too long to load. Please retry.");
          return;
        }
        if (outcome.status === "rejected") {
          setLiveEventsError("Unable to load venue events due to a network error.");
          return;
        }
        if (!outcome.value.success || !outcome.value.data) {
          setLiveEventsError(outcome.value.error || "Unable to load venue events.");
          return;
        }
        setLiveEvents(outcome.value.data.events);
        setEventVenueSettings(outcome.value.data.settings);
        setLiveEventsError(null);
        liveEventsLoadedRef.current = true;
        setHasLoadedLiveEvents(true);
      } finally {
        if (liveEventsReqIdRef.current === reqId) {
          liveEventsInFlightRef.current = null;
          setIsLoadingLiveEvents(false);
        }
      }
    })();

    liveEventsInFlightRef.current = work;
    return work;
  }, []);

  const ensureLiveEventsLoaded = useCallback(
    () => fetchLiveEvents(false),
    [fetchLiveEvents]
  );

  const loadPostedGigs = useCallback(
    () => fetchPostedGigs(true),
    [fetchPostedGigs]
  );

  const preloadTabChunk = useCallback((tab: DashboardTab) => {
    if (tab === "verification") {
      void import("@/app/components/business/BusinessVerificationPanel");
    } else if (tab === "gigs") {
      void import("@/app/components/business/BusinessGigsManager");
    } else if (tab === "events") {
      void import("@/app/components/business/BusinessLiveEventsPanel");
    } else if (tab === "partnership") {
      void import("@/app/components/business/BusinessPartnershipPanel");
    }
  }, []);

  const handleSelectTab = useCallback(
    (tab: DashboardTab) => {
      preloadTabChunk(tab);
      setActiveTab(tab);
      if (tab === "gigs") {
        void ensurePostedGigsLoaded();
      } else if (tab === "events") {
        void ensureLiveEventsLoaded();
      } else if (tab === "verification") {
        void ensureVerificationAppsLoaded();
      }
    },
    [
      preloadTabChunk,
      ensurePostedGigsLoaded,
      ensureLiveEventsLoaded,
      ensureVerificationAppsLoaded,
    ]
  );

  // Derived real counts
  const openEnquiriesCount = enquiries.filter((e) =>
    ["submitted", "seen", "info_requested", "clarified"].includes(e.status)
  ).length;
  const actionNeededCount = enquiries.filter(
    (e) => e.status === "info_requested"
  ).length;
  const interestedCount = enquiries.filter((e) => e.status === "interested").length;
  const openGigsCount = postedGigs.filter((g) => g.status === "open").length;
  const totalGigApplicants = postedGigs.reduce(
    (sum, g) => sum + (g.total_applicants || 0),
    0
  );

  return (
    <>
      <main className="min-h-screen bg-gray-50 pt-20 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          {/* Account Bar */}
          <div className="mb-6 mt-4 p-4 rounded-2xl bg-white border border-gray-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-gray-700">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>
                Authenticated as <strong className="text-gray-900">{userEmail || "…"}</strong> (Business Account)
              </span>
            </div>
            <div className="flex items-center gap-4">
              <Link
                href="/artists"
                className="text-blue-600 hover:text-blue-800 font-bold transition-colors"
              >
                Browse Artists →
              </Link>
            </div>
          </div>

          {/* DB-Confirmed Gig Action Success Banner */}
          {gigBanner && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-md flex items-center justify-between gap-3">
              <span>✓ {gigBanner}</span>
              <button
                type="button"
                onClick={() => setGigBanner(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Venue Header Card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm mb-6">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white font-extrabold text-2xl shadow-md">
                  🏢
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
                      {myProfile?.business_name || "Business Dashboard"}
                    </h1>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                      {myProfile
                        ? BUSINESS_CATEGORY_LABELS[myProfile.business_category] ||
                        myProfile.business_category
                        : "Venue / Organiser"}
                    </span>
                    {myProfile && (
                      <BusinessTrustBadges
                        isVerified={myProfile.is_verified}
                        isPartner={myProfile.partner_badge_active}
                        showRegisteredFallback
                      />
                    )}
                    {myProfile?.is_partner && !myProfile.partner_badge_active && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        Partner Approved (Badge Hidden)
                      </span>
                    )}
                    {myProfile && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={myProfile.artist_directory_visible}
                        aria-label="Visible to Artists"
                        disabled={
                          isTogglingVisibility ||
                          myProfile.account_status === "suspended"
                        }
                        onClick={handleToggleDirectoryVisibility}
                        title={
                          myProfile.account_status === "suspended"
                            ? "Suspended accounts remain hidden from Artists."
                            : "One-click toggle: control whether verified Artists can discover your Business profile and venue identity."
                        }
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${myProfile.artist_directory_visible
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                          : "bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200"
                          }`}
                      >
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${myProfile.artist_directory_visible
                            ? "bg-emerald-500"
                            : "bg-gray-400"
                            }`}
                        />
                        <span>
                          Visible to Artists:{" "}
                          {isTogglingVisibility
                            ? "Saving…"
                            : myProfile.artist_directory_visible
                              ? "ON"
                              : "OFF"}
                        </span>
                      </button>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-gray-500">
                    {myProfile?.city
                      ? `${myProfile.city}${myProfile.state ? `, ${myProfile.state}` : ""} · `
                      : ""}
                    Publish live gigs to Artists, manage verification &amp; partnerships, and control your Artist Directory visibility.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                {myProfile && (
                  <button
                    type="button"
                    onMouseEnter={() => preloadTabChunk("verification")}
                    onFocus={() => preloadTabChunk("verification")}
                    onClick={() => handleSelectTab("verification")}
                    className="flex-1 md:flex-none text-center px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Business Verification:{" "}
                    {BUSINESS_VERIFICATION_STATUS_META[
                      (myProfile.verification_status as BusinessVerificationStatus) ||
                      "unverified"
                    ]?.label || "Not Submitted"}
                  </button>
                )}
                {myProfile && (
                  <button
                    type="button"
                    onClick={() => setShowProfileModal(true)}
                    className="flex-1 md:flex-none text-center px-4 py-2.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Profile &amp; Visibility
                  </button>
                )}
                <Link
                  href="/artists"
                  prefetch={false}
                  className="flex-1 md:flex-none text-center px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors"
                >
                  Browse Artists
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setEditingGig(null);
                    setShowGigModal(true);
                  }}
                  className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  + Post a Gig
                </button>
              </div>
            </div>
          </div>

          {visibilityError && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-800 font-semibold">
              <span>{visibilityError}</span>
              <button
                type="button"
                onClick={() => setVisibilityError(null)}
                className="text-red-500 hover:text-red-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {myProfile && !myProfile.artist_directory_visible && myProfile.account_status === "active" && (
            <div className="mb-8 p-4 rounded-2xl bg-indigo-50/80 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-indigo-950">
              <div>
                <strong className="font-bold block">
                  Visible to Artists is currently OFF — your Business profile is hidden from Artists
                </strong>
                <span className="text-indigo-800">
                  Artists cannot view your Business directory card, posted gigs, or venue details until you turn Visible to Artists ON. Existing applications and booking records remain preserved.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isTogglingVisibility}
                  onClick={handleToggleDirectoryVisibility}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs cursor-pointer transition-colors disabled:opacity-60"
                >
                  {isTogglingVisibility ? "Updating…" : "Turn Visible to Artists ON"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(true)}
                  className="px-4 py-2 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-100/60 text-indigo-900 font-bold text-xs cursor-pointer transition-colors"
                >
                  Edit Profile Details
                </button>
              </div>
            </div>
          )}

          {/* Quick Metrics — Live where real data exists */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            <button
              type="button"
              onClick={() => handleSelectTab("gigs")}
              className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm text-left hover:border-purple-200 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-gray-500 block mb-1">Live Gigs</span>
              <div className="flex items-baseline gap-2">
                {isLoadingGigs ? (
                  <>
                    <span className="text-2xl sm:text-3xl font-extrabold text-purple-700">…</span>
                    <span className="text-[11px] font-semibold text-gray-500">Loading…</span>
                  </>
                ) : hasLoadedGigs ? (
                  <>
                    <span className="text-2xl sm:text-3xl font-extrabold text-purple-700">
                      {openGigsCount}
                    </span>
                    <span className="text-[11px] font-semibold text-gray-500">
                      {totalGigApplicants} applicants
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-lg sm:text-xl font-bold text-purple-700">Manage</span>
                    <span className="text-[11px] font-semibold text-gray-500">
                      Open Gigs →
                    </span>
                  </>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("enquiries")}
              className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm text-left hover:border-purple-200 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-gray-500 block mb-1">Sent Enquiries</span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-gray-900">
                  {isLoadingEnquiries ? "…" : enquiries.length}
                </span>
                <span className="text-[11px] font-semibold text-amber-600">
                  {isLoadingEnquiries ? "" : openEnquiriesCount > 0 ? `${openEnquiriesCount} open` : "all resolved"}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("enquiries")}
              className={`bg-white p-5 rounded-2xl border shadow-sm text-left transition-colors cursor-pointer ${actionNeededCount > 0
                ? "border-amber-300 hover:border-amber-400"
                : "border-gray-200 hover:border-purple-200"
                }`}
            >
              <span className="text-xs font-medium text-gray-500 block mb-1">Your Response Needed</span>
              <div className="flex items-baseline gap-2">
                <span className={`text-2xl sm:text-3xl font-extrabold ${actionNeededCount > 0 ? "text-amber-600" : "text-gray-900"}`}>
                  {isLoadingEnquiries ? "…" : actionNeededCount}
                </span>
                {actionNeededCount > 0 && (
                  <span className="text-[11px] font-bold text-amber-600 animate-pulse">Action Needed</span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("enquiries")}
              className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm text-left hover:border-emerald-200 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-gray-500 block mb-1">Artist Interested</span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600">
                  {isLoadingEnquiries ? "…" : interestedCount}
                </span>
                <span className="text-[11px] text-gray-400">non-binding</span>
              </div>
            </button>

            <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
              <span className="text-xs font-medium text-gray-500 block mb-1">Shortlisted Talent</span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-gray-900">3</span>
                <span className="text-[11px] text-gray-400">saved profiles</span>
              </div>
            </div>
          </div>

          {/* Action Needed Alert Banner */}
          {!isLoadingEnquiries && actionNeededCount > 0 && (
            <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-xl">❓</span>
                <div>
                  <p className="text-sm font-bold text-amber-900">
                    {actionNeededCount} {actionNeededCount === 1 ? "artist has" : "artists have"} asked a question
                  </p>
                  <p className="text-xs text-amber-700">
                    Reply to their question so they can express interest or decline.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSelectTab("enquiries")}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
              >
                View & Reply →
              </button>
            </div>
          )}

          {/* Tabs */}
          <div className="flex items-center gap-3 border-b border-gray-200 mb-8 pb-1 overflow-x-auto">
            <button
              onMouseEnter={() => preloadTabChunk("gigs")}
              onFocus={() => preloadTabChunk("gigs")}
              onClick={() => handleSelectTab("gigs")}
              className={`pb-3 px-2 text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === "gigs"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              My Posted Gigs
              {hasLoadedGigs && !isLoadingGigs && postedGigs.length > 0 && (
                <span className="text-[11px] px-1.5 py-0.5 rounded-full font-bold bg-purple-100 text-purple-700">
                  {postedGigs.length}
                </span>
              )}
            </button>
            <button
              onMouseEnter={() => preloadTabChunk("events")}
              onFocus={() => preloadTabChunk("events")}
              onClick={() => handleSelectTab("events")}
              className={`pb-3 px-2 text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === "events"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Manage Live Events
              {hasLoadedLiveEvents && !isLoadingLiveEvents && liveEvents.length > 0 && (
                <span className="text-[11px] px-1.5 py-0.5 rounded-full font-bold bg-purple-100 text-purple-700">
                  {liveEvents.length}
                </span>
              )}
            </button>
            <button
              onClick={() => handleSelectTab("enquiries")}
              className={`pb-3 px-2 text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === "enquiries"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Sent Enquiries
              {!isLoadingEnquiries && enquiries.length > 0 && (
                <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${actionNeededCount > 0
                  ? "bg-amber-500 text-white"
                  : "bg-gray-100 text-gray-700"
                  }`}>
                  {actionNeededCount > 0 ? `${actionNeededCount} pending` : enquiries.length}
                </span>
              )}
            </button>
            <button
              onMouseEnter={() => preloadTabChunk("verification")}
              onFocus={() => preloadTabChunk("verification")}
              onClick={() => handleSelectTab("verification")}
              className={`pb-3 px-2 text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === "verification"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Business Verification
              {myProfile && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold border ${myProfile.is_verified &&
                    myProfile.verification_status === "verified"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                    : myProfile.verification_status === "rejected" ||
                      myProfile.verification_status === "revoked"
                      ? "bg-red-100 text-red-800 border-red-200"
                      : myProfile.verification_status === "under_review"
                        ? "bg-indigo-100 text-indigo-800 border-indigo-200"
                        : myProfile.verification_status === "pending"
                          ? "bg-amber-100 text-amber-900 border-amber-200"
                          : "bg-gray-100 text-gray-600 border-gray-200"
                    }`}
                >
                  {BUSINESS_VERIFICATION_STATUS_META[
                    (myProfile.verification_status as BusinessVerificationStatus) ||
                    "unverified"
                  ]?.label || "Not Submitted"}
                </span>
              )}
            </button>
            <button
              onMouseEnter={() => preloadTabChunk("partnership")}
              onFocus={() => preloadTabChunk("partnership")}
              onClick={() => handleSelectTab("partnership")}
              className={`pb-3 px-2 text-sm font-bold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${activeTab === "partnership"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Trust &amp; Partnership
              {myProfile?.partner_status === "requested" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-900">
                  Pending
                </span>
              )}
              {myProfile?.is_partner && myProfile.partner_status === "approved" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-950 border border-amber-300">
                  ★ Partner
                </span>
              )}
            </button>
            <button
              onClick={() => handleSelectTab("lineup")}
              className={`pb-3 px-2 text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === "lineup"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Weekend Roster (3)
            </button>
            <button
              onClick={() => handleSelectTab("shortlist")}
              className={`pb-3 px-2 text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === "shortlist"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Saved Talent Shortlist
            </button>
            <button
              onClick={() => handleSelectTab("specs")}
              className={`pb-3 px-2 text-sm font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === "specs"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
            >
              Stage &amp; PA Specs
            </button>
          </div>

          {/* TAB: My Posted Gigs — Live DB */}
          {activeTab === "gigs" && (
            <BusinessGigsManager
              gigs={postedGigs}
              isLoading={isLoadingGigs || (!hasLoadedGigs && !gigsError)}
              loadError={gigsError}
              onRefresh={loadPostedGigs}
              onOpenCreateModal={() => {
                setEditingGig(null);
                setShowGigModal(true);
              }}
              onEditGig={(gig) => {
                setEditingGig(gig);
                setShowGigModal(true);
              }}
              onStatusChanged={(msg) => setGigBanner(msg)}
            />
          )}

          {/* TAB: Manage Live Events — Lazy-Loaded DB */}
          {activeTab === "events" && (
            <BusinessLiveEventsPanel
              profile={myProfile}
              events={liveEvents}
              venueSettings={eventVenueSettings}
              isLoading={
                isLoadingLiveEvents || (!hasLoadedLiveEvents && !liveEventsError)
              }
              loadError={liveEventsError}
              onRetry={() => void fetchLiveEvents(true)}
              onRefresh={() => fetchLiveEvents(true)}
            />
          )}

          {/* TAB: Business Verification Application & Document Upload */}
          {activeTab === "verification" &&
            (!hasLoadedVerificationApps ? (
              verificationError && !isLoadingVerificationApps ? (
                <div className="bg-white rounded-2xl border border-red-200 p-8 text-center shadow-sm space-y-3">
                  <p className="text-xs font-semibold text-red-700">
                    {verificationError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void fetchVerificationApps(true)}
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-sm flex flex-col items-center gap-3">
                  <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-medium text-gray-500">
                    Loading business verification status and submission history…
                  </p>
                </div>
              )
            ) : (
              <BusinessVerificationPanel
                profile={myProfile}
                applications={verificationApps}
                loadError={verificationError}
                isRefreshing={isLoadingVerificationApps}
                onRetryLoad={() => void fetchVerificationApps(true)}
                profileError={profileError}
                isRefreshingProfile={isRefreshingProfile}
                onRetryProfile={() => void refreshMyProfile()}
                onRefreshAll={refreshVerificationAndProfile}
                onBanner={(msg) => setGigBanner(msg)}
                onOpenPartnershipTab={() => handleSelectTab("partnership")}
              />
            ))}

          {/* TAB: Business Trust & Official Partnership */}
          {activeTab === "partnership" && (
            <BusinessPartnershipPanel
              profile={myProfile}
              onRefreshProfile={refreshMyProfile}
              onBanner={(msg) => setGigBanner(msg)}
              onOpenProfileModal={() => setShowProfileModal(true)}
            />
          )}

          {/* TAB 1: Weekend Lineup (mock — preserved as-is) */}
          {activeTab === "lineup" && (
            <div className="space-y-4">
              <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-800">
                <strong>Demo Data:</strong> The Weekend Roster shows example bookings. Live booking management will be added in a future phase.
              </div>
              {mockLineup.map((slot, i) => (
                <div
                  key={i}
                  className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 rounded-xl bg-purple-50 text-purple-800 flex flex-col items-center justify-center font-bold flex-shrink-0">
                      <span className="text-[11px] uppercase">{slot.day.split(" ")[0]}</span>
                      <span className="text-xs text-gray-500 leading-tight">{slot.date.split(",")[0]}</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-base font-bold text-gray-900">{slot.theme}</h3>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${slot.statusColor}`}>
                          {slot.status}
                        </span>
                      </div>
                      <p className="text-xs text-purple-700 font-semibold">
                        Artist: {slot.artist} · <span className="text-gray-500 font-normal">{slot.category}</span>
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Timing: {slot.slot} · Performance Fee: <strong>{slot.fee}</strong>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end md:self-center">
                    <button
                      onClick={() => alert("Message thread with artist will be connected in a future phase.")}
                      className="px-4 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold"
                    >
                      Message Artist
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 2: Sent Enquiries — Live */}
          {activeTab === "enquiries" && (
            <BusinessEnquiriesPanel initialEnquiries={isLoadingEnquiries ? undefined : enquiries} />
          )}

          {/* TAB 3: Saved Shortlist (mock — preserved) */}
          {activeTab === "shortlist" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {mockSavedArtists.map((artist, idx) => (
                <div key={idx} className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex flex-col">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-semibold bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                      {artist.tag}
                    </span>
                    <button
                      onClick={() => alert("Bookmark removed (demo).")}
                      className="text-xs text-gray-400 hover:text-red-500"
                      title="Remove from favorites"
                    >
                      ♥ Saved
                    </button>
                  </div>
                  <h4 className="text-base font-bold text-gray-900">{artist.name}</h4>
                  <p className="text-xs text-purple-600 font-semibold mb-1">{artist.category}</p>
                  <p className="text-xs text-gray-400 mb-4">{artist.location} · Est: {artist.rate}</p>
                  <div className="mt-auto flex items-center gap-2 pt-2 border-t border-gray-100">
                    <Link
                      href="/artists"
                      prefetch={false}
                      className="flex-1 text-center py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold"
                    >
                      Profile
                    </Link>
                    <Link
                      href="/artists"
                      prefetch={false}
                      className="flex-1 text-center py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
                    >
                      Enquire
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: Stage & Sound Equipment Specs (mock — preserved) */}
          {activeTab === "specs" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
              <h3 className="text-lg font-bold text-gray-900 mb-2">Venue Audio & Stage Specification</h3>
              <p className="text-xs text-gray-500 mb-6">
                These specs are automatically displayed to artists when you send them booking requests.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2">
                  <h4 className="font-bold text-gray-900 uppercase text-[11px] tracking-wider text-purple-700">Audio Setup Available</h4>
                  <p>· <strong>Mixer:</strong> Yamaha MG12XU (12-Channel)</p>
                  <p>· <strong>Speakers:</strong> 2 × JBL EON615 Active PA + 1 Monitor</p>
                  <p>· <strong>Microphones:</strong> 2 × Shure SM58 Corded + 1 Wireless</p>
                  <p>· <strong>Direct Boxes:</strong> 2 × Active DI Boxes</p>
                </div>
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2">
                  <h4 className="font-bold text-gray-900 uppercase text-[11px] tracking-wider text-purple-700">House Rules & Timings</h4>
                  <p>· <strong>Stage Area:</strong> 14 ft × 9 ft elevated wooden deck</p>
                  <p>· <strong>Soundcheck Slot:</strong> 6:00 PM – 7:00 PM</p>
                  <p>· <strong>Music Cutoff:</strong> Strict 11:30 PM (sound ordinance)</p>
                  <p>· <strong>Hospitality:</strong> Meals & beverages provided</p>
                </div>
              </div>
            </div>
          )}

          {/* DB-Backed Gig Create / Edit Modal */}
          {showGigModal && (
            <GigFormModal
              key={editingGig?.id ?? "create"}
              isOpen={showGigModal}
              editingGig={editingGig}
              onClose={() => {
                setShowGigModal(false);
                setEditingGig(null);
              }}
              onSuccess={async (gigId, mode, message) => {
                setShowGigModal(false);
                setEditingGig(null);
                setGigBanner(message);
                setActiveTab("gigs");
                await loadPostedGigs();
                void gigId;
                void mode;
              }}
            />
          )}

          {/* DB-Backed Business Profile & Artist Directory Visibility Modal */}
          {showProfileModal && myProfile && (
            <BusinessProfileSettingsModal
              key={myProfile.updated_at}
              isOpen={showProfileModal}
              initialProfile={myProfile}
              onClose={() => setShowProfileModal(false)}
              onSuccess={async (message) => {
                setShowProfileModal(false);
                setGigBanner(message);
                await refreshMyProfile();
              }}
            />
          )}

        </div>
      </main>
    </>
  );
}
