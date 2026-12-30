import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { PublicNavbar } from "@/app/components/AuthShellWrappers";
import ShareArtistButton from "@/app/components/ShareArtistButton";
import ArtistSocialLinks from "@/app/components/ArtistSocialLinks";
import BookingEnquirySection from "@/app/components/BookingEnquirySection";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import GoogleDriveVideoEmbed from "@/app/components/GoogleDriveVideoEmbed";
import {
  getSafeGoogleDriveUrls,
  getSafeYouTubeEmbedSrc,
  validateSafeExternalUrl,
} from "@/lib/utils/mediaUrls";
import {
  getPublicArtistBySlug,
  type ArtistProfileData,
} from "@/app/actions/artist";
import {
  getCachedPublishedArtistShowcase,
} from "@/lib/data/artists";
import { getArtistUpcomingPublicEvents } from "@/lib/data/localEvents";
import { formatLocalEventSchedule } from "@/lib/events/types";
import { getCurrentUser } from "@/app/auth/actions";
import { hasSupabaseAuthCookie } from "@/lib/supabase/authCache";

export const instant = false;

// Default baseline technical rider requirements if not customized by artist
const DEFAULT_TECHNICAL_REQUIREMENTS = [
  "PA system: Speakers, amplifiers, and mixers for sound.",
  "Monitors: Stage monitors for band members.",
  "Microphones: For vocals and instruments (with stands).",
  "Instruments: Drums set required on stage.",
  "Power supply: Adequate outlets and extension cords.",
  "Air travel to venue: Flight arrangements for the band and crew.",
];

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const cached = await getCachedPublishedArtistShowcase(slug);
  const profile = cached?.profile as
    | {
        stage_name?: string;
        category?: string;
        bio?: string | null;
        profile_image_url?: string | null;
      }
    | undefined;

  if (!profile) {
    return {
      title: "Artist Not Found | The Artist Network",
    };
  }

  return {
    title: `${profile.stage_name} (${profile.category}) | The Artist Network`,
    description: profile.bio?.slice(0, 160) || `Book ${profile.stage_name} on The Artist Network.`,
    openGraph: {
      title: `${profile.stage_name} - ${profile.category}`,
      description: profile.bio?.slice(0, 160) || `Hire ${profile.stage_name}`,
      images: profile.profile_image_url ? [profile.profile_image_url] : [],
    },
  };
}

function PricingGuestRow({ profile }: { profile: ArtistProfileData }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        href={`/login?redirectTo=/artists/${profile.slug}`}
        className="text-sm sm:text-base font-semibold text-gray-800 hover:text-blue-600 transition-colors"
      >
        Login as Client to check prices!
      </Link>

      {/* Circular Info Icon */}
      <Link
        href={`/login?redirectTo=/artists/${profile.slug}`}
        className="w-6 h-6 rounded-full border-2 border-blue-400 text-blue-500 hover:border-blue-600 flex items-center justify-center text-xs font-bold transition-colors"
        title="Login to view rates and booking fees"
      >
        ℹ
      </Link>
    </div>
  );
}

async function ArtistPricingCallout({ profile }: { profile: ArtistProfileData }) {
  const hasCookie = await hasSupabaseAuthCookie();
  if (!hasCookie) {
    return <PricingGuestRow profile={profile} />;
  }

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return <PricingGuestRow profile={profile} />;
  }

  return (
    <div className="flex items-center justify-between gap-3">
      {currentUser.role === "business" ? (
        <>
          <div className="text-sm sm:text-base font-bold text-gray-900">
            {profile.starting_price ? (
              <span>
                Starting from{" "}
                <span className="text-emerald-700">
                  ₹{profile.starting_price.toLocaleString("en-IN")}
                </span>
                {profile.pricing_unit ? ` / ${profile.pricing_unit}` : ""}
              </span>
            ) : (
              <span className="text-gray-600 font-medium">Indicative rate on enquiry</span>
            )}
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase tracking-wider">
            Verified Client View
          </span>
        </>
      ) : currentUser.role === "artist" ? (
        <>
          <div className="text-xs sm:text-sm text-gray-600">
            Indicative Rate:{" "}
            <span className="font-semibold text-gray-800">
              {profile.starting_price
                ? `₹${profile.starting_price.toLocaleString("en-IN")}${profile.pricing_unit ? ` / ${profile.pricing_unit}` : ""}`
                : "Available on enquiry"}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200 uppercase tracking-wider">
            Artist View
          </span>
        </>
      ) : (
        <>
          <div className="text-xs sm:text-sm text-gray-600">
            Starting Rate:{" "}
            <span className="font-semibold text-gray-800">
              {profile.starting_price
                ? `₹${profile.starting_price.toLocaleString("en-IN")}${profile.pricing_unit ? ` / ${profile.pricing_unit}` : ""}`
                : "Not specified"}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200 uppercase tracking-wider">
            Admin View
          </span>
        </>
      )}
    </div>
  );
}

async function ArtistUpcomingPerformancesSection({
  artistId,
}: {
  artistId: string;
}) {
  const upcomingEvents = await getArtistUpcomingPublicEvents(artistId);
  if (upcomingEvents.length === 0) {
    return null;
  }

  return (
    <section className="mb-10" aria-labelledby="upcoming-performances-heading">
      <div className="flex items-center justify-between mb-4">
        <h2
          id="upcoming-performances-heading"
          className="text-2xl font-black text-gray-900 tracking-tight"
        >
          Upcoming Performances
        </h2>
        <Link
          href="/local-events"
          className="text-xs font-bold text-purple-700 hover:text-purple-900"
        >
          All Local Events →
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {upcomingEvents.map((event) => {
          const safeTicketHref = event.ticket_url
            ? validateSafeExternalUrl(event.ticket_url, {
                requireHttps: false,
              }).normalized
            : null;

          return (
            <div
              key={event.id}
              className="bg-white rounded-2xl border border-gray-200/90 p-4 shadow-xs flex flex-col justify-between gap-3 hover:border-purple-200 transition-colors"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                    {event.category}
                  </span>
                  <span className="text-[11px] font-semibold text-gray-500">
                    {event.city}
                  </span>
                </div>
                <p className="text-[11px] font-bold text-purple-700 uppercase tracking-wide">
                  {formatLocalEventSchedule(event)}
                </p>
                <h3 className="text-sm font-extrabold text-gray-900 leading-snug">
                  <Link
                    href={`/local-events/${event.slug}`}
                    className="hover:text-purple-700 transition-colors"
                  >
                    {event.title}
                  </Link>
                </h3>
                <p className="text-xs text-gray-600">
                  📍{" "}
                  {event.venue_slug ? (
                    <Link
                      href={`/local-events/venues/${event.venue_slug}`}
                      className="font-semibold text-gray-800 hover:text-purple-700 underline decoration-purple-300"
                    >
                      {event.venue_name}
                    </Link>
                  ) : (
                    <span>{event.venue_name}</span>
                  )}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                <Link
                  href={`/local-events/${event.slug}`}
                  className="text-xs font-bold text-purple-700 hover:underline"
                >
                  View Event →
                </Link>
                {safeTicketHref && (
                  <a
                    href={safeTicketHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-gray-600 hover:text-purple-700"
                  >
                    Tickets ↗
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

async function ArtistBookingSection({
  artistId,
  artistSlug,
  artistStageName,
}: {
  artistId: string;
  artistSlug: string;
  artistStageName: string;
}) {
  const hasCookie = await hasSupabaseAuthCookie();
  const currentUser = hasCookie ? await getCurrentUser() : null;

  return (
    <BookingEnquirySection
      artistId={artistId}
      artistSlug={artistSlug}
      artistStageName={artistStageName}
      currentUser={currentUser}
    />
  );
}

async function ArtistProfileContent({ params }: PageProps) {
  await connection();
  const { slug } = await params;
  const { profile, portfolio, isOwnerPreview } = await getPublicArtistBySlug(slug);

  if (!profile) {
    notFound();
  }

  const heroImage = profile.cover_image_url || profile.profile_image_url || "";
  const initials = profile.stage_name ? profile.stage_name.slice(0, 2).toUpperCase() : "AN";

  // About card rows matching Screenshots 2 & 3
  const genreList = profile.genres?.length ? profile.genres.join(", ") : "All Styles, Live Entertainment";
  const eventList = profile.specialities?.length
    ? profile.specialities.join(", ")
    : "Concert, Corporate Event, Birthday Party, Festival, Private Event, Club";
  const instrumentList = profile.performance_types?.length
    ? profile.performance_types.join(", ")
    : "Vocals, Instruments, Live Performance";
  const languageList = profile.languages?.length ? profile.languages.join(", ") : "English, Hindi";
  
  // Custom technical rider / terms requirements (if artist customized, show theirs; if empty array, section is hidden; if not configured, use defaults)
  const requirementsList =
    Array.isArray(profile.technical_requirements)
      ? profile.technical_requirements
      : DEFAULT_TECHNICAL_REQUIREMENTS;

  return (
    <main className="min-h-screen bg-white text-gray-900 pt-20 pb-24">
      {/* Owner Preview Banner */}
      {isOwnerPreview && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-3 text-xs sm:text-sm font-semibold mb-6">
          <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span>👁️</span>
              <span>
                <strong>Private Owner Preview:</strong> Status is currently{" "}
                <span className="uppercase font-bold underline">{profile.profile_status}</span>.
              </span>
            </div>
            <Link
              href="/dashboard/artist/edit"
              className="text-white bg-amber-600 hover:bg-amber-700 px-3 py-1 rounded-lg font-bold text-xs transition-colors"
            >
              ← Back to Editor
            </Link>
          </div>
        </div>
      )}

      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        
        {/* TOP PROFILE CARD matching Screenshot 2 */}
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm overflow-hidden mb-6">
          {/* Main Hero Photo */}
          <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full bg-zinc-950 overflow-hidden">
            {heroImage ? (
              <SafeOptimizedImage
                src={heroImage}
                alt={profile.stage_name}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 768px"
                className="object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-zinc-800 to-zinc-950 flex items-center justify-center text-zinc-500 font-extrabold text-5xl">
                {initials}
              </div>
            )}

            {/* Verification Badge Overlay */}
            {profile.is_verified ? (
              <div className="absolute top-3 left-3 z-10">
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold bg-white/95 text-emerald-700 border border-emerald-200/90 shadow-sm backdrop-blur-sm flex items-center gap-1.5"
                  title="Identity verified by platform administration. Does not guarantee performance, safety, or suitability."
                  aria-label="Verified Artist Profile"
                >
                  <svg
                    className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>Verified Artist</span>
                </span>
              </div>
            ) : (
              <div className="absolute top-3 left-3 z-10">
                <span
                  className="px-3 py-1 rounded-full text-xs font-medium bg-white/90 text-zinc-600 border border-zinc-200/90 shadow-2xs backdrop-blur-xs flex items-center gap-1.5"
                  title="Published community profile — identity verification not requested or pending review."
                  aria-label="Unverified Community Profile"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 flex-shrink-0" aria-hidden="true" />
                  <span>Not Verified</span>
                </span>
              </div>
            )}
          </div>

          {/* Card Info Details */}
          <div className="p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-gray-900 uppercase tracking-wide">
                  {profile.stage_name}
                </h1>
                {profile.is_verified ? (
                  <span
                    className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1"
                    title="Identity verified by platform administration."
                  >
                    ✓ Verified
                  </span>
                ) : (
                  <span
                    className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-zinc-100 text-zinc-600 border border-zinc-200 flex items-center gap-1"
                    title="Community profile — verification not requested or pending."
                  >
                    Not Verified
                  </span>
                )}
              </div>

              {/* Social and Share Action Buttons */}
              <div className="flex items-center gap-2">
                <ArtistSocialLinks
                  instagramUrl={profile.instagram_url}
                  youtubeUrl={profile.youtube_url}
                  stageName={profile.stage_name}
                  size="md"
                />
                <ShareArtistButton title={profile.stage_name} />
              </div>
            </div>

            {/* Verification Scope Advisory Notice */}
            <div className="mt-2 text-[11px] text-zinc-500 flex items-center gap-1.5 font-normal">
              {profile.is_verified ? (
                <span>
                  🛡️ <strong>Verified Profile:</strong> Identity verified by platform administration. Verification does not guarantee performance, safety, or suitability.
                </span>
              ) : (
                <span>
                  ℹ️ <strong>Community Profile:</strong> Published by artist — verification pending or not requested.
                </span>
              )}
            </div>

            {/* Category with Person Icon */}
            <div className="mt-2 flex items-center gap-2 text-sm text-gray-500 font-medium">
              <svg
                className="w-4 h-4 text-gray-400 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              <span className="capitalize">{profile.category}</span>
              {profile.city && (
                <>
                  <span className="text-gray-300">•</span>
                  <span>{profile.city}</span>
                </>
              )}
            </div>

            {/* Divider */}
            <div className="border-t border-gray-100 my-5" />

            {/* Pricing / Client Check Callout */}
            <Suspense
              fallback={
                <div className="flex items-center justify-between gap-3">
                  <div className="h-5 w-48 bg-gray-100 rounded animate-pulse" />
                  <div className="w-6 h-6 rounded-full bg-gray-100 animate-pulse" />
                </div>
              }
            >
              <ArtistPricingCallout profile={profile} />
            </Suspense>
          </div>
        </div>

        {/* BOOKING ENQUIRY INTERFACE (Phase 5.1 Stage 3) */}
        <Suspense
          fallback={
            <section className="mb-10 bg-white rounded-2xl border border-gray-200/90 shadow-sm p-5 sm:p-6">
              <div className="h-6 w-52 bg-gray-100 rounded animate-pulse mb-2" />
              <div className="h-4 w-72 bg-gray-100 rounded animate-pulse" />
            </section>
          }
        >
          <ArtistBookingSection
            artistId={profile.id}
            artistSlug={profile.slug}
            artistStageName={profile.stage_name}
          />
        </Suspense>

        {/* SECTION: ABOUT matching Screenshots 2 & 3 */}
        <section className="mb-10">
          <h2 className="text-2xl font-black text-gray-900 tracking-tight mb-4">
            About
          </h2>

          <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm divide-y divide-gray-100 overflow-hidden">
            {/* Genre */}
            <div className="p-4 sm:p-5 flex items-start gap-3.5">
              <span className="text-2xl flex-shrink-0" aria-hidden="true">
                🎶
              </span>
              <div>
                <span className="block text-sm font-bold text-gray-900">
                  Genre -
                </span>
                <span className="text-sm text-gray-600 leading-relaxed mt-0.5 block">
                  {genreList}
                </span>
              </div>
            </div>

            {/* Event */}
            <div className="p-4 sm:p-5 flex items-start gap-3.5">
              <span className="text-2xl flex-shrink-0" aria-hidden="true">
                📅
              </span>
              <div>
                <span className="block text-sm font-bold text-gray-900">
                  Event -
                </span>
                <span className="text-sm text-gray-600 leading-relaxed mt-0.5 block">
                  {eventList}
                </span>
              </div>
            </div>

            {/* Instruments */}
            <div className="p-4 sm:p-5 flex items-start gap-3.5">
              <span className="text-2xl flex-shrink-0" aria-hidden="true">
                🎸
              </span>
              <div>
                <span className="block text-sm font-bold text-gray-900">
                  Instruments -
                </span>
                <span className="text-sm text-gray-600 leading-relaxed mt-0.5 block">
                  {instrumentList}
                </span>
              </div>
            </div>

            {/* Languages */}
            <div className="p-4 sm:p-5 flex items-start gap-3.5">
              <span className="text-2xl flex-shrink-0" aria-hidden="true">
                🗣️
              </span>
              <div>
                <span className="block text-sm font-bold text-gray-900">
                  Languages -
                </span>
                <span className="text-sm text-gray-600 leading-relaxed mt-0.5 block">
                  {languageList}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION: BIO */}
        {profile.bio?.trim() && (
          <section className="mb-10" aria-labelledby="artist-bio-heading">
            <h2
              id="artist-bio-heading"
              className="text-2xl font-black text-gray-900 tracking-tight mb-4"
            >
              Bio
            </h2>
            <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm p-5 sm:p-6">
              <div className="text-sm sm:text-base text-gray-700 leading-relaxed whitespace-pre-line">
                {profile.bio}
              </div>
            </div>
          </section>
        )}

        {/* SECTION: GALLERY matching Screenshots 4 & 5 */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-black text-gray-900 tracking-tight">
              Gallery
            </h2>
            <span className="text-xs text-gray-400 font-semibold">
              {portfolio.length} item{portfolio.length === 1 ? "" : "s"}
            </span>
          </div>

          {portfolio.length === 0 ? (
            <div className="bg-gray-50 border border-dashed border-gray-200 rounded-2xl p-8 text-center text-gray-400 text-xs font-semibold">
              Performance media and videos will appear here.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {portfolio.map((item) => {
                const youtubeEmbedSrc =
                  item.media_type === "youtube"
                    ? getSafeYouTubeEmbedSrc(item.media_url)
                    : null;
                const driveUrls =
                  item.media_type === "gdrive"
                    ? getSafeGoogleDriveUrls(item.media_url)
                    : null;
                const safeExternalHref = validateSafeExternalUrl(item.media_url, {
                  allowRelative: true,
                }).normalized;

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs flex flex-col group"
                  >
                    <div className="relative aspect-video bg-black overflow-hidden">
                      {item.media_type === "youtube" ? (
                        youtubeEmbedSrc ? (
                          <iframe
                            src={youtubeEmbedSrc}
                            title={item.title}
                            loading="lazy"
                            referrerPolicy="strict-origin-when-cross-origin"
                            className="w-full h-full border-0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-zinc-300 bg-zinc-900">
                            <span>YouTube video link unavailable.</span>
                          </div>
                        )
                      ) : item.media_type === "gdrive" ? (
                        <GoogleDriveVideoEmbed
                          mediaUrl={item.media_url}
                          title={item.title}
                        />
                      ) : item.media_type === "image" ? (
                        <SafeOptimizedImage
                          src={item.media_url}
                          alt={item.title}
                          width={640}
                          height={360}
                          sizes="(max-width: 640px) 100vw, 33vw"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-white">
                          {safeExternalHref ? (
                            <a
                              href={safeExternalHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline hover:text-blue-300 font-semibold"
                            >
                              {item.media_type === "audio"
                                ? "🎵 Listen to Audio Performance Track ↗"
                                : "🔗 Open External Performance Link ↗"}
                            </a>
                          ) : (
                            <span className="text-zinc-400">Media link unavailable</span>
                          )}
                        </div>
                      )}
                    </div>

                    {(item.title || item.description || driveUrls) && (
                      <div className="p-3.5 space-y-1 flex-1 flex flex-col justify-between">
                        <div>
                          {item.title && (
                            <h4 className="text-xs font-bold text-gray-900 truncate">
                              {item.title}
                            </h4>
                          )}
                          {item.description && (
                            <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2 leading-relaxed">
                              {item.description}
                            </p>
                          )}
                        </div>
                        {driveUrls && (
                          <div className="pt-1.5">
                            <a
                              href={driveUrls.viewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 hover:text-purple-900 hover:underline"
                            >
                              Open in Google Drive ↗
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION: UPCOMING PERFORMANCES (Published Local Events) */}
        <Suspense fallback={null}>
          <ArtistUpcomingPerformancesSection artistId={profile.id} />
        </Suspense>

        {/* SECTION: ARTIST TERMS AND CONDITION (Compact Single-Card Design) */}
        {requirementsList.length > 0 && (
          <section className="mb-10" aria-labelledby="artist-terms-heading">
            <h2
              id="artist-terms-heading"
              className="text-2xl font-black text-gray-900 tracking-tight mb-3.5"
            >
              Artist Terms And Condition
            </h2>

            <div className="bg-white rounded-2xl border border-purple-100/90 shadow-sm px-4 py-3.5 sm:px-5 sm:py-4">
              <ul className="space-y-1.5 sm:space-y-2">
                {requirementsList.map((req, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-700 leading-snug"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-purple-600 mt-1.5 flex-shrink-0"
                      aria-hidden="true"
                    />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

      </div>
    </main>
  );
}

function ProfileLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center text-gray-900">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-gray-500 font-semibold">Loading artist profile...</p>
      </div>
    </div>
  );
}

export default function PublicArtistProfilePage({ params }: PageProps) {
  return (
    <>
      <Suspense fallback={<Navbar fallbackMode />}>
        <PublicNavbar />
      </Suspense>
      <Suspense fallback={<ProfileLoadingSkeleton />}>
        <ArtistProfileContent params={params} />
      </Suspense>
      <Footer fallbackMode />
    </>
  );
}
