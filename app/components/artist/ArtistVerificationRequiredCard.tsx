"use client";

import Link from "next/link";

interface ArtistVerificationRequiredCardProps {
  profileStatus?: string | null;
  isVerified?: boolean;
  compact?: boolean;
  showPreserveApplicationsNote?: boolean;
}

function getStatusBadgeInfo(
  profileStatus: string | null | undefined,
  isVerified: boolean | undefined
): { label: string; badgeClass: string; guidance: string } {
  if (profileStatus === "suspended") {
    return {
      label: "Status: Profile Suspended",
      badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
      guidance:
        "Your artist profile is currently suspended. Business Directory, Business Gigs, and gig applications are unavailable while suspended.",
    };
  }
  if (profileStatus === "rejected") {
    return {
      label: "Status: Changes Needed",
      badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
      guidance:
        "Update and publish your Artist Profile before platform administration can review your profile for verification.",
    };
  }
  if (profileStatus === "published" && !isVerified) {
    return {
      label: "Status: Published · Not Yet Verified",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
      guidance:
        "Your Artist Profile is published on the public directory, but administrative verification is required before Business discovery and gig applications unlock. Platform verification is reviewed and granted by the Platform Owner.",
    };
  }
  if (profileStatus === "draft" || profileStatus === "pending_review") {
    return {
      label:
        profileStatus === "pending_review"
          ? "Status: Profile Not Published (In Review)"
          : "Status: Draft Profile (Not Published)",
      badgeClass: "bg-gray-100 text-gray-800 border-gray-200",
      guidance:
        "Self-publishing alone does not grant verification. Complete and publish your Artist Profile, and wait for Platform Owner verification to unlock Business opportunities.",
    };
  }
  return {
    label: "Status: Profile Not Created",
    badgeClass: "bg-gray-100 text-gray-800 border-gray-200",
    guidance:
      "Create and publish your Artist Profile first. Only profiles published and verified by platform administration can discover Businesses and apply to Business Gigs.",
  };
}

export default function ArtistVerificationRequiredCard({
  profileStatus = null,
  isVerified = false,
  compact = false,
  showPreserveApplicationsNote = false,
}: ArtistVerificationRequiredCardProps) {
  const statusInfo = getStatusBadgeInfo(profileStatus, isVerified);
  const isSuspended = profileStatus === "suspended";

  return (
    <section
      className={
        compact
          ? "rounded-2xl bg-amber-50/60 border border-amber-200 p-5 space-y-3"
          : "max-w-2xl mx-auto bg-white rounded-3xl border border-amber-200 p-8 sm:p-10 text-center shadow-sm space-y-5"
      }
    >
      {!compact && (
        <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto text-2xl">
          🛡️
        </div>
      )}

      <div className={compact ? "space-y-1.5" : "space-y-2.5"}>
        <div className={compact ? "flex flex-wrap items-center gap-2" : "flex flex-col items-center gap-2"}>
          <span
            className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold border ${statusInfo.badgeClass}`}
          >
            {statusInfo.label}
          </span>
          <h2
            className={
              compact
                ? "text-sm sm:text-base font-extrabold text-gray-900"
                : "text-xl sm:text-2xl font-extrabold text-gray-900"
            }
          >
            Artist Verification Required
          </h2>
        </div>

        <p
          className={
            compact
              ? "text-xs text-gray-800 font-semibold leading-relaxed"
              : "text-xs sm:text-sm text-gray-800 font-semibold max-w-lg mx-auto leading-relaxed"
          }
        >
          Only verified Artists can access Business opportunities and discover Businesses on The Artist Network.
        </p>

        <p
          className={
            compact
              ? "text-[11px] text-gray-600 leading-relaxed"
              : "text-xs text-gray-500 max-w-lg mx-auto leading-relaxed"
          }
        >
          {statusInfo.guidance}
        </p>

        {showPreserveApplicationsNote && (
          <p
            className={
              compact
                ? "text-[11px] text-gray-600 bg-white/80 border border-amber-200/80 rounded-xl px-3 py-2"
                : "text-[11px] text-gray-600 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 max-w-lg mx-auto"
            }
          >
            Any historical gig applications remain safely preserved on record, and private Business details remain hidden until your verified Artist status is active.
          </p>
        )}
      </div>

      <div
        className={
          compact
            ? "flex flex-wrap items-center gap-2 pt-1"
            : "flex flex-col sm:flex-row items-center justify-center gap-3 pt-2"
        }
      >
        {!isSuspended && (
          <Link
            href="/dashboard/artist/edit"
            prefetch={false}
            className={
              compact
                ? "px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-colors"
                : "w-full sm:w-auto px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
            }
          >
            Complete Artist Profile →
          </Link>
        )}
        <Link
          href="/dashboard/artist#verification-status"
          prefetch={false}
          className={
            compact
              ? "px-4 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 text-amber-950 text-xs font-semibold transition-colors"
              : "w-full sm:w-auto px-6 py-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 text-xs sm:text-sm font-semibold transition-colors"
          }
        >
          View Verification Status
        </Link>
      </div>
    </section>
  );
}
