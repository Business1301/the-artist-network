"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import {
  getMyArtistLocalEventsAction,
  respondLocalEventInvitationAction,
  setMyLocalEventStatusAction,
} from "@/app/actions/localEvents";
import {
  formatLocalEventSchedule,
  isLocalEventUpcomingByInstant,
  type ArtistLocalEventItem,
} from "@/lib/events/types";
import type { EditableEventInitialValues } from "@/app/components/events/LocalEventFormModal";

const LocalEventFormModal = dynamic(
  () => import("@/app/components/events/LocalEventFormModal"),
  { ssr: false }
);

interface ArtistLiveEventsPanelProps {
  artistId: string;
  artistCity?: string | null;
  artistState?: string | null;
  profileStatus?: string | null;
  hasProfileRow: boolean;
}

export default function ArtistLiveEventsPanel({
  artistId,
  artistCity,
  artistState,
  profileStatus,
  hasProfileRow,
}: ArtistLiveEventsPanelProps) {
  const [events, setEvents] = useState<ArtistLocalEventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [subView, setSubView] = useState<"upcoming" | "past">("upcoming");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] =
    useState<EditableEventInitialValues | null>(null);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);

  const reqSeqRef = useRef(0);
  const isSuspendedOrRejected =
    profileStatus === "suspended" || profileStatus === "rejected";

  const loadEvents = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setIsLoading(true);
    setLoadError(null);

    try {
      const res = await getMyArtistLocalEventsAction();
      if (seq !== reqSeqRef.current) return;
      if (!res.success || !res.data) {
        setLoadError(res.error || "Unable to load your Live Events.");
        return;
      }
      setEvents(res.data);
    } catch {
      if (seq !== reqSeqRef.current) return;
      setLoadError("Network issue loading Live Events. Click Retry.");
    } finally {
      if (seq === reqSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const seq = ++reqSeqRef.current;

    void getMyArtistLocalEventsAction()
      .then((res) => {
        if (!active || seq !== reqSeqRef.current) return;
        if (!res.success || !res.data) {
          setLoadError(res.error || "Unable to load your Live Events.");
          return;
        }
        setEvents(res.data);
      })
      .catch(() => {
        if (!active || seq !== reqSeqRef.current) return;
        setLoadError("Network issue loading Live Events. Click Retry.");
      })
      .finally(() => {
        if (active && seq === reqSeqRef.current) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleStatusChange = async (
    eventId: string,
    nextStatus: "draft" | "published" | "cancelled"
  ) => {
    setBusyEventId(eventId);
    setStatusMessage(null);
    try {
      const res = await setMyLocalEventStatusAction(eventId, nextStatus);
      if (!res.success) {
        setStatusMessage({
          type: "error",
          text: res.error || "Failed to update event status.",
        });
        return;
      }
      setStatusMessage({
        type: "success",
        text:
          nextStatus === "published"
            ? "Event published to Local Events."
            : nextStatus === "cancelled"
            ? "Event cancelled and hidden from public listings."
            : "Event moved to drafts.",
      });
      await loadEvents();
    } finally {
      setBusyEventId(null);
    }
  };

  const handleInvitationResponse = async (
    eventId: string,
    decision: "confirmed" | "declined"
  ) => {
    setBusyEventId(eventId);
    setStatusMessage(null);
    try {
      const res = await respondLocalEventInvitationAction(eventId, decision);
      if (!res.success) {
        setStatusMessage({
          type: "error",
          text: res.error || "Could not update invitation response.",
        });
        return;
      }
      setStatusMessage({
        type: "success",
        text:
          decision === "confirmed"
            ? "Participation confirmed! This event now displays under your profile's Upcoming Performances."
            : "Event invitation declined.",
      });
      await loadEvents();
    } finally {
      setBusyEventId(null);
    }
  };

  const venueInvitations = events.filter(
    (e) => !e.is_organizer && e.moderation_status === "active" && e.status !== "cancelled"
  );
  const myCreatedEvents = events.filter((e) => e.is_organizer);

  const visibleCreatedEvents = myCreatedEvents.filter((e) => {
    const up = isLocalEventUpcomingByInstant(e.starts_at, e.ends_at);
    return subView === "upcoming" ? up : !up;
  });

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-gray-900">
            My Live Events &amp; Performances
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Publish public performances for Local Events, and confirm venue invitations so shows appear on your Artist profile. Separate from your private Artist Calendar.
          </p>
        </div>

        <button
          type="button"
          disabled={!hasProfileRow || isSuspendedOrRejected}
          onClick={() => {
            setEditingEvent(null);
            setModalOpen(true);
          }}
          className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-gray-200 disabled:text-gray-500 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
        >
          + Create Live Event
        </button>
      </div>

      {!hasProfileRow && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
          Complete and save your basic Artist Profile draft first to unlock creating public Live Events.
        </div>
      )}

      {isSuspendedOrRejected && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
          Event creation and publishing are disabled while your Artist profile is {profileStatus}.
        </div>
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
          Loading your live events...
        </div>
      ) : loadError ? (
        <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-3">
          <p className="text-xs font-semibold text-rose-700">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadEvents()}
            className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Section A: Venue Invitations Requiring / Showing Participation */}
          {venueInvitations.length > 0 && (
            <section className="bg-white rounded-3xl border border-purple-200 p-6 shadow-sm space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-gray-900">
                  Venue Event Invitations ({venueInvitations.length})
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Venues listed you as a performer. Confirm your participation to display this canonical event on your Artist profile.
                </p>
              </div>

              <div className="space-y-3">
                {venueInvitations.map((inv) => {
                  const busy = busyEventId === inv.id;
                  return (
                    <div
                      key={inv.id}
                      className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-gray-900">
                            {inv.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              inv.association_status === "confirmed"
                                ? "bg-emerald-100 text-emerald-800"
                                : inv.association_status === "declined"
                                ? "bg-gray-200 text-gray-700"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {inv.association_status}
                          </span>
                        </div>
                        <p className="text-xs text-purple-700 font-semibold">
                          {formatLocalEventSchedule(inv)}
                        </p>
                        <p className="text-xs text-gray-600">
                          Venue: <strong>{inv.venue_name}</strong> ({inv.city})
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {inv.status === "published" && (
                          <Link
                            href={`/local-events/${inv.slug}`}
                            target="_blank"
                            className="px-3 py-1.5 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            View Event ↗
                          </Link>
                        )}
                        {inv.association_status !== "confirmed" && (
                          <button
                            type="button"
                            disabled={busy || isSuspendedOrRejected}
                            onClick={() =>
                              void handleInvitationResponse(inv.id, "confirmed")
                            }
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            Confirm Participation
                          </button>
                        )}
                        {inv.association_status !== "declined" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleInvitationResponse(inv.id, "declined")
                            }
                            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            Decline
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Section B: Artist's Own Events (Upcoming / Past toggle) */}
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
                  Upcoming Events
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
                  Past Events
                </button>
              </div>

              <span className="text-xs text-gray-500 font-semibold">
                {visibleCreatedEvents.length} {subView} event
                {visibleCreatedEvents.length === 1 ? "" : "s"}
              </span>
            </div>

            {visibleCreatedEvents.length === 0 ? (
              <div className="py-10 px-4 border border-dashed border-gray-200 rounded-2xl text-center">
                <p className="text-sm font-bold text-gray-800">
                  No {subView} live events posted yet.
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Create an event to announce upcoming gigs on the Local Events board and your Artist profile.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleCreatedEvents.map((ev) => {
                  const busy = busyEventId === ev.id;
                  return (
                    <div
                      key={ev.id}
                      className="p-4 sm:p-5 rounded-2xl border border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-purple-200 transition-colors"
                    >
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
                              🎤
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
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
                            {ev.venue_business_id && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  ev.venue_link_status === "confirmed"
                                    ? "bg-purple-100 text-purple-800"
                                    : ev.venue_link_status === "declined"
                                    ? "bg-rose-50 text-rose-700"
                                    : "bg-amber-50 text-amber-800"
                                }`}
                              >
                                {ev.venue_link_status === "confirmed"
                                  ? "✓ Venue Confirmed"
                                  : ev.venue_link_status === "declined"
                                  ? "Venue Link Declined"
                                  : "Pending Venue Confirmation"}
                              </span>
                            )}
                          </div>

                          <p className="text-xs font-semibold text-purple-700">
                            {formatLocalEventSchedule(ev)}
                          </p>
                          <p className="text-xs text-gray-600">
                            {ev.venue_name} • {ev.city} • {ev.category}
                          </p>
                          {ev.moderation_status === "removed" &&
                            ev.moderation_reason && (
                              <p className="text-[11px] text-rose-700 font-medium">
                                Admin note: {ev.moderation_reason}
                              </p>
                            )}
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
                              disabled={busy || isSuspendedOrRejected}
                              onClick={() => {
                                setEditingEvent(ev);
                                setModalOpen(true);
                              }}
                              className="px-3 py-1.5 rounded-xl border border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100 text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              Edit
                            </button>

                            {ev.status === "draft" && (
                              <button
                                type="button"
                                disabled={busy || isSuspendedOrRejected}
                                onClick={() =>
                                  void handleStatusChange(ev.id, "published")
                                }
                                className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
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
                                className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold disabled:opacity-50 cursor-pointer"
                              >
                                Cancel Event
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <LocalEventFormModal
        role="artist"
        userId={artistId}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setStatusMessage({
            type: "success",
            text: editingEvent
              ? "Live event updated successfully."
              : "Live event saved successfully.",
          });
          void loadEvents();
        }}
        initialEvent={editingEvent}
        defaultCity={artistCity}
        defaultState={artistState}
      />
    </div>
  );
}
