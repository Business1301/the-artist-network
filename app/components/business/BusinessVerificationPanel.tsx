"use client";

import { useState, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  getMyVerificationDocSignedUrlAction,
  submitBusinessVerificationAction,
} from "@/app/actions/businessDirectory";
import { BUSINESS_REGISTRATION_TYPES } from "@/lib/gigs/schemas";
import {
  BUSINESS_CATEGORY_LABELS,
  BUSINESS_REGISTRATION_TYPE_LABELS,
  BUSINESS_VERIFICATION_STATUS_META,
  type BusinessCategory,
  type BusinessOwnProfile,
  type BusinessRegistrationType,
  type BusinessVerificationApplication,
  type BusinessVerificationStatus,
} from "@/lib/gigs/types";
import { formatIstTimestamp } from "@/lib/utils/dateFormat";

interface BusinessVerificationPanelProps {
  profile: BusinessOwnProfile | null;
  applications: BusinessVerificationApplication[];
  loadError?: string | null;
  isRefreshing?: boolean;
  onRetryLoad?: () => void;
  profileError?: string | null;
  isRefreshingProfile?: boolean;
  onRetryProfile?: () => void;
  onRefreshAll: () => Promise<void>;
  onBanner: (msg: string) => void;
  onOpenPartnershipTab?: () => void;
}

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const MAX_DOCS_COUNT = 5;

const MIME_TO_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const EXT_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function statusBadgeClasses(status: string): string {
  switch (status) {
    case "verified":
    case "approved":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "pending":
      return "bg-amber-100 text-amber-900 border-amber-200";
    case "under_review":
      return "bg-indigo-100 text-indigo-800 border-indigo-200";
    case "rejected":
    case "revoked":
      return "bg-red-100 text-red-800 border-red-200";
    default:
      return "bg-gray-100 text-gray-700 border-gray-200";
  }
}

function appStatusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "under_review":
      return "Under Review";
    case "approved":
      return "Verified";
    case "rejected":
      return "Rejected";
    case "revoked":
      return "Revoked";
    case "superseded":
      return "Superseded";
    default:
      return status;
  }
}

function formatShortDate(iso: string | null | undefined): string {
  return formatIstTimestamp(iso, { includeSeconds: false });
}

function fileNameFromPath(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

export default function BusinessVerificationPanel({
  profile,
  applications,
  loadError = null,
  isRefreshing = false,
  onRetryLoad,
  profileError = null,
  isRefreshingProfile = false,
  onRetryProfile,
  onRefreshAll,
  onBanner,
  onOpenPartnershipTab,
}: BusinessVerificationPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const latestApp = applications[0] ?? null;
  const activeOpenApp =
    applications.find(
      (a) => a.status === "pending" || a.status === "under_review"
    ) ?? null;

  const effectiveStatus: BusinessVerificationStatus = useMemo(() => {
    if (!profile) return "unverified";
    if (profile.is_verified && profile.verification_status === "verified") {
      return "verified";
    }
    if (
      profile.verification_status === "pending" ||
      profile.verification_status === "under_review" ||
      profile.verification_status === "rejected" ||
      profile.verification_status === "revoked"
    ) {
      return profile.verification_status;
    }
    if (activeOpenApp?.status === "under_review") return "under_review";
    if (activeOpenApp?.status === "pending") return "pending";
    return "unverified";
  }, [profile, activeOpenApp]);

  const statusMeta = BUSINESS_VERIFICATION_STATUS_META[effectiveStatus];

  const isSuspended = profile?.account_status === "suspended";
  const canApplyOrResubmit =
    Boolean(profile) &&
    !isSuspended &&
    !activeOpenApp &&
    (effectiveStatus === "unverified" ||
      effectiveStatus === "rejected" ||
      effectiveStatus === "revoked");

  const latestDecisionNote =
    (effectiveStatus === "rejected" || effectiveStatus === "revoked")
      ? (latestApp?.status === "rejected" || latestApp?.status === "revoked"
          ? latestApp.admin_decision_notes
          : null) || profile?.verification_decision_reason
      : null;

  // Form State (prefilled cleanly from prior application or profile)
  const [legalBusinessName, setLegalBusinessName] = useState(
    latestApp?.legal_business_name || profile?.business_name || ""
  );
  const [businessCategory, setBusinessCategory] = useState<string>(
    latestApp?.business_category || profile?.business_category || "restaurant"
  );
  const [registeredCity, setRegisteredCity] = useState(
    latestApp?.registered_city || profile?.city || ""
  );
  const [registeredAddress, setRegisteredAddress] = useState(
    latestApp?.registered_address || ""
  );
  const [officialContactName, setOfficialContactName] = useState(
    latestApp?.official_contact_name || profile?.contact_name || ""
  );
  const [officialPhone, setOfficialPhone] = useState(
    latestApp?.official_phone || ""
  );
  const [officialEmail, setOfficialEmail] = useState(
    latestApp?.official_email || ""
  );
  const [registrationType, setRegistrationType] =
    useState<BusinessRegistrationType>(
      (latestApp?.registration_type as BusinessRegistrationType) || "gst"
    );
  const [registrationNumberRef, setRegistrationNumberRef] = useState(
    latestApp?.registration_number_ref || ""
  );
  const [applicantNotes, setApplicantNotes] = useState(
    latestApp?.applicant_notes || ""
  );
  const [uploadedDocPaths, setUploadedDocPaths] = useState<string[]>([]);

  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingDocPath, setLoadingDocPath] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!files.length || !profile) return;

    setErrorMsg(null);
    if (uploadedDocPaths.length + files.length > MAX_DOCS_COUNT) {
      setErrorMsg(
        `You can attach up to ${MAX_DOCS_COUNT} supporting documents per verification application.`
      );
      return;
    }

    setIsUploading(true);
    try {
      const supabase = createClient();
      const addedPaths: string[] = [];

      for (const file of files) {
        if (file.size > MAX_DOC_BYTES) {
          throw new Error(
            `"${file.name}" exceeds the 5 MB file limit. Compress or split the document first.`
          );
        }

        const rawExt = file.name.split(".").pop()?.toLowerCase() || "";
        const mime = file.type || EXT_TO_MIME[rawExt] || "";
        const safeExt = MIME_TO_EXT[mime];
        if (!safeExt) {
          throw new Error(
            `"${file.name}" is not a supported format. Allowed: PDF, JPG, PNG, or WEBP.`
          );
        }

        const rand = Math.random().toString(36).slice(2, 8);
        const filePath = `${profile.id}/verif-${Date.now()}-${rand}.${safeExt}`;

        const { error: uploadErr } = await supabase.storage
          .from("business-verification-docs")
          .upload(filePath, file, {
            upsert: false,
            contentType: mime,
          });

        if (uploadErr) {
          throw new Error(uploadErr.message || `Failed to upload "${file.name}".`);
        }
        addedPaths.push(filePath);
      }

      setUploadedDocPaths((prev) => [...prev, ...addedPaths]);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to upload one or more verification documents."
      );
    } finally {
      setIsUploading(false);
    }
  }

  function handleRemoveDraftDoc(pathToRemove: string) {
    setUploadedDocPaths((prev) => prev.filter((p) => p !== pathToRemove));
  }

  async function handleOpenSignedDoc(docPath: string) {
    setErrorMsg(null);
    setLoadingDocPath(docPath);
    try {
      const res = await getMyVerificationDocSignedUrlAction(docPath);
      if (!res.success || !res.data) {
        setErrorMsg(
          res.error || "Unable to open private document preview link."
        );
        return;
      }
      window.open(res.data, "_blank", "noopener,noreferrer");
    } catch {
      setErrorMsg(
        "Unable to generate a temporary document preview link due to a network error. Please retry."
      );
    } finally {
      setLoadingDocPath(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const res = await submitBusinessVerificationAction({
        legalBusinessName,
        businessCategory: businessCategory as BusinessCategory,
        registeredCity,
        registeredAddress,
        officialContactName,
        officialPhone,
        officialEmail,
        registrationType,
        registrationNumberRef,
        supportingDocPaths: uploadedDocPaths,
        applicantNotes,
      });

      if (!res.success) {
        setErrorMsg(
          res.error || "Unable to submit verification application."
        );
        if (res.validationErrors) setFieldErrors(res.validationErrors);
        return;
      }

      setUploadedDocPaths([]);
      onBanner(
        res.message ||
          "Verification application submitted for Platform Owner review."
      );
      await onRefreshAll().catch(() => {
        setErrorMsg(
          "Your verification application was submitted, though refreshing the latest status timed out. Please retry below."
        );
      });
    } catch {
      setErrorMsg(
        "Unable to submit verification application due to a network error. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!profile) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center shadow-sm space-y-3">
        <p className="text-xs font-medium text-gray-600">
          {isRefreshingProfile
            ? "Loading your Business Verification profile..."
            : profileError || "Unable to load your Business Verification profile right now."}
        </p>
        {onRetryProfile && !isRefreshingProfile && (
          <button
            type="button"
            onClick={onRetryProfile}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer transition-colors"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {loadError && (
        <div className="bg-white rounded-2xl border border-red-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-semibold text-red-700">{loadError}</p>
          {onRetryLoad && (
            <button
              type="button"
              disabled={isRefreshing}
              onClick={onRetryLoad}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-60 self-start sm:self-center"
            >
              {isRefreshing ? "Retrying…" : "Retry"}
            </button>
          )}
        </div>
      )}
      {/* Verification Status Summary Card */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-extrabold text-gray-900">
                Business Verification
              </h2>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border ${statusBadgeClasses(
                  effectiveStatus
                )}`}
              >
                Status: {statusMeta.label}
              </span>
            </div>
            <p className="text-sm text-gray-600 max-w-2xl leading-relaxed">
              {statusMeta.description}
            </p>
            {effectiveStatus === "verified" && profile.verified_at && (
              <p className="text-xs font-medium text-emerald-700">
                Verified on {formatShortDate(profile.verified_at)} (IST). Official Partnered Business status remains a separate Owner-approved tier.
              </p>
            )}
          </div>

          {effectiveStatus === "verified" && onOpenPartnershipTab && (
            <button
              type="button"
              onClick={onOpenPartnershipTab}
              className="shrink-0 px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition-colors cursor-pointer"
            >
              Manage Partnership Status →
            </button>
          )}
        </div>

        {/* Rejection / Revocation Reason Callout */}
        {(effectiveStatus === "rejected" || effectiveStatus === "revoked") &&
          latestDecisionNote && (
            <div className="mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
              <p className="font-bold uppercase tracking-wide text-[11px] text-red-700">
                Platform Owner {effectiveStatus === "rejected" ? "Rejection" : "Revocation"} Reason
              </p>
              <p className="leading-relaxed whitespace-pre-wrap">
                {latestDecisionNote}
              </p>
            </div>
          )}

        {isSuspended && (
          <div className="mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 font-semibold">
            Your Business account is currently suspended. New verification applications cannot be submitted while suspended.
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Currently Pending / Under Review Application View */}
      {activeOpenApp && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-gray-900">
                Submitted Verification Application
              </h3>
              <p className="text-xs text-gray-500">
                Submitted {formatShortDate(activeOpenApp.created_at)} IST
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${statusBadgeClasses(
                activeOpenApp.status
              )}`}
            >
              {appStatusLabel(activeOpenApp.status)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-gray-400 block font-medium">Legal Business Name</span>
              <span className="font-bold text-gray-900">{activeOpenApp.legal_business_name}</span>
            </div>
            <div>
              <span className="text-gray-400 block font-medium">Category</span>
              <span className="font-semibold text-gray-800">
                {BUSINESS_CATEGORY_LABELS[activeOpenApp.business_category] ||
                  activeOpenApp.business_category}
              </span>
            </div>
            <div>
              <span className="text-gray-400 block font-medium">Registration Type &amp; Ref</span>
              <span className="font-bold text-gray-900">
                {BUSINESS_REGISTRATION_TYPE_LABELS[
                  activeOpenApp.registration_type as BusinessRegistrationType
                ] || activeOpenApp.registration_type}{" "}
                · {activeOpenApp.registration_number_ref}
              </span>
            </div>
            <div>
              <span className="text-gray-400 block font-medium">City &amp; Address</span>
              <span className="text-gray-800">
                {activeOpenApp.registered_city} — {activeOpenApp.registered_address}
              </span>
            </div>
            <div>
              <span className="text-gray-400 block font-medium">Authorized Contact</span>
              <span className="text-gray-800">
                {activeOpenApp.official_contact_name} ({activeOpenApp.official_phone})
              </span>
            </div>
            <div>
              <span className="text-gray-400 block font-medium">Official Email</span>
              <span className="text-gray-800">{activeOpenApp.official_email}</span>
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-gray-700 mb-2">
              Private Supporting Documents ({activeOpenApp.supporting_doc_paths.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {activeOpenApp.supporting_doc_paths.map((docPath) => (
                <button
                  key={docPath}
                  type="button"
                  disabled={loadingDocPath === docPath}
                  onClick={() => handleOpenSignedDoc(docPath)}
                  className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loadingDocPath === docPath
                    ? "Signing..."
                    : `Open ${fileNameFromPath(docPath)} (60s)`}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Application / Resubmission Form */}
      {canApplyOrResubmit && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-5"
        >
          <div className="border-b border-gray-100 pb-3">
            <h3 className="text-base font-bold text-gray-900">
              {effectiveStatus === "rejected" || effectiveStatus === "revoked"
                ? "Resubmit Business Verification Application"
                : "Apply for Business Verification"}
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Provide accurate official registration details and upload at least 1 supporting document to private storage.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Legal Business / Entity Name *
              </label>
              <input
                type="text"
                required
                value={legalBusinessName}
                onChange={(e) => setLegalBusinessName(e.target.value)}
                placeholder="e.g., Horizon Hospitality Pvt. Ltd."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              />
              {fieldErrors.legalBusinessName?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.legalBusinessName[0]}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Business Category *
              </label>
              <select
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              >
                {Object.entries(BUSINESS_CATEGORY_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
              {fieldErrors.businessCategory?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.businessCategory[0]}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Registration Document Type *
              </label>
              <select
                value={registrationType}
                onChange={(e) =>
                  setRegistrationType(e.target.value as BusinessRegistrationType)
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm bg-white focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              >
                {BUSINESS_REGISTRATION_TYPES.map((val) => (
                  <option key={val} value={val}>
                    {BUSINESS_REGISTRATION_TYPE_LABELS[val]}
                  </option>
                ))}
              </select>
              {fieldErrors.registrationType?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.registrationType[0]}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Registration / License Reference Number *
              </label>
              <input
                type="text"
                required
                value={registrationNumberRef}
                onChange={(e) => setRegistrationNumberRef(e.target.value)}
                placeholder="e.g., 27AABCU9603R1ZM"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              />
              {fieldErrors.registrationNumberRef?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.registrationNumberRef[0]}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Registered City *
              </label>
              <input
                type="text"
                required
                value={registeredCity}
                onChange={(e) => setRegisteredCity(e.target.value)}
                placeholder="e.g., Mumbai"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              />
              {fieldErrors.registeredCity?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.registeredCity[0]}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Authorized Contact Person *
              </label>
              <input
                type="text"
                required
                value={officialContactName}
                onChange={(e) => setOfficialContactName(e.target.value)}
                placeholder="e.g., Aarav Mehta (Director)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              />
              {fieldErrors.officialContactName?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.officialContactName[0]}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Official Contact Phone *
              </label>
              <input
                type="tel"
                required
                value={officialPhone}
                onChange={(e) => setOfficialPhone(e.target.value)}
                placeholder="e.g., +91 98200 12345"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              />
              {fieldErrors.officialPhone?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.officialPhone[0]}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Official Business Email *
              </label>
              <input
                type="email"
                required
                value={officialEmail}
                onChange={(e) => setOfficialEmail(e.target.value)}
                placeholder="e.g., compliance@venue.in"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              />
              {fieldErrors.officialEmail?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.officialEmail[0]}</p>
              )}
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Registered Venue / Business Street Address *
              </label>
              <input
                type="text"
                required
                value={registeredAddress}
                onChange={(e) => setRegisteredAddress(e.target.value)}
                placeholder="Full street address as shown on registration certificate"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
              />
              {fieldErrors.registeredAddress?.[0] && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.registeredAddress[0]}</p>
              )}
            </div>
          </div>

          {/* Private Document Upload Section */}
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-gray-900">
                  Supporting Verification Documents (1–5 files) *
                </h4>
                <p className="text-[11px] text-gray-500">
                  PDF, JPG, PNG, or WEBP (max 5 MB each). Stored in private bucket <code>business-verification-docs</code> — accessible only to your business and Platform Owner.
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isUploading || uploadedDocPaths.length >= MAX_DOCS_COUNT}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isUploading
                    ? "Uploading..."
                    : uploadedDocPaths.length >= MAX_DOCS_COUNT
                    ? "Max 5 Docs Reached"
                    : "+ Upload Document"}
                </button>
              </div>
            </div>

            {uploadedDocPaths.length > 0 ? (
              <ul className="space-y-2">
                {uploadedDocPaths.map((docPath) => (
                  <li
                    key={docPath}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-gray-200 text-xs"
                  >
                    <span className="font-semibold text-gray-800 truncate">
                      {fileNameFromPath(docPath)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={loadingDocPath === docPath}
                        onClick={() => handleOpenSignedDoc(docPath)}
                        className="px-2.5 py-1 rounded-md border border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-semibold cursor-pointer"
                      >
                        {loadingDocPath === docPath ? "Opening..." : "Preview (60s)"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveDraftDoc(docPath)}
                        className="px-2.5 py-1 rounded-md border border-red-200 text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-amber-700 font-medium">
                No documents uploaded yet. Upload your GST/FSSAI/Shop Act/Trade License or official ID before submitting.
              </p>
            )}

            {fieldErrors.supportingDocPaths?.[0] && (
              <p className="text-xs text-red-600">{fieldErrors.supportingDocPaths[0]}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Notes for Platform Owner (Optional)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={applicantNotes}
              onChange={(e) => setApplicantNotes(e.target.value)}
              placeholder="Optional context about your legal entity name vs brand/venue name..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
            <p className="text-[11px] text-gray-500">
              Official verification reviews registration authenticity. Artists never see your private registration files or personal phone/email.
            </p>
            <button
              type="submit"
              disabled={isSubmitting || isUploading || uploadedDocPaths.length === 0}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmitting
                ? "Submitting Application..."
                : "Submit Verification Application"}
            </button>
          </div>
        </form>
      )}

      {/* Submission History */}
      {applications.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-gray-900">
            Verification Application History ({applications.length})
          </h3>
          <div className="space-y-3">
            {applications.map((app) => (
              <div
                key={app.id}
                className="p-4 rounded-xl border border-gray-200/80 bg-gray-50/50 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-gray-900">
                      {app.legal_business_name}
                    </span>
                    <span className="text-gray-500">
                      ({BUSINESS_REGISTRATION_TYPE_LABELS[
                        app.registration_type as BusinessRegistrationType
                      ] || app.registration_type}
                      : {app.registration_number_ref})
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadgeClasses(
                      app.status
                    )}`}
                  >
                    {appStatusLabel(app.status)}
                  </span>
                </div>

                <div className="text-gray-500 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Submitted: {formatShortDate(app.created_at)} IST</span>
                  {app.reviewed_at && (
                    <span>Updated: {formatShortDate(app.reviewed_at)} IST</span>
                  )}
                </div>

                {app.admin_decision_notes && (
                  <p className="text-gray-800 bg-white p-2.5 rounded-lg border border-gray-200">
                    <strong className="font-semibold">Owner Note:</strong>{" "}
                    {app.admin_decision_notes}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {app.supporting_doc_paths.map((docPath) => (
                    <button
                      key={docPath}
                      type="button"
                      disabled={loadingDocPath === docPath}
                      onClick={() => handleOpenSignedDoc(docPath)}
                      className="px-2.5 py-1 rounded-md border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {loadingDocPath === docPath
                        ? "Signing..."
                        : `View ${fileNameFromPath(docPath)}`}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
