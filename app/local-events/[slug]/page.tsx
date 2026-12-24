import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { PublicNavbar } from "@/app/components/AuthShellWrappers";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import { getPublicLocalEventBySlug } from "@/lib/data/localEvents";
import {
  formatLocalEventSchedule,
  getEventTimezoneShortLabel,
  isLocalEventUpcomingByInstant,
} from "@/lib/events/types";
import { validateSafeExternalUrl } from "@/lib/utils/mediaUrls";

export const instant = false;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const event = await getPublicLocalEventBySlug(slug);

  if (!event) {
    return {
      title: "Event Not Found | The Artist Network",
    };
  }

  return {
    title: `${event.title} — ${event.city} | Local Events | The Artist Network`,
    description:
      event.description.slice(0, 160) ||
      `Live performance event at ${event.venue_name} in ${event.city}.`,
    openGraph: {
      title: `${event.title} (${event.category})`,
      description:
        event.description.slice(0, 160) ||
        `${event.venue_name}, ${event.city}`,
      images: event.poster_url ? [event.poster_url] : [],
    },
  };
}

async function LocalEventDetailContent({ params }: PageProps) {
  await connection();
  const { slug } = await params;
  const event = await getPublicLocalEventBySlug(slug);

  if (!event) {
    notFound();
  }

  const upcoming = isLocalEventUpcomingByInstant(event.starts_at, event.ends_at);
  const schedule = formatLocalEventSchedule(event);
  const tzLabel = getEventTimezoneShortLabel(event.event_timezone);
  const safeTicketHref = event.ticket_url
    ? validateSafeExternalUrl(event.ticket_url, { requireHttps: false }).normalized
    : null;

  return (
    <main className="min-h-screen bg-gray-50 pt-22 pb-20 text-gray-900">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {/* Back Breadcrumb */}
        <div className="mb-5">
          <Link
            href="/local-events"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 hover:text-purple-900"
          >
            ← Back to Local Events
          </Link>
        </div>

        {/* Event Poster & Summary Hero Card */}
        <div className="bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-sm mb-6">
          <div className="relative aspect-[16/9] w-full bg-gradient-to-br from-purple-950 via-indigo-950 to-zinc-900 overflow-hidden">
            {event.poster_url ? (
              <SafeOptimizedImage
                src={event.poster_url}
                alt={`${event.title} poster`}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 896px"
                className="object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white">
                <span className="text-5xl mb-2" aria-hidden="true">
                  🎭
                </span>
                <span className="text-sm font-bold uppercase tracking-widest text-purple-200">
                  {event.category}
                </span>
              </div>
            )}

            <div className="absolute top-4 left-4 flex flex-wrap gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-white/95 text-purple-800 border border-purple-200 shadow-xs">
                {event.category}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border shadow-xs ${
                  upcoming
                    ? "bg-emerald-50/95 text-emerald-800 border-emerald-200"
                    : "bg-zinc-900/85 text-zinc-200 border-zinc-700"
                }`}
              >
                {upcoming ? "Upcoming Event" : "Past Event"}
              </span>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            <div>
              <p className="text-xs sm:text-sm font-bold text-purple-700 uppercase tracking-wide mb-1.5">
                {schedule}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black text-gray-950 tracking-tight">
                {event.title}
              </h1>
              <p className="text-[11px] text-gray-500 mt-1">
                Schedule timezone: {event.event_timezone} ({tzLabel})
              </p>
            </div>

            {/* Venue & Ticket Action Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-gray-100">
              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 block">
                  Venue &amp; Location
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {event.venue_slug ? (
                    <Link
                      href={`/local-events/venues/${event.venue_slug}`}
                      className="text-sm font-extrabold text-purple-700 hover:text-purple-900 underline decoration-purple-300 underline-offset-2"
                    >
                      {event.venue_name} →
                    </Link>
                  ) : (
                    <span className="text-sm font-bold text-gray-900">
                      {event.venue_name}
                    </span>
                  )}
                  {event.venue_partnered && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      Partner Venue
                    </span>
                  )}
                  {!event.venue_partnered && event.venue_verified && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ✓ Verified Venue
                    </span>
                  )}
                </div>
                {event.venue_address && (
                  <p className="text-xs text-gray-600">{event.venue_address}</p>
                )}
                <p className="text-xs text-gray-500 font-medium">
                  {event.city}
                  {event.state ? `, ${event.state}` : ""}, {event.country}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-100 flex flex-col justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-purple-800 block">
                    Tickets &amp; Booking
                  </span>
                  <p className="text-xs text-gray-600 mt-1">
                    {safeTicketHref
                      ? "Tickets or table reservations are managed via the organizer's official link."
                      : "Entry & seating details are provided in the event description below or directly at the venue."}
                  </p>
                </div>
                {safeTicketHref && (
                  <a
                    href={safeTicketHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-colors"
                  >
                    Tickets / Reserve Spot ↗
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Confirmed Artists Section */}
        <section className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 shadow-sm mb-6">
          <h2 className="text-lg font-extrabold text-gray-900 mb-3">
            Performing Artists
          </h2>
          {event.confirmed_artists.length === 0 ? (
            <p className="text-xs sm:text-sm text-gray-500">
              Lineup details will appear once confirmed participating Artists accept the event listing.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {event.confirmed_artists.map((artist) => (
                <Link
                  key={artist.artist_id}
                  href={`/artists/${artist.slug}`}
                  className="p-3.5 rounded-2xl border border-gray-200 hover:border-purple-300 hover:bg-purple-50/30 transition-all flex items-center gap-3 group"
                >
                  <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-extrabold text-sm overflow-hidden shrink-0">
                    {artist.profile_image_url ? (
                      <SafeOptimizedImage
                        src={artist.profile_image_url}
                        alt={artist.stage_name}
                        width={48}
                        height={48}
                        sizes="48px"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      artist.stage_name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold text-gray-900 group-hover:text-purple-700 truncate">
                        {artist.stage_name}
                      </span>
                      {artist.is_verified && (
                        <span
                          className="text-emerald-600 text-xs font-bold shrink-0"
                          title="Verified Artist"
                        >
                          ✓
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 capitalize truncate">
                      {artist.category}
                      {artist.billing_note ? ` • ${artist.billing_note}` : ""}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-purple-600 shrink-0">
                    View →
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Event Description */}
        <section className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 shadow-sm mb-6">
          <h2 className="text-lg font-extrabold text-gray-900 mb-3">
            About This Event
          </h2>
          <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
            {event.description}
          </div>
        </section>

        {/* Platform Notice */}
        <p className="text-[11px] text-gray-400 text-center">
          Event listings are submitted by participating Artists and Venues. Confirm entry timing and ticket availability directly with the organizer before traveling.
        </p>
      </div>
    </main>
  );
}

function EventDetailSkeleton() {
  return (
    <main className="min-h-screen bg-gray-50 pt-22 pb-20">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 animate-pulse space-y-6">
        <div className="h-4 w-36 bg-gray-200 rounded" />
        <div className="bg-white rounded-3xl border border-gray-200 overflow-hidden">
          <div className="aspect-[16/9] bg-gray-200" />
          <div className="p-6 sm:p-8 space-y-3">
            <div className="h-4 w-48 bg-purple-100 rounded" />
            <div className="h-8 w-3/4 bg-gray-200 rounded" />
            <div className="h-20 w-full bg-gray-100 rounded-2xl" />
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LocalEventDetailPage({ params }: PageProps) {
  return (
    <>
      <Suspense fallback={<Navbar fallbackMode />}>
        <PublicNavbar />
      </Suspense>
      <Suspense fallback={<EventDetailSkeleton />}>
        <LocalEventDetailContent params={params} />
      </Suspense>
      <Footer fallbackMode />
    </>
  );
}
