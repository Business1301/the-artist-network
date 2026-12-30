"use client";

import Link from "next/link";
import {
  type ArtistVisibleGig,
  type GigApplicationStatus,
  formatDeadlineIst,
  formatEventDateIst,
  formatGigBudgetInr,
  formatTime12h,
} from "@/lib/gigs/types";
import BusinessTrustBadges from "@/app/components/business/BusinessTrustBadges";

const APP_BADGE: Record<GigApplicationStatus, { label: string; cls: string }> = {
  submitted: {
    label: "Applied · Submitted",
    cls: "bg-blue-50 text-blue-700 border-blue-200",
  },
  shortlisted: {
    label: "Shortlisted",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  rejected: {
    label: "Not Selected",
    cls: "bg-gray-100 text-gray-600 border-gray-200",
  },
  withdrawn: {
    label: "Withdrawn",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
};

interface BusinessGigCardProps {
  gig: ArtistVisibleGig;
  onApply: (gig: ArtistVisibleGig) => void;
}

/**
 * Shared live Business Gig card used on both `/opportunities` and `/opportunities/business-gigs`.
 */
export default function BusinessGigCard({ gig, onApply }: BusinessGigCardProps) {
  const appBadge = gig.my_application_status
    ? APP_BADGE[gig.my_application_status]
    : null;
  const hasExistingApplication = Boolean(gig.my_application_id);

  return (
    <article className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs hover:shadow-md hover:border-purple-200 transition-all flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
            {gig.artist_category}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <BusinessTrustBadges
              isVerified={gig.business_verified}
              isPartner={gig.business_partnered}
              compact
            />
            {appBadge && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${appBadge.cls}`}
              >
                {appBadge.label}
              </span>
            )}
          </div>
        </div>

        <div>
          <Link
            href={`/opportunities/business-gigs/${gig.id}`}
            className="text-lg font-extrabold text-gray-900 hover:text-purple-700 transition-colors leading-snug block"
          >
            {gig.title}
          </Link>
          <p className="text-xs text-gray-500 mt-1">
            Hosted by{" "}
            {gig.business_slug ? (
              <Link
                href={`/opportunities/businesses/${gig.business_slug}`}
                className="font-bold text-gray-800 hover:text-purple-700 hover:underline"
              >
                {gig.business_name}
              </Link>
            ) : (
              <strong className="text-gray-700">{gig.business_name}</strong>
            )}
            {" · "}
            {gig.venue_location}, {gig.city}
          </p>
        </div>

        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed line-clamp-3">
          {gig.description}
        </p>

        <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-100 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-gray-500">Event Date &amp; Time</span>
            <span className="font-semibold text-gray-900">
              {formatEventDateIst(gig.event_date)} · {formatTime12h(gig.event_start_time)}
              {gig.event_end_time ? ` – ${formatTime12h(gig.event_end_time)}` : ""}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-1.5">
            <span className="text-gray-500">Compensation</span>
            <span className="font-bold text-emerald-700">
              {formatGigBudgetInr(gig.compensation_type, gig.budget_min, gig.budget_max)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-1.5">
            <span className="text-gray-500">Apply Before</span>
            <span className="font-medium text-gray-800">
              {formatDeadlineIst(gig.application_deadline)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 pt-1">
        {hasExistingApplication ? (
          <Link
            href={`/opportunities/business-gigs/${gig.id}`}
            className={`flex-1 text-center py-2.5 px-4 rounded-xl border font-bold text-xs transition-colors ${
              gig.my_application_status === "withdrawn"
                ? "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200"
                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
            }`}
          >
            {gig.my_application_status === "withdrawn"
              ? "Application Withdrawn · Details →"
              : "View Application Status →"}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onApply(gig)}
            className="flex-1 py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
          >
            Apply Now
          </button>
        )}
        <Link
          href={`/opportunities/business-gigs/${gig.id}`}
          className="py-2.5 px-4 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold text-xs transition-colors"
        >
          Details
        </Link>
      </div>
    </article>
  );
}
