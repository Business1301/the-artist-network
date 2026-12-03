"use client";

import { useState } from "react";
import {
  PARTNERSHIP_DISCLAIMER,
  type BusinessOwnProfile,
  type PartnershipStatus,
} from "@/lib/gigs/types";
import { formatIstTimestamp } from "@/lib/utils/dateFormat";
import {
  requestBusinessPartnershipAction,
  setBusinessPartnershipVisibilityAction,
} from "@/app/actions/businessDirectory";
import BusinessTrustBadges from "./BusinessTrustBadges";

interface BusinessPartnershipPanelProps {
  profile: BusinessOwnProfile | null;
  onRefreshProfile: () => Promise<void>;
  onBanner: (message: string) => void;
  onOpenProfileModal: () => void;
}

const PARTNER_STATUS_META: Record<
  PartnershipStatus,
  { label: string; cls: string; description: string }
> = {
  none: {
    label: "Not Requested",
    cls: "bg-gray-100 text-gray-700 border-gray-200",
    description:
      "You can express interest below. Official Partnership requires Verified Business status and Owner Admin approval.",
  },
  requested: {
    label: "Request Submitted · Pending Review",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
    description:
      "Your partnership request is queued for Platform Owner review. Official partner badges are never awarded automatically.",
  },
  approved: {
    label: "Approved · Official Partner",
    cls: "bg-gradient-to-r from-amber-100 to-yellow-50 text-amber-950 border-amber-300",
    description:
      "Your Business is approved as an Official Partner. Badge display depends on verification, active standing, and your opt-in settings below.",
  },
  rejected: {
    label: "Request Rejected",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
    description:
      "Your earlier partnership request was not approved. Review the administrator feedback below and re-apply when ready.",
  },
  revoked: {
    label: "Partnership Revoked",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
    description:
      "Official Partnership status has been revoked by platform administration. You may submit a new request once issues are resolved.",
  },
};

export default function BusinessPartnershipPanel({
  profile,
  onRefreshProfile,
  onBanner,
  onOpenProfileModal,
}: BusinessPartnershipPanelProps) {
  const [requestNote, setRequestNote] = useState("");
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  const [partnerOptIn, setPartnerOptIn] = useState(
    Boolean(profile?.partner_opt_in)
  );
  const [publicDirOptIn, setPublicDirOptIn] = useState(
    Boolean(profile?.partner_public_directory_opt_in)
  );
  const [isSavingVisibility, setIsSavingVisibility] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!profile) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-xs text-gray-500">
        Business profile details are still loading or unavailable. Refresh the page to manage partnership settings.
      </div>
    );
  }

  const isSuspended = profile.account_status === "suspended";
  const statusMeta =
    PARTNER_STATUS_META[profile.partner_status] || PARTNER_STATUS_META.none;
  const canRequest =
    !isSuspended &&
    profile.partner_status !== "requested" &&
    profile.partner_status !== "approved" &&
    !profile.is_partner;

  const badgeChecks = [
    {
      label: "Business account is active (not suspended)",
      ok: profile.account_status === "active",
    },
    {
      label: "Verified Business approved (is_verified + verification_status = verified)",
      ok: profile.is_verified && profile.verification_status === "verified",
    },
    {
      label: "Owner Admin explicitly approved Official Partnership",
      ok: profile.is_partner && profile.partner_status === "approved",
    },
    {
      label: "Business opted in to Partnership visibility",
      ok: profile.partner_opt_in,
    },
    {
      label: "Visible to Artists toggle is ON",
      ok: profile.artist_directory_visible,
    },
  ];

  async function handleRequestSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canRequest || isSubmittingRequest) return;

    setIsSubmittingRequest(true);
    setErrorMsg(null);
    const res = await requestBusinessPartnershipAction({
      requestNote: requestNote.trim() || null,
    });
    setIsSubmittingRequest(false);

    if (!res.success) {
      setErrorMsg(res.error || "Unable to submit partnership request.");
      return;
    }

    setRequestNote("");
    onBanner(
      res.message ||
        "Partnership request submitted for Platform Owner review."
    );
    await onRefreshProfile();
  }

  async function handleSaveVisibility(
    nextOptIn = partnerOptIn,
    nextPublicOptIn = publicDirOptIn
  ) {
    if (isSuspended || isSavingVisibility) return;
    const prevOptIn = partnerOptIn;
    const prevPublicOptIn = publicDirOptIn;

    setIsSavingVisibility(true);
    setErrorMsg(null);
    setPartnerOptIn(nextOptIn);
    setPublicDirOptIn(nextPublicOptIn);

    try {
      const res = await setBusinessPartnershipVisibilityAction({
        partnerOptIn: nextOptIn,
        partnerPublicDirectoryOptIn: nextPublicOptIn,
      });

      if (!res.success) {
        setPartnerOptIn(prevOptIn);
        setPublicDirOptIn(prevPublicOptIn);
        setErrorMsg(res.error || "Unable to update partnership visibility.");
        return;
      }

      onBanner(res.message || "Partnership visibility updated.");
      await onRefreshProfile();
    } catch {
      setPartnerOptIn(prevOptIn);
      setPublicDirOptIn(prevPublicOptIn);
      setErrorMsg("Network error while saving visibility settings.");
    } finally {
      setIsSavingVisibility(false);
    }
  }

  return (
    <div className="space-y-6">
      {isSuspended && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          <strong className="block font-bold mb-0.5">
            Business Account Suspended
          </strong>
          Partnership requests, badges, and visibility settings are disabled while your account is suspended.
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Trust Tiers Overview & Current Badge Standing */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-gray-900">
                Business Trust &amp; Partnership Status
              </h2>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusMeta.cls}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <p className="text-xs text-gray-600 max-w-2xl">
              {statusMeta.description}
            </p>
          </div>

          <div className="shrink-0">
            <BusinessTrustBadges
              isVerified={profile.is_verified}
              isPartner={profile.partner_badge_active}
              showRegisteredFallback
            />
          </div>
        </div>

        {/* 3 Separate Tiers Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-gray-900">
                1. Registered Business
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Active
              </span>
            </div>
            <p className="text-gray-600 leading-relaxed">
              Standard venue/organizer account. Can post gigs and manage Artist enquiries. No trust badge displayed.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-gray-900">
                2. Verified Business
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  profile.is_verified
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-gray-100 text-gray-600 border-gray-200"
                }`}
              >
                {profile.is_verified
                  ? "Verified"
                  : profile.verification_status === "revoked"
                    ? "Revoked"
                    : "Unverified"}
              </span>
            </div>
            <p className="text-gray-600 leading-relaxed">
              Admin-verified business registration. Displays the{" "}
              <strong>✓ Verified Business</strong> badge separately from Partnership.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-amber-950">
                3. Our Partnered Business
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  profile.partner_badge_active
                    ? "bg-amber-200/80 text-amber-950 border-amber-300"
                    : profile.is_partner
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-white text-gray-600 border-gray-200"
                }`}
              >
                {profile.partner_badge_active
                  ? "Badge Live"
                  : profile.is_partner
                    ? "Approved (Hidden)"
                    : "Not Approved"}
              </span>
            </div>
            <p className="text-amber-900/90 leading-relaxed">
              Requires Verified Business status + Admin partnership approval + Business opt-in. May display both badges.
            </p>
          </div>
        </div>

        {/* Live Badge Eligibility Checklist */}
        <div className="rounded-xl bg-gray-50/80 border border-gray-200 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
              Badge Activation Checklist
            </h3>
            {!profile.artist_directory_visible && (
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="text-xs font-bold text-purple-700 hover:underline cursor-pointer"
              >
                Enable &ldquo;Visible to Artists&rdquo; in Profile Settings →
              </button>
            )}
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
            {badgeChecks.map((item) => (
              <li
                key={item.label}
                className={`flex items-start gap-2 ${
                  item.ok ? "text-emerald-800" : "text-gray-500"
                }`}
              >
                <span className="font-bold mt-0.5">
                  {item.ok ? "✓" : "○"}
                </span>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-gray-500 pt-1 border-t border-gray-200/80">
            <strong>Notice:</strong> {PARTNERSHIP_DISCLAIMER}
          </p>
        </div>
      </div>

      {/* Partnership Application / Express Interest */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-gray-900">
              Partnership Application &amp; Status
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Express interest in becoming an Official Partnered Business. Businesses cannot approve their own partnership.
            </p>
          </div>

          {!profile.is_verified && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
              <strong>Verification Prerequisite:</strong> Your Business is currently{" "}
              <strong>{profile.verification_status}</strong>. You may submit your interest now, and Platform Administration must verify your Business before approving Official Partnership.
            </div>
          )}

          {profile.partner_decision_reason &&
            (profile.partner_status === "rejected" ||
              profile.partner_status === "revoked" ||
              profile.partner_status === "approved") && (
              <div
                className={`p-3.5 rounded-xl border text-xs ${
                  profile.partner_status === "approved"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <strong className="block font-bold mb-0.5">
                  Administrator Note ({profile.partner_status}):
                </strong>
                <span>{profile.partner_decision_reason}</span>
              </div>
            )}

          {profile.partner_status === "requested" && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
              <div className="font-bold">
                Partnership Request Pending Review
              </div>
              {profile.partner_requested_at && (
                <p className="text-[11px] text-amber-800">
                  Submitted on{" "}
                  {formatIstTimestamp(profile.partner_requested_at, {
                    includeSeconds: false,
                  })}
                </p>
              )}
              {profile.partner_request_note && (
                <p className="bg-white/80 rounded-lg p-2.5 border border-amber-200/80 text-gray-700 whitespace-pre-line">
                  {profile.partner_request_note}
                </p>
              )}
            </div>
          )}

          {profile.is_partner && profile.partner_status === "approved" && (
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-300 text-xs text-amber-950 space-y-1">
              <div className="font-extrabold">
                ★ Official Partnership Active
              </div>
              {profile.partner_approved_at && (
                <p className="text-[11px] text-amber-900/80">
                  Approved on{" "}
                  {formatIstTimestamp(profile.partner_approved_at, {
                    includeSeconds: false,
                  })}
                </p>
              )}
              <p className="text-[11px] text-amber-900/80">
                {profile.partner_badge_active
                  ? "Your Our Partnered Business badge is currently live for logged-in Artists."
                  : !profile.artist_directory_visible
                    ? "Your Partner badge is currently paused because Visible to Artists is OFF."
                    : "Your Partner badge is currently hidden because your Partner visibility opt-in is OFF."}
              </p>
            </div>
          )}

          {canRequest && (
            <form onSubmit={handleRequestSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Tell us about your venue / partnership interest (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  disabled={isSubmittingRequest}
                  placeholder="Share your venue programming cadence, typical artist events, or why you would like to partner..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmittingRequest || isSuspended}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
              >
                {isSubmittingRequest
                  ? "Submitting Request..."
                  : profile.partner_status === "rejected" ||
                      profile.partner_status === "revoked"
                    ? "Re-submit Partnership Request"
                    : "Request Partnership / Express Interest"}
              </button>
            </form>
          )}
        </div>

        {/* Business-Controlled Opt-In & Public Directory Consent */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-gray-900">
              Partnership Visibility &amp; Consent Controls
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Opt in or withdraw your partnership visibility at any time. Your independent &ldquo;Visible to Artists&rdquo; setting controls all Artist-facing discovery.
            </p>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 cursor-pointer">
              <input
                type="checkbox"
                checked={partnerOptIn}
                onChange={(e) => setPartnerOptIn(e.target.checked)}
                disabled={isSuspended || isSavingVisibility}
                className="w-4 h-4 mt-0.5 rounded border-gray-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
              />
              <span className="text-xs text-gray-800 leading-relaxed">
                <strong className="block font-bold text-gray-950">
                  Opt in to display the &ldquo;Our Partnered Business&rdquo; badge
                </strong>
                When approved by Admin, verified, active, and Visible to Artists is ON, display your Official Partner badge in the Artist Directory and Business Gigs. Uncheck anytime to withdraw badge display.
              </span>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={publicDirOptIn}
                onChange={(e) => setPublicDirOptIn(e.target.checked)}
                disabled={isSuspended || isSavingVisibility}
                className="w-4 h-4 mt-0.5 rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
              />
              <span className="text-xs text-gray-800 leading-relaxed">
                <strong className="block font-bold text-gray-950">
                  Future Public &ldquo;Our Partnered Businesses&rdquo; Directory Opt-In (Phase 6B-3)
                </strong>
                Separate explicit consent to include your venue in the upcoming public Our Partnered Businesses directory once launched and separately approved by Admin.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={isSuspended || isSavingVisibility}
              onClick={() => handleSaveVisibility(partnerOptIn, publicDirOptIn)}
              className="px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
            >
              {isSavingVisibility
                ? "Saving Consent..."
                : "Save Visibility Preferences"}
            </button>
            {partnerOptIn && (
              <button
                type="button"
                disabled={isSuspended || isSavingVisibility}
                onClick={() => handleSaveVisibility(false, false)}
                className="px-4 py-2.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold cursor-pointer transition-colors"
              >
                Withdraw Partnership Visibility
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
