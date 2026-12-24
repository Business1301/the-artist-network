"use client";

import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import {
  searchArtistsForLocalEventAction,
  searchPublicEventVenuesAction,
  upsertArtistLocalEventAction,
  upsertBusinessLocalEventAction,
} from "@/app/actions/localEvents";
import {
  LOCAL_EVENT_CATEGORIES,
  LOCAL_EVENT_TIMEZONES,
  type SearchableArtistForEvent,
  type SearchableVenueForEvent,
} from "@/lib/events/types";
import { uploadEventPosterImage } from "@/lib/utils/artistMediaUpload";
import { getTodayIstYyyyMmDd } from "@/lib/utils/dateFormat";

export interface EditableEventInitialValues {
  id: string;
  title: string;
  category: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string | null;
  event_timezone: string;
  city: string;
  state: string | null;
  venue_name: string;
  venue_address: string | null;
  venue_business_id?: string | null;
  poster_url: string | null;
  ticket_url: string | null;
  status: "draft" | "published" | "cancelled";
}

interface LocalEventFormModalProps {
  role: "artist" | "business";
  userId: string;
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialEvent?: EditableEventInitialValues | null;
  defaultCity?: string | null;
  defaultState?: string | null;
  defaultVenueName?: string | null;
  defaultVenueAddress?: string | null;
}

function LocalEventFormModalInner({
  role,
  userId,
  onClose,
  onSaved,
  initialEvent,
  defaultCity,
  defaultState,
  defaultVenueName,
  defaultVenueAddress,
}: Omit<LocalEventFormModalProps, "isOpen">) {
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState(initialEvent?.title ?? "");
  const [category, setCategory] = useState<string>(
    initialEvent?.category || LOCAL_EVENT_CATEGORIES[0]
  );
  const [description, setDescription] = useState(initialEvent?.description ?? "");
  const [eventDate, setEventDate] = useState(
    initialEvent?.event_date || getTodayIstYyyyMmDd(7)
  );
  const [startTime, setStartTime] = useState(
    initialEvent?.start_time ? initialEvent.start_time.slice(0, 5) : "19:30"
  );
  const [endTime, setEndTime] = useState(
    initialEvent?.end_time ? initialEvent.end_time.slice(0, 5) : initialEvent ? "" : "22:30"
  );
  const [eventTimezone, setEventTimezone] = useState(
    initialEvent?.event_timezone || "Asia/Kolkata"
  );
  const [city, setCity] = useState(initialEvent?.city ?? defaultCity ?? "");
  const [state, setState] = useState(initialEvent?.state ?? defaultState ?? "");
  const [venueName, setVenueName] = useState(
    initialEvent?.venue_name ?? (role === "business" ? defaultVenueName ?? "" : "")
  );
  const [venueAddress, setVenueAddress] = useState(
    initialEvent?.venue_address ?? (role === "business" ? defaultVenueAddress ?? "" : "")
  );
  const [posterUrl, setPosterUrl] = useState(initialEvent?.poster_url ?? "");
  const [ticketUrl, setTicketUrl] = useState(initialEvent?.ticket_url ?? "");

  // Artist: optional request to link registered venue
  const [requestedVenueId, setRequestedVenueId] = useState<string | null>(
    initialEvent?.venue_business_id ?? null
  );
  const [venueSearchQuery, setVenueSearchQuery] = useState("");
  const [venueSearchResults, setVenueSearchResults] = useState<SearchableVenueForEvent[]>([]);
  const [searchingVenues, setSearchingVenues] = useState(false);

  // Business: optional initial artist invitations when creating event
  const [artistQuery, setArtistQuery] = useState("");
  const [artistResults, setArtistResults] = useState<SearchableArtistForEvent[]>([]);
  const [selectedArtists, setSelectedArtists] = useState<SearchableArtistForEvent[]>([]);
  const [searchingArtists, setSearchingArtists] = useState(false);

  // Poster upload progress
  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || isUploadingPoster || !userId) return;

    setErrorMsg(null);
    setIsUploadingPoster(true);
    setUploadProgress(10);
    setUploadStage("Validating poster image...");

    try {
      const supabase = createClient();
      const res = await uploadEventPosterImage({
        supabase,
        userId,
        file,
        onProgress: (p, s) => {
          setUploadProgress(p);
          setUploadStage(s);
        },
      });
      if (!res.success || !res.publicUrl) {
        setErrorMsg(res.error || "Poster upload failed.");
        return;
      }
      setPosterUrl(res.publicUrl);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Poster upload failed.");
    } finally {
      setIsUploadingPoster(false);
    }
  };

  const handleSearchVenues = async () => {
    setSearchingVenues(true);
    setErrorMsg(null);
    try {
      const res = await searchPublicEventVenuesAction(venueSearchQuery);
      if (res.success && res.data) {
        setVenueSearchResults(res.data);
      } else {
        setErrorMsg(res.error || "Unable to search registered venues.");
      }
    } finally {
      setSearchingVenues(false);
    }
  };

  const handleSearchArtists = async () => {
    setSearchingArtists(true);
    setErrorMsg(null);
    try {
      const res = await searchArtistsForLocalEventAction(artistQuery);
      if (res.success && res.data) {
        setArtistResults(res.data);
      } else {
        setErrorMsg(res.error || "Unable to search published Artists.");
      }
    } finally {
      setSearchingArtists(false);
    }
  };

  const handleSave = (targetStatus: "draft" | "published") => {
    if (isPending || isUploadingPoster) return;
    setErrorMsg(null);

    startTransition(async () => {
      const payload = {
        eventId: initialEvent?.id || null,
        title,
        category,
        description,
        eventDate,
        startTime,
        endTime: endTime.trim() || null,
        eventTimezone,
        city,
        state: state.trim() || null,
        venueName,
        venueAddress: venueAddress.trim() || null,
        posterUrl: posterUrl.trim() || null,
        ticketUrl: ticketUrl.trim() || null,
        status: targetStatus,
      };

      const res =
        role === "business"
          ? await upsertBusinessLocalEventAction({
              ...payload,
              invitedArtistIds:
                !initialEvent && selectedArtists.length > 0
                  ? selectedArtists.map((a) => a.id)
                  : undefined,
            })
          : await upsertArtistLocalEventAction({
              ...payload,
              requestedVenueId,
            });

      if (!res.success) {
        setErrorMsg(res.error || "Could not save Local Event.");
        return;
      }

      onSaved();
      onClose();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-event-modal-title"
    >
      <div className="bg-white rounded-3xl border border-gray-200 max-w-2xl w-full shadow-2xl overflow-hidden my-6 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
          <div>
            <h2
              id="local-event-modal-title"
              className="text-lg font-extrabold text-gray-900"
            >
              {initialEvent ? "Edit Live Event" : "Create Live Event"}
            </h2>
            <p className="text-xs text-gray-500">
              {role === "business"
                ? "Publish a public showcase at your venue on Local Events."
                : "Share an upcoming public live show on Local Events and your profile."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 text-sm font-bold cursor-pointer"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* Title & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Event Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Acoustic Unplugged Friday"
                maxLength={140}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Event Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-900 bg-white focus:border-purple-600 focus:outline-none"
              >
                {LOCAL_EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Event Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the live set, performance style, entry notes, and what guests can expect..."
              maxLength={4000}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
            />
          </div>

          {/* Schedule & Timezone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Start Time <span className="text-rose-500">*</span>
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                End Time
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Timezone
              </label>
              <select
                value={eventTimezone}
                onChange={(e) => setEventTimezone(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-300 text-xs text-gray-900 bg-white focus:border-purple-600 focus:outline-none"
              >
                {LOCAL_EVENT_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Venue & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Venue Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g. The Blue Room Cafe"
                maxLength={160}
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                City <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Mumbai"
                maxLength={100}
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Street Address / Locality (Public)
              </label>
              <input
                type="text"
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="e.g. Bandra West, Linking Road"
                maxLength={300}
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                State (Optional)
              </label>
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="e.g. Maharashtra"
                maxLength={100}
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Artist optional Registered Venue Link Request */}
          {role === "artist" && (
            <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-purple-950">
                  Optional: Request Link to a Registered Venue Page
                </span>
                {requestedVenueId && (
                  <button
                    type="button"
                    onClick={() => setRequestedVenueId(null)}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Unlink Venue
                  </button>
                )}
              </div>
              <p className="text-[11px] text-purple-800 leading-relaxed">
                Venue confirmation required: a registered venue will only link publicly after that venue approves your request from their dashboard.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={venueSearchQuery}
                  onChange={(e) => setVenueSearchQuery(e.target.value)}
                  placeholder="Search opted-in venues by name or city..."
                  className="flex-1 px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs text-gray-900"
                />
                <button
                  type="button"
                  onClick={handleSearchVenues}
                  disabled={searchingVenues}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 disabled:opacity-60 cursor-pointer"
                >
                  {searchingVenues ? "..." : "Find"}
                </button>
              </div>
              {venueSearchResults.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {venueSearchResults.map((v) => {
                    const selected = requestedVenueId === v.business_id;
                    return (
                      <button
                        type="button"
                        key={v.business_id}
                        onClick={() => {
                          setRequestedVenueId(selected ? null : v.business_id);
                          if (!selected) {
                            setVenueName(v.venue_name);
                            if (v.city && !city.trim()) setCity(v.city);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? "bg-purple-700 text-white border-purple-700"
                            : "bg-white text-gray-800 border-purple-200 hover:bg-purple-100"
                        }`}
                      >
                        {selected ? "✓ " : ""}
                        {v.venue_name}
                        {v.city ? ` (${v.city})` : ""}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Business initial Artist lineup invitations (on create) */}
          {role === "business" && !initialEvent && (
            <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200/80 space-y-2.5">
              <span className="text-xs font-bold text-purple-950 block">
                Invite Registered Artists (Optional)
              </span>
              <p className="text-[11px] text-purple-800 leading-relaxed">
                Invited Artists receive an invitation in their dashboard and must confirm participation before appearing on the event or their public profile. You can also manage invitations later.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={artistQuery}
                  onChange={(e) => setArtistQuery(e.target.value)}
                  placeholder="Search published Artists by stage name or city..."
                  className="flex-1 px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs text-gray-900"
                />
                <button
                  type="button"
                  onClick={handleSearchArtists}
                  disabled={searchingArtists}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 disabled:opacity-60 cursor-pointer"
                >
                  {searchingArtists ? "..." : "Search"}
                </button>
              </div>
              {artistResults.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {artistResults.map((a) => {
                    const chosen = selectedArtists.some((s) => s.id === a.id);
                    return (
                      <button
                        type="button"
                        key={a.id}
                        onClick={() => {
                          setSelectedArtists((prev) =>
                            chosen
                              ? prev.filter((item) => item.id !== a.id)
                              : [...prev, a]
                          );
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          chosen
                            ? "bg-purple-700 text-white border-purple-700"
                            : "bg-white text-gray-800 border-purple-200 hover:bg-purple-100"
                        }`}
                      >
                        {chosen ? "✓ " : "+ "}
                        {a.stage_name} ({a.city})
                      </button>
                    );
                  })}
                </div>
              )}
              {selectedArtists.length > 0 && (
                <p className="text-[11px] font-semibold text-emerald-700">
                  Selected to invite: {selectedArtists.map((a) => a.stage_name).join(", ")}
                </p>
              )}
            </div>
          )}

          {/* Poster Upload + URL */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-gray-700">
              Event Poster (JPG, PNG, WebP — Max 5MB) or HTTPS Image URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5 items-start sm:items-center">
              <label
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold shrink-0 cursor-pointer ${
                  isUploadingPoster
                    ? "bg-purple-50 border-purple-200 text-purple-700 cursor-wait"
                    : "bg-white hover:bg-gray-50 border-gray-300 text-gray-700"
                }`}
              >
                {isUploadingPoster
                  ? `Uploading (${uploadProgress}%)...`
                  : "🖼️ Upload Event Poster"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handlePosterUpload}
                  disabled={isUploadingPoster || isPending}
                />
              </label>
              <input
                type="url"
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="https://... (optional poster image link)"
                className="flex-1 w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            {isUploadingPoster && (
              <p className="text-[11px] text-purple-700 font-medium">{uploadStage}</p>
            )}

            {posterUrl.trim() && (
              <div className="relative aspect-[16/9] max-w-xs rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                <SafeOptimizedImage
                  src={posterUrl.trim()}
                  alt="Poster preview"
                  fill
                  sizes="320px"
                  className="object-cover"
                />
              </div>
            )}
          </div>

          {/* Ticket / Booking URL */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Optional Ticket / RSVP Link
            </label>
            <input
              type="url"
              value={ticketUrl}
              onChange={(e) => setTicketUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isPending || isUploadingPoster}
            onClick={() => handleSave("draft")}
            className="px-4 py-2 rounded-xl border border-purple-300 bg-purple-50 hover:bg-purple-100 text-xs font-bold text-purple-800 disabled:opacity-50 cursor-pointer"
          >
            {isPending ? "Saving..." : "Save as Draft"}
          </button>
          <button
            type="button"
            disabled={isPending || isUploadingPoster}
            onClick={() => handleSave("published")}
            className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {isPending ? "Publishing..." : "Publish Event"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LocalEventFormModal(props: LocalEventFormModalProps) {
  if (!props.isOpen) return null;
  return (
    <LocalEventFormModalInner
      key={props.initialEvent?.id ?? `create-${props.role}`}
      role={props.role}
      userId={props.userId}
      onClose={props.onClose}
      onSaved={props.onSaved}
      initialEvent={props.initialEvent}
      defaultCity={props.defaultCity}
      defaultState={props.defaultState}
      defaultVenueName={props.defaultVenueName}
      defaultVenueAddress={props.defaultVenueAddress}
    />
  );
}
