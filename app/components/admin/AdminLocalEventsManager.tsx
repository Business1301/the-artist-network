"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  adminModerateLocalEventAction,
  getAdminLocalEventsAction,
} from "@/app/actions/adminEvents";
import {
  formatLocalEventSchedule,
  type AdminLocalEventItem,
} from "@/lib/events/types";

interface AdminLocalEventsManagerProps {
  initialEvents: AdminLocalEventItem[];
}

export default function AdminLocalEventsManager({
  initialEvents,
}: AdminLocalEventsManagerProps) {
  const [events, setEvents] = useState<AdminLocalEventItem[]>(initialEvents);
  const [modFilter, setModFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isPending, startTransition] = useTransition();

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [reasonInput, setReasonInput] = useState("");
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const refreshEvents = (nextMod = modFilter, nextStatus = statusFilter) => {
    startTransition(async () => {
      try {
        const rows = await getAdminLocalEventsAction(nextMod, nextStatus);
        setEvents(rows);
      } catch (err: unknown) {
        setBanner({
          type: "error",
          text: err instanceof Error ? err.message : "Failed to refresh events.",
        });
      }
    });
  };

  const handleModerate = (
    event: AdminLocalEventItem,
    action: "remove_event" | "restore_event"
  ) => {
    setBanner(null);
    startTransition(async () => {
      const res = await adminModerateLocalEventAction({
        eventId: event.id,
        action,
        reason: reasonInput,
        eventSlug: event.slug,
      });

      if (!res.success) {
        setBanner({ type: "error", text: res.message });
        return;
      }

      setBanner({ type: "success", text: res.message });
      setSelectedEventId(null);
      setReasonInput("");
      const updated = await getAdminLocalEventsAction(modFilter, statusFilter);
      setEvents(updated);
    });
  };

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold border ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={modFilter}
            onChange={(e) => {
              setModFilter(e.target.value);
              refreshEvents(e.target.value, statusFilter);
            }}
            className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold bg-white"
          >
            <option value="all">Moderation: All</option>
            <option value="active">Moderation: Active</option>
            <option value="removed">Moderation: Removed</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              refreshEvents(modFilter, e.target.value);
            }}
            className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold bg-white"
          >
            <option value="all">Status: All</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <span className="text-xs font-semibold text-gray-500">
          {events.length} event{events.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Event Moderation List */}
      {events.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-10 text-center text-xs text-gray-500">
          No Local Events found matching current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => {
            const moderating = selectedEventId === ev.id;
            return (
              <div
                key={ev.id}
                className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-gray-900">
                        {ev.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-gray-100 text-gray-700">
                        {ev.organizer_role}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          ev.status === "published"
                            ? "bg-emerald-100 text-emerald-800"
                            : ev.status === "cancelled"
                            ? "bg-zinc-200 text-zinc-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {ev.status}
                      </span>
                      {ev.moderation_status === "removed" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-100 text-rose-800">
                          Removed
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-purple-700">
                      {formatLocalEventSchedule(ev)}
                    </p>
                    <p className="text-xs text-gray-600">
                      Organizer: <strong>{ev.organizer_name}</strong> • Venue:{" "}
                      <strong>{ev.venue_name}</strong> ({ev.city})
                    </p>
                    {ev.moderation_reason && (
                      <p className="text-[11px] text-rose-700">
                        Last moderation reason: {ev.moderation_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ev.status === "published" &&
                      ev.moderation_status === "active" && (
                        <Link
                          href={`/local-events/${ev.slug}`}
                          target="_blank"
                          className="px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          View Public ↗
                        </Link>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEventId(moderating ? null : ev.id);
                        setReasonInput("");
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        ev.moderation_status === "active"
                          ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                          : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {ev.moderation_status === "active"
                        ? "Remove Event"
                        : "Restore Event"}
                    </button>
                  </div>
                </div>

                {moderating && (
                  <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
                    <label className="block text-xs font-bold text-gray-800">
                      Mandatory Moderation Reason (recorded immutably in audit log)
                    </label>
                    <input
                      type="text"
                      value={reasonInput}
                      onChange={(e) => setReasonInput(e.target.value)}
                      placeholder="e.g. Spam duplicate listing / unauthorized false event claim..."
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs text-gray-900"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedEventId(null)}
                        className="px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-semibold text-gray-600"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          handleModerate(
                            ev,
                            ev.moderation_status === "active"
                              ? "remove_event"
                              : "restore_event"
                          )
                        }
                        className={`px-4 py-1.5 rounded-xl text-white text-xs font-bold cursor-pointer ${
                          ev.moderation_status === "active"
                            ? "bg-rose-600 hover:bg-rose-700"
                            : "bg-emerald-600 hover:bg-emerald-700"
                        }`}
                      >
                        {isPending
                          ? "Applying..."
                          : ev.moderation_status === "active"
                          ? "Confirm Removal"
                          : "Confirm Restoration"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
