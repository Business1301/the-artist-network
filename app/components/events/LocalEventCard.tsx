import Link from "next/link";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import {
  formatLocalEventSchedule,
  type PublicLocalEvent,
} from "@/lib/events/types";

interface LocalEventCardProps {
  event: PublicLocalEvent;
  isPast?: boolean;
}

export default function LocalEventCard({
  event,
  isPast = false,
}: LocalEventCardProps) {
  const scheduleLabel = formatLocalEventSchedule(event);

  return (
    <article className="bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-xs hover:shadow-md hover:border-purple-200 transition-all flex flex-col justify-between group">
      <div>
        {/* Poster / Cover */}
        <Link
          href={`/local-events/${event.slug}`}
          className="block relative aspect-[16/10] bg-gradient-to-br from-purple-900 via-indigo-900 to-zinc-900 overflow-hidden"
        >
          {event.poster_url ? (
            <SafeOptimizedImage
              src={event.poster_url}
              alt={`${event.title} poster`}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center text-white/90">
              <span className="text-3xl mb-1.5" aria-hidden="true">
                🎤
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-purple-200">
                {event.category}
              </span>
            </div>
          )}

          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-10">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/95 text-purple-800 border border-purple-200 shadow-2xs backdrop-blur-xs">
              {event.category}
            </span>
            {isPast && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-900/85 text-zinc-200 border border-zinc-700">
                Past Event
              </span>
            )}
          </div>
        </Link>

        {/* Card Body */}
        <div className="p-5 space-y-2.5">
          <div className="text-[11px] font-bold text-purple-700 uppercase tracking-wide">
            {scheduleLabel}
          </div>

          <h3 className="text-base sm:text-lg font-extrabold text-gray-900 leading-snug line-clamp-2 group-hover:text-purple-700 transition-colors">
            <Link href={`/local-events/${event.slug}`}>{event.title}</Link>
          </h3>

          {/* Venue & City */}
          <div className="text-xs text-gray-600 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-gray-400" aria-hidden="true">
                📍
              </span>
              {event.venue_slug ? (
                <Link
                  href={`/local-events/venues/${event.venue_slug}`}
                  className="font-bold text-gray-900 hover:text-purple-700 underline decoration-purple-300 underline-offset-2"
                >
                  {event.venue_name}
                </Link>
              ) : (
                <span className="font-semibold text-gray-800">
                  {event.venue_name}
                </span>
              )}
              {event.venue_partnered && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Partner Venue
                </span>
              )}
              {!event.venue_partnered && event.venue_verified && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ✓ Verified Venue
                </span>
              )}
            </div>
            <p className="text-gray-500 pl-5">
              {event.city}
              {event.state ? `, ${event.state}` : ""}
            </p>
          </div>

          {/* Confirmed Artists */}
          {event.confirmed_artists.length > 0 && (
            <div className="pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-gray-400 font-semibold">
                  Featuring:
                </span>
                {event.confirmed_artists.slice(0, 3).map((artist) => (
                  <Link
                    key={artist.artist_id}
                    href={`/artists/${artist.slug}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200/80 text-[11px] font-semibold transition-colors"
                  >
                    <span>{artist.stage_name}</span>
                    {artist.is_verified && (
                      <span
                        className="text-emerald-600 text-[10px]"
                        title="Verified Artist"
                      >
                        ✓
                      </span>
                    )}
                  </Link>
                ))}
                {event.confirmed_artists.length > 3 && (
                  <span className="text-[11px] text-gray-500 font-medium">
                    +{event.confirmed_artists.length - 3} more
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer CTA */}
      <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-2 border-t border-gray-100/80">
        <Link
          href={`/local-events/${event.slug}`}
          className="text-xs font-bold text-purple-700 hover:text-purple-900 inline-flex items-center gap-1"
        >
          Event Details →
        </Link>
        {event.venue_slug && (
          <Link
            href={`/local-events/venues/${event.venue_slug}`}
            className="text-[11px] font-semibold text-gray-500 hover:text-gray-800"
          >
            Venue Schedule
          </Link>
        )}
      </div>
    </article>
  );
}
