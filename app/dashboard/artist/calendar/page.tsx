import { Suspense } from "react";
import { connection } from "next/server";
import { requireArtist } from "@/lib/auth/artist";
import { getTodayIstDateStr, getMonthDateRange } from "@/lib/calendar/utils";
import { getArtistCalendarEventsAction } from "@/app/actions/calendar";
import { DashboardPanelSkeleton } from "@/app/components/RouteSkeletons";
import ArtistCalendarClient from "./ArtistCalendarClient";

export const instant = false;

async function ArtistCalendarLoader() {
  await connection();
  const todayStr = getTodayIstDateStr();
  const [year, month] = todayStr.split("-").map(Number);
  const { startIso, endIso } = getMonthDateRange(year, month);

  const [, result] = await Promise.all([
    requireArtist("/dashboard/artist/calendar"),
    getArtistCalendarEventsAction({
      start_date: startIso,
      end_date: endIso,
    }),
  ]);

  return (
    <ArtistCalendarClient
      initialTodayStr={todayStr}
      initialYear={year}
      initialMonth={month}
      initialEvents={result.success ? result.data : []}
      initialEventsError={
        result.success ? null : result.error || "Failed to load calendar events."
      }
    />
  );
}

export default function ArtistCalendarPage() {
  return (
    <Suspense fallback={<DashboardPanelSkeleton />}>
      <ArtistCalendarLoader />
    </Suspense>
  );
}
