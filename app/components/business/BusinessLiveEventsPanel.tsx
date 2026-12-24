"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import {
  manageBusinessEventArtistInviteAction,
  respondLocalEventVenueLinkAction,
  searchArtistsForLocalEventAction,
  setMyLocalEventStatusAction,
  updateMyEventVenueSettingsAction,
} from "@/app/actions/localEvents";
import {
  formatLocalEventSchedule,
  isLocalEventUpcomingByInstant,
  type BusinessEventVenueSettings,
  type BusinessLocalEventItem,
  type SearchableArtistForEvent,
} from "@/lib/events/types";
import type { BusinessOwnProfile } from "@/lib/gigs/types";
import type { EditableEventInitialValues } from "@/app/components/events/LocalEventFormModal";

const LocalEventFormModal = dynamic(
  () => import("@/app/components/events/LocalEventFormModal"),
  { ssr: false }
);

interface BusinessLiveEventsPanelProps {
  profile: BusinessOwnProfile | null;
  events: BusinessLocalEventItem[];
  venueSettings: BusinessEventVenueSettings;
  isLoading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onRefresh: () => Promise<void> | void;
}

export default function BusinessLiveEventsPanel({
  profile,
  events,
  venueSettings,
  isLoading,
  loadError,
  onRetry,
  onRefresh,
}: BusinessLiveEventsPanelProps) {
  const [subView, setSubView] = useState<"upcoming" | "past">("upcoming");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] =
    useState<EditableEventInitialValues | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Venue settings inline editor
  const [showSettings, setShowSettings] = useState(false);
  const [allowArtistReq, setAllowArtistReq] = useState(
    venueSettings.allow_artist_venue_requests
  );
  const [publicTagline, setPublicTagline] = useState(
    venueSettings.public_venue_tagline || ""
  );
  const [publicAddress, setPublicAddress] = useState(
    venueSettings.public_venue_address || ""
  );

  // Inline artist invitation picker per event
  const [inviteOpenEventId, setInviteOpenEventId] = useState<string | null>(
    null
  );
  const [artistQuery, setArtistQuery] = useState("");
  const [artistResults, setArtistResults] = useState<
    SearchableArtistForEvent[]
  >([]);
  const [searchingArtists, setSearchingArtists] = useState(false);

  const isSuspended = profile?.account_status === "suspended";

  const handleStatusChange = async (
    eventId: string,
    nextStatus: "draft" | "published" | "cancelled"
  ) => {
    setBusyKey(eventId);
    setStatusMessage(null);
    try {
      const res = await setMyLocalEventStatusAction(eventId, nextStatus);
      if (!res.success) {
        setStatusMessage({
          type: "error",
          text: res.error || "Unable to update event status.",
        });
        return;
      }
      setStatusMessage({
        type: "success",
        text:
          nextStatus === "published"
            ? "Venue event published to Local Events."
            : nextStatus === "cancelled"
            ? "Event cancelled and removed from public listings."
            : "Event moved to drafts.",
      });
      await onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleVenueLinkDecision = async (
    eventId: string,
    decision: "confirmed" | "declined"
  ) => {
    setBusyKey(eventId);
    setStatusMessage(null);
    try {
      const res = await respondLocalEventVenueLinkAction(eventId, decision);
      if (!res.success) {
        setStatusMessage({
          type: "error",
          text: res.error || "Unable to update venue link.",
        });
        return;
      }
      setStatusMessage({
        type: "success",
        text:
          decision === "confirmed"
            ? "Venue association confirmed! Event will display on your public venue page when published."
            : "Venue link request declined.",
      });
      await onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveVenueSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey("settings");
    setStatusMessage(null);
    try {
      const res = await updateMyEventVenueSettingsAction({
        allowArtistVenueRequests: allowArtistReq,
        publicVenueTagline: publicTagline.trim() || null,
        publicVenueAddress: publicAddress.trim() || null,
      });
      if (!res.success) {
        setStatusMessage({
          type: "error",
          text: res.error || "Failed to update venue settings.",
        });
        return;
      }
      setStatusMessage({
        type: "success",
        text: "Public event venue settings saved.",
      });
      setShowSettings(false);
      await onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSearchArtists = async () => {
    setSearchingArtists(true);
    try {
      const res = await searchArtistsForLocalEventAction(artistQuery);
      if (res.success && res.data) {
        setArtistResults(res.data);
      } else {
        setStatusMessage({
          type: "error",
          text: res.error || "Could not search Artists.",
        });
      }
    } finally {
      setSearchingArtists(false);
    }
  };

  const handleInviteOrRemoveArtist = async (
    eventId: string,
    artistId: string,
    action: "invite" | "remove"
  ) => {
    setBusyKey(`${eventId}-${artistId}`);
    setStatusMessage(null);
    try {
      const res = await manageBusinessEventArtistInviteAction({
        eventId,
        artistId,
        action,
      });
      if (!res.success) {
        setStatusMessage({
          type: "error",
          text: res.error || "Unable to update Artist lineup.",
        });
        return;
      }
      setStatusMessage({
        type: "success",
        text:
          action === "invite"
            ? "Artist invited! They must confirm participation before appearing publicly."
            : "Artist removed from event lineup.",
      });
      await onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const ownEvents = events.filter((e) => e.is_organizer);
  const venueRequests = events.filter(
    (e) => !e.is_organizer && e.moderation_status === "active"
  );
  const visibleOwnEvents = ownEvents.filter((e) => {
    const up = isLocalEventUpcomingByInstant(e.starts_at, e.ends_at);
    return subView === "upcoming" ? up : !up;
  });

  const hasPublishedVenueEvent = ownEvents.some(
    (e) => e.status === "published" && e.moderation_status === "active"
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-gray-900">
            Manage Live Events
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Publish public shows hosted at your venue, upload posters, and invite registered Artists. Separate from private Business Gig hiring briefs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {profile?.slug && hasPublishedVenueEvent && (
            <Link
              href={`/local-events/venues/${profile.slug}`}
              target="_blank"
              className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800"
            >
              Public Venue Page ↗
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              setAllowArtistReq(venueSettings.allow_artist_venue_requests);
              setPublicTagline(venueSettings.public_venue_tagline || "");
              setPublicAddress(venueSettings.public_venue_address || "");
              setShowSettings((prev) => !prev);
            }}
            className="px-3.5 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-xs font-bold text-purple-800 cursor-pointer"
          >
            Venue Page Settings
          </button>
          <button
            type="button"
            disabled={!profile || isSuspended}
            onClick={() => {
              setEditingEvent(null);
              setModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-gray-200 disabled:text-gray-500 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            + Create Venue Event
          </button>
        </div>
      </div>

      {/* Venue Event Settings Drawer */}
      {showSettings && (
        <form
          onSubmit={handleSaveVenueSettings}
          className="bg-white rounded-3xl border border-purple-200 p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-gray-900">
              Public Event Venue Settings
            </h3>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="text-xs font-semibold text-gray-500 hover:text-gray-800"
            >
              Close
            </button>
          </div>
          <p className="text-[11px] text-gray-500">
            These fields control only your public event-facing venue page. Your Business Directory visibility setting and private contact details remain unchanged.
          </p>

          <label className="flex items-start gap-2.5 text-xs text-gray-800 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={allowArtistReq}
              onChange={(e) => setAllowArtistReq(e.target.checked)}
              className="mt-0.5 rounded border-gray-300 text-purple-600"
            />
            <span>
              Allow Artists creating Local Events to request linking my venue (you still approve or decline each event before it appears on your venue page).
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Public Venue Tagline (Optional)
              </label>
              <input
                type="text"
                value={publicTagline}
                onChange={(e) => setPublicTagline(e.target.value)}
                maxLength={240}
                placeholder="e.g. Live jazz, acoustic & cocktail nights every weekend"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs text-gray-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Public Street Address (Optional)
              </label>
              <input
                type="text"
                value={publicAddress}
                onChange={(e) => setPublicAddress(e.target.value)}
                maxLength={300}
                placeholder="e.g. 14th Road, Bandra West"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs text-gray-900"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyKey === "settings"}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {busyKey === "settings" ? "Saving..." : "Save Venue Settings"}
            </button>
          </div>
        </form>
      )}

      {statusMessage && (
        <div
          role="status"
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center justify-between ${
            statusMessage.type === "success"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : "bg-rose-50 border border-rose-200 text-rose-800"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="ml-3 text-gray-400 hover:text-gray-700 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-3xl border border-gray-200 p-10 text-center text-xs text-gray-500">
          Loading venue events...
        </div>
      ) : loadError ? (
        <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-xs font-semibold text-rose-700">{loadError}</p>
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Artist-Submitted Venue Link Requests */}
          {venueRequests.length > 0 && (
            <section className="bg-white rounded-3xl border border-amber-200 p-6 shadow-sm space-y-3">
              <div>
                <h3 className="text-sm font-extrabold text-gray-900">
                  Artist Venue Link Requests ({venueRequests.length})
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Artists listed your venue for these events. Confirm only if the event is genuinely hosted at your venue.
                </p>
              </div>
              {venueRequests.map((reqEv) => (
                <div
                  key={reqEv.id}
                  className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-gray-900">
                        {reqEv.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-900">
                        Venue Link: {reqEv.venue_link_status}
                      </span>
                    </div>
                    <p className="text-xs text-purple-700 font-semibold mt-0.5">
                      {formatLocalEventSchedule(reqEv)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {reqEv.venue_link_status !== "confirmed" && (
                      <button
                        type="button"
                        disabled={busyKey === reqEv.id || isSuspended}
                        onClick={() =>
                          void handleVenueLinkDecision(reqEv.id, "confirmed")
                        }
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Approve Venue Link
                      </button>
                    )}
                    {reqEv.venue_link_status !== "declined" && (
                      <button
                        type="button"
                        disabled={busyKey === reqEv.id}
                        onClick={() =>
                          void handleVenueLinkDecision(reqEv.id, "declined")
                        }
                        className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Business's Own Hosted Events */}
          <section className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-gray-100 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setSubView("upcoming")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    subView === "upcoming"
                      ? "bg-white text-purple-700 shadow-2xs"
                      : "text-gray-600"
                  }`}
                >
                  Upcoming Venue Events
                </button>
                <button
                  type="button"
                  onClick={() => setSubView("past")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    subView === "past"
                      ? "bg-white text-purple-700 shadow-2xs"
                      : "text-gray-600"
                  }`}
                >
                  Past Venue Events
                </button>
              </div>
              <span className="text-xs text-gray-500 font-semibold">
                {visibleOwnEvents.length} {subView} event
                {visibleOwnEvents.length === 1 ? "" : "s"}
              </span>
            </div>

            {visibleOwnEvents.length === 0 ? (
              <div className="py-10 px-4 border border-dashed border-gray-200 rounded-2xl text-center">
                <p className="text-sm font-bold text-gray-800">
                  No {subView} venue events yet.
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Click &ldquo;+ Create Venue Event&rdquo; to publish an upcoming live show at your venue.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleOwnEvents.map((ev) => {
                  const busy = busyKey === ev.id;
                  const inviteOpen = inviteOpenEventId === ev.id;

                  return (
                    <div
                      key={ev.id}
                      className="p-4 sm:p-5 rounded-2xl border border-gray-200 space-y-4"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-start gap-4 min-w-0">
                          <div className="w-24 h-16 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden shrink-0 relative">
                            {ev.poster_url ? (
                              <SafeOptimizedImage
                                src={ev.poster_url}
                                alt={ev.title}
                                fill
                                sizes="96px"
                                className="object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-lg bg-purple-50 text-purple-600">
                                🏢
                              </div>
                            )}
                          </div>

                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-extrabold text-gray-900">
                                {ev.title}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  ev.moderation_status === "removed"
                                    ? "bg-rose-100 text-rose-800"
                                    : ev.status === "published"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : ev.status === "cancelled"
                                    ? "bg-gray-200 text-gray-700"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {ev.moderation_status === "removed"
                                  ? "Removed by Admin"
                                  : ev.status}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-purple-700">
                              {formatLocalEventSchedule(ev)}
                            </p>
                            <p className="text-xs text-gray-600">
                              {ev.venue_name} • {ev.city} • {ev.category}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {ev.status === "published" &&
                            ev.moderation_status === "active" && (
                              <Link
                                href={`/local-events/${ev.slug}`}
                                target="_blank"
                                className="px-3 py-1.5 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                              >
                                Public Page ↗
                              </Link>
                            )}

                          {ev.moderation_status === "active" && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setInviteOpenEventId(
                                    inviteOpen ? null : ev.id
                                  );
                                  setArtistResults([]);
                                  setArtistQuery("");
                                }}
                                className="px-3 py-1.5 rounded-xl border border-purple-200 bg-white hover:bg-purple-50 text-purple-700 text-xs font-bold cursor-pointer"
                              >
                                {inviteOpen ? "Close Lineup" : "Invite Artists"}
                              </button>
                              <button
                                type="button"
                                disabled={busy || isSuspended}
                                onClick={() => {
                                  setEditingEvent(ev);
                                  setModalOpen(true);
                                }}
                                className="px-3 py-1.5 rounded-xl border border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100 text-xs font-bold cursor-pointer"
                              >
                                Edit
                              </button>
                              {ev.status === "draft" && (
                                <button
                                  type="button"
                                  disabled={busy || isSuspended}
                                  onClick={() =>
                                    void handleStatusChange(ev.id, "published")
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  Publish
                                </button>
                              )}
                              {ev.status === "published" && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleStatusChange(ev.id, "cancelled")
                                  }
                                  className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                                >
                                  Cancel Event
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Associated / Invited Artists Chips */}
                      {ev.artists.length > 0 && (
                        <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold text-gray-500">
                            Lineup:
                          </span>
                          {ev.artists.map((a) => (
                            <span
                              key={a.artist_id}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                a.association_status === "confirmed"
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : a.association_status === "declined"
                                  ? "bg-gray-100 text-gray-600 border-gray-200"
                                  : "bg-amber-50 text-amber-900 border-amber-200"
                              }`}
                            >
                              <span>{a.stage_name}</span>
                              <span className="text-[10px] uppercase font-bold">
                                ({a.association_status})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleInviteOrRemoveArtist(
                                    ev.id,
                                    a.artist_id,
                                    "remove"
                                  )
                                }
                                disabled={
                                  busyKey === `${ev.id}-${a.artist_id}`
                                }
                                className="ml-0.5 text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                                title="Remove Artist from event"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Inline Artist Invitation Drawer */}
                      {inviteOpen && (
                        <div className="p-3.5 rounded-2xl bg-purple-50/50 border border-purple-200/80 space-y-2.5">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={artistQuery}
                              onChange={(e) => setArtistQuery(e.target.value)}
                              placeholder="Search published Artists by name or city..."
                              className="flex-1 px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs text-gray-900"
                            />
                            <button
                              type="button"
                              onClick={handleSearchArtists}
                              disabled={searchingArtists}
                              className="px-3.5 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 cursor-pointer"
                            >
                              {searchingArtists ? "..." : "Search"}
                            </button>
                          </div>

                          {artistResults.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {artistResults.map((a) => {
                                const alreadyLinked = ev.artists.some(
                                  (existing) => existing.artist_id === a.id
                                );
                                return (
                                  <button
                                    key={a.id}
                                    type="button"
                                    disabled={
                                      alreadyLinked ||
                                      busyKey === `${ev.id}-${a.id}`
                                    }
                                    onClick={() =>
                                      void handleInviteOrRemoveArtist(
                                        ev.id,
                                        a.id,
                                        "invite"
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                      alreadyLinked
                                        ? "bg-gray-100 text-gray-400 border-gray-200 cursor-default"
                                        : "bg-white text-purple-800 border-purple-200 hover:bg-purple-100"
                                    }`}
                                  >
                                    {alreadyLinked ? "✓ " : "+ Invite "}
                                    {a.stage_name} ({a.city})
                                  </button>
                                );
                              })}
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
        </>
      )}

      {profile && (
        <LocalEventFormModal
          role="business"
          userId={profile.id}
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setStatusMessage({
              type: "success",
              text: editingEvent
                ? "Venue event updated."
                : "Venue event saved.",
            });
            void onRefresh();
          }}
          initialEvent={editingEvent}
          defaultCity={profile.city}
          defaultState={profile.state}
          defaultVenueName={profile.business_name}
          defaultVenueAddress={
            venueSettings.public_venue_address || profile.public_locality
          }
        />
      )}
    </div>
  );
}
