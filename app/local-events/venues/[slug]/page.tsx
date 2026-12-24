import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { PublicNavbar } from "@/app/components/AuthShellWrappers";
import LocalEventCard from "@/app/components/events/LocalEventCard";
import { getPublicEventVenueBySlug } from "@/lib/data/localEvents";
import { BUSINESS_CATEGORY_LABELS } from "@/lib/gigs/types";
import { validateSafeExternalUrl } from "@/lib/utils/mediaUrls";
import { validateInstagramUrl } from "@/lib/utils/socialUrls";

export const instant = false;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const venue = await getPublicEventVenueBySlug(slug);

  if (!venue) {
    return {
      title: "Venue Not Found | The Artist Network",
    };
  }

  return {
    title: `${venue.venue_name} — Live Events & Schedule | The Artist Network`,
    description:
      venue.public_venue_tagline ||
      venue.description?.slice(0, 160) ||
      `Upcoming and past live performances hosted at ${venue.venue_name}.`,
  };
}

async function PublicVenueContent({ params }: PageProps) {
  await connection();
  const { slug } = await params;
  const venue = await getPublicEventVenueBySlug(slug);

  if (!venue) {
    notFound();
  }

  const categoryLabel =
    BUSINESS_CATEGORY_LABELS[venue.business_category] || "Live Venue & Host";
  const safeWebsite = venue.website_url
    ? validateSafeExternalUrl(venue.website_url, { requireHttps: false }).normalized
    : null;
  const safeInstagram = venue.instagram_url
    ? validateInstagramUrl(venue.instagram_url).normalized
    : null;

  return (
    <main className="min-h-screen bg-gray-50 pt-22 pb-20 text-gray-900">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Back Breadcrumb */}
        <div className="mb-5">
          <Link
            href="/local-events"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 hover:text-purple-900"
          >
            ← Back to Local Events
          </Link>
        </div>

        {/* Venue Public Header Card (Zero private Business Directory / contact PII) */}
        <section className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 shadow-sm mb-8">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-800 border border-purple-200">
                  {categoryLabel}
                </span>
                {venue.is_partner && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    ★ Partner Venue
                  </span>
                )}
                {venue.is_verified && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    ✓ Verified Venue
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-gray-950 tracking-tight">
                {venue.venue_name}
              </h1>

              {(venue.city || venue.public_locality || venue.public_venue_address) && (
                <p className="text-xs sm:text-sm text-gray-600 font-medium">
                  📍{" "}
                  {[
                    venue.public_venue_address || venue.public_locality,
                    venue.city,
                    venue.state,
                    venue.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              )}

              {venue.public_venue_tagline && (
                <p className="text-sm font-semibold text-purple-800">
                  {venue.public_venue_tagline}
                </p>
              )}

              {venue.description && (
                <p className="text-xs sm:text-sm text-gray-600 leading-relaxed pt-1">
                  {venue.description}
                </p>
              )}
            </div>

            {(safeWebsite || safeInstagram) && (
              <div className="flex flex-wrap gap-2 shrink-0">
                {safeWebsite && (
                  <a
                    href={safeWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 transition-colors"
                  >
                    Venue Website ↗
                  </a>
                )}
                {safeInstagram && (
                  <a
                    href={safeInstagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-xs font-bold text-purple-800 transition-colors"
                  >
                    Instagram ↗
                  </a>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Upcoming Events at this Venue */}
        <section className="mb-12">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
              Upcoming Events
            </h2>
            <span className="text-xs font-semibold text-gray-500">
              {venue.upcoming_events.length} scheduled
            </span>
          </div>

          {venue.upcoming_events.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-8 text-center text-xs sm:text-sm text-gray-500">
              No upcoming events scheduled at {venue.venue_name} right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {venue.upcoming_events.map((event) => (
                <LocalEventCard key={event.id} event={event} />
              ))}
            </div>
          )}
        </section>

        {/* Past Events at this Venue */}
        {venue.past_events.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black text-gray-900 tracking-tight">
                Past Events
              </h2>
              <span className="text-xs font-semibold text-gray-500">
                {venue.past_events.length} archived
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {venue.past_events.map((event) => (
                <LocalEventCard key={event.id} event={event} isPast />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function VenueSkeleton() {
  return (
    <main className="min-h-screen bg-gray-50 pt-22 pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse space-y-6">
        <div className="h-4 w-32 bg-gray-200 rounded" />
        <div className="bg-white rounded-3xl border border-gray-200 p-8 h-40" />
      </div>
    </main>
  );
}

export default function PublicEventVenuePage({ params }: PageProps) {
  return (
    <>
      <Suspense fallback={<Navbar fallbackMode />}>
        <PublicNavbar />
      </Suspense>
      <Suspense fallback={<VenueSkeleton />}>
        <PublicVenueContent params={params} />
      </Suspense>
      <Footer fallbackMode />
    </>
  );
}
