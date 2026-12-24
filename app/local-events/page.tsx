import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { PublicNavbar } from "@/app/components/AuthShellWrappers";
import LocalEventCard from "@/app/components/events/LocalEventCard";
import LocalEventsFilters from "@/app/components/events/LocalEventsFilters";
import { DirectoryCardsSkeleton } from "@/app/components/RouteSkeletons";
import {
  getPublicLocalEventFilters,
  getPublicLocalEvents,
} from "@/lib/data/localEvents";

export const metadata: Metadata = {
  title: "Local Live Events & Performances in India | The Artist Network",
  description:
    "Discover upcoming live music nights, comedy shows, acoustic evenings, and live performances posted by verified artists and venues across India.",
  openGraph: {
    title: "Local Live Events | The Artist Network",
    description:
      "Browse upcoming live entertainment events from artists and venues on The Artist Network.",
  },
};

const FALLBACK_CITIES = [
  "Mumbai",
  "Delhi NCR",
  "Bangalore",
  "Pune",
  "Goa",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Jaipur",
];

interface PageProps {
  searchParams: Promise<{
    view?: string;
    q?: string;
    city?: string;
    category?: string;
    date?: string;
    page?: string;
  }>;
}

async function LocalEventsContent({ searchParams }: PageProps) {
  const params = await searchParams;
  const view: "upcoming" | "past" = params.view === "past" ? "past" : "upcoming";
  const query = params.q?.trim() || "";
  const city = params.city?.trim() || "";
  const category = params.category?.trim() || "";
  const date = params.date?.trim() || "";
  const page = Math.max(1, Number(params.page) || 1);

  const [eventsResult, availableFilters] = await Promise.all([
    getPublicLocalEvents({
      view,
      query: query || undefined,
      city: city || undefined,
      category: category || undefined,
      date: date || undefined,
      page,
      pageSize: 24,
    }),
    getPublicLocalEventFilters(),
  ]);

  const mergedCities = Array.from(
    new Set([...availableFilters.cities, ...FALLBACK_CITIES])
  ).sort();

  const buildPageHref = (targetPage: number) => {
    const p = new URLSearchParams();
    if (view === "past") p.set("view", "past");
    if (query) p.set("q", query);
    if (city) p.set("city", city);
    if (category) p.set("category", category);
    if (date) p.set("date", date);
    if (targetPage > 1) p.set("page", String(targetPage));
    const qs = p.toString();
    return qs ? `/local-events?${qs}` : "/local-events";
  };

  return (
    <main className="min-h-screen bg-gray-50 pt-24 pb-20 text-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="max-w-3xl mx-auto text-center mb-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200 mb-3">
            🎭 Live Showcase Schedule
          </span>
          <h1 className="text-3xl sm:text-4xl font-black text-gray-950 tracking-tight mb-3">
            Local Live Events
          </h1>
          <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
            Explore upcoming live shows, music nights, open mics, and curated venue performances across India. All times shown in local event time (IST by default).
          </p>
        </div>

        {/* Filters */}
        <LocalEventsFilters
          initialView={view}
          initialQuery={query}
          initialCity={city}
          initialCategory={category}
          initialDate={date}
          cities={mergedCities}
          categories={availableFilters.categories}
        />

        {/* Result summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5 text-xs text-gray-500">
          <span>
            Showing{" "}
            <strong className="text-gray-900">{eventsResult.events.length}</strong> of{" "}
            <strong className="text-gray-900">{eventsResult.totalCount}</strong>{" "}
            {view === "upcoming" ? "upcoming" : "past"} event
            {eventsResult.totalCount === 1 ? "" : "s"}
          </span>
          <span>Sorted {view === "upcoming" ? "chronologically (soonest first)" : "most recent past first"}</span>
        </div>

        {/* Grid or Empty State */}
        {eventsResult.events.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-10 sm:p-14 text-center max-w-2xl mx-auto">
            <span className="text-4xl block mb-3" aria-hidden="true">
              {view === "upcoming" ? "🎶" : "🕰️"}
            </span>
            <h2 className="text-lg font-extrabold text-gray-900 mb-2">
              {query || city || category || date
                ? `No ${view} events matched your filters`
                : view === "upcoming"
                ? "No upcoming live events listed right now"
                : "No past events recorded yet"}
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 leading-relaxed mb-6">
              {query || city || category || date
                ? "Try clearing your filters or switching between Upcoming and Past events."
                : "Registered Artists and Venues can publish live events directly from their dashboards."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {(query || city || category || date) && (
                <Link
                  href={view === "past" ? "/local-events?view=past" : "/local-events"}
                  className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 transition-colors"
                >
                  Reset Filters
                </Link>
              )}
              <Link
                href="/artists"
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors shadow-xs"
              >
                Discover Artists
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {eventsResult.events.map((event) => (
              <LocalEventCard
                key={event.id}
                event={event}
                isPast={view === "past"}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {eventsResult.totalPages > 1 && (
          <div className="mt-10 flex items-center justify-center gap-3">
            {eventsResult.hasPrevPage && (
              <Link
                href={buildPageHref(eventsResult.page - 1)}
                className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800"
              >
                ← Previous
              </Link>
            )}
            <span className="text-xs font-semibold text-gray-500">
              Page {eventsResult.page} of {eventsResult.totalPages}
            </span>
            {eventsResult.hasNextPage && (
              <Link
                href={buildPageHref(eventsResult.page + 1)}
                className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800"
              >
                Next →
              </Link>
            )}
          </div>
        )}

        {/* Organizer Callout Banner */}
        <section className="mt-14 bg-white rounded-3xl border border-purple-100 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-gray-900">
              Hosting or performing at a live event?
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 mt-1">
              Publish upcoming gigs, showcase your lineup, and connect audiences to your venue or Artist profile.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              href="/dashboard/artist"
              prefetch={false}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors"
            >
              Artist Live Events
            </Link>
            <Link
              href="/dashboard/restaurant"
              prefetch={false}
              className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 text-xs font-bold transition-colors"
            >
              Venue Dashboard
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

function LocalEventsLoadingFallback() {
  return (
    <main className="min-h-screen bg-gray-50 pt-24 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse">
        <div className="max-w-2xl mx-auto text-center mb-10 space-y-3">
          <div className="h-8 bg-gray-200 rounded-xl w-64 mx-auto" />
          <div className="h-4 bg-gray-100 rounded-lg w-96 max-w-full mx-auto" />
        </div>
        <div className="bg-white rounded-3xl border border-gray-200 p-5 mb-8 h-28" />
        <DirectoryCardsSkeleton />
      </div>
    </main>
  );
}

export default function LocalEventsPage({ searchParams }: PageProps) {
  return (
    <>
      <Suspense fallback={<Navbar fallbackMode />}>
        <PublicNavbar />
      </Suspense>
      <Suspense fallback={<LocalEventsLoadingFallback />}>
        <LocalEventsContent searchParams={searchParams} />
      </Suspense>
      <Footer fallbackMode />
    </>
  );
}
