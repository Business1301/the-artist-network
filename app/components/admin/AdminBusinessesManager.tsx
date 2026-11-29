"use client";

import { useState, useMemo } from "react";
import {
  BUSINESS_CATEGORY_LABELS,
  BUSINESS_REGISTRATION_TYPE_LABELS,
  BUSINESS_VERIFICATION_STATUS_META,
  PARTNERSHIP_DISCLAIMER,
  type AdminBusinessAuditRecord,
  type AdminBusinessModerationAction,
  type AdminBusinessModerationItem,
  type AdminBusinessVerificationApplication,
  type BusinessRegistrationType,
  type BusinessVerificationStatus,
} from "@/lib/gigs/types";
import {
  adminGetVerificationDocSignedUrlAction,
  adminModerateBusinessAction,
  getAdminBusinessAuditLogsAction,
  getAdminBusinessesAction,
  getAdminBusinessVerificationApplicationsAction,
} from "@/app/actions/adminBusiness";
import BusinessTrustBadges from "@/app/components/business/BusinessTrustBadges";
import AdminBusinessAuditViewer from "@/app/components/admin/AdminBusinessAuditViewer";

interface AdminBusinessesManagerProps {
  initialBusinesses: AdminBusinessModerationItem[];
  initialVerificationApps: AdminBusinessVerificationApplication[];
  initialAuditLogs: AdminBusinessAuditRecord[];
  initialAuditTotal: number;
  initialFilter?: string;
}

type BusinessFilter =
  | "all"
  | "verification"
  | "requests"
  | "partners"
  | "verified"
  | "unverified"
  | "suspended"
  | "audit";

const VALID_FILTERS: BusinessFilter[] = [
  "all",
  "verification",
  "requests",
  "partners",
  "verified",
  "unverified",
  "suspended",
  "audit",
];

const REQUIRES_REASON: AdminBusinessModerationAction[] = [
  "reject_business_verification",
  "unverify_business",
  "suspend_business",
  "reject_partnership",
  "revoke_partnership",
];

const ACTION_TITLES: Record<AdminBusinessModerationAction, string> = {
  verify_business: "Approve Business Verification",
  review_business_verification: "Mark Verification Under Review",
  reject_business_verification: "Reject Business Verification Application",
  unverify_business: "Revoke Business Verification",
  suspend_business: "Suspend Business Account",
  reinstate_business: "Reinstate Business Account",
  approve_partnership: "Approve Official Partnership",
  reject_partnership: "Reject Partnership Request",
  revoke_partnership: "Revoke Official Partnership",
};

function fileNameFromPath(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

function appStatusBadge(status: string): string {
  switch (status) {
    case "approved":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "pending":
      return "bg-amber-100 text-amber-900 border-amber-300";
    case "under_review":
      return "bg-indigo-100 text-indigo-800 border-indigo-300";
    case "rejected":
    case "revoked":
      return "bg-rose-100 text-rose-800 border-rose-200";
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

function formatIstTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }) + " IST"
  );
}

export default function AdminBusinessesManager({
  initialBusinesses,
  initialVerificationApps,
  initialAuditLogs,
  initialAuditTotal,
  initialFilter,
}: AdminBusinessesManagerProps) {
  const [businesses, setBusinesses] =
    useState<AdminBusinessModerationItem[]>(initialBusinesses);
  const [verificationApps, setVerificationApps] = useState<
    AdminBusinessVerificationApplication[]
  >(initialVerificationApps);
  const [auditLogs, setAuditLogs] =
    useState<AdminBusinessAuditRecord[]>(initialAuditLogs);
  const [auditTotal, setAuditTotal] = useState<number>(initialAuditTotal);
  const [auditRefreshKey, setAuditRefreshKey] = useState<number>(0);

  const [filter, setFilter] = useState<BusinessFilter>(
    initialFilter && VALID_FILTERS.includes(initialFilter as BusinessFilter)
      ? (initialFilter as BusinessFilter)
      : "all"
  );
  const [search, setSearch] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadingDocKey, setLoadingDocKey] = useState<string | null>(null);

  const [pendingModal, setPendingModal] = useState<{
    business: AdminBusinessModerationItem;
    action: AdminBusinessModerationAction;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const businessById = useMemo(() => {
    const m = new Map<string, AdminBusinessModerationItem>();
    for (const b of businesses) {
      m.set(b.id, b);
    }
    return m;
  }, [businesses]);

  const latestAppByBusinessId = useMemo(() => {
    const m = new Map<string, AdminBusinessVerificationApplication>();
    for (const app of verificationApps) {
      if (!m.has(app.business_id)) {
        m.set(app.business_id, app);
      }
    }
    return m;
  }, [verificationApps]);

  const counts = useMemo(
    () => ({
      all: businesses.length,
      verificationQueue: verificationApps.filter(
        (a) => a.status === "pending" || a.status === "under_review"
      ).length,
      verificationTotal: verificationApps.length,
      requests: businesses.filter((b) => b.partner_status === "requested")
        .length,
      partners: businesses.filter(
        (b) => b.is_partner && b.partner_status === "approved"
      ).length,
      verified: businesses.filter((b) => b.effective_verified).length,
      unverified: businesses.filter(
        (b) => !b.effective_verified && b.account_status === "active"
      ).length,
      suspended: businesses.filter((b) => b.account_status === "suspended")
        .length,
    }),
    [businesses, verificationApps]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return businesses.filter((b) => {
      if (filter === "requests" && b.partner_status !== "requested")
        return false;
      if (
        filter === "partners" &&
        !(b.is_partner && b.partner_status === "approved")
      )
        return false;
      if (filter === "verified" && !b.effective_verified) return false;
      if (
        filter === "unverified" &&
        (b.effective_verified || b.account_status !== "active")
      )
        return false;
      if (filter === "suspended" && b.account_status !== "suspended")
        return false;

      if (q) {
        const hay = `${b.business_name} ${b.city || ""} ${b.slug || ""} ${
          b.contact_name
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [businesses, filter, search]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return verificationApps;
    return verificationApps.filter((a) => {
      const hay = `${a.business_name} ${a.legal_business_name} ${a.registered_city} ${a.registration_number_ref} ${a.official_contact_name} ${a.official_email}`.toLowerCase();
      return hay.includes(q);
    });
  }, [verificationApps, search]);

  async function refreshList() {
    setIsRefreshing(true);
    try {
      const [latestBusinesses, latestApps, latestAudit] = await Promise.all([
        getAdminBusinessesAction(),
        getAdminBusinessVerificationApplicationsAction(),
        getAdminBusinessAuditLogsAction(1, 50),
      ]);
      setBusinesses(latestBusinesses);
      setVerificationApps(latestApps);
      setAuditLogs(latestAudit.logs);
      setAuditTotal(latestAudit.totalCount);
      setAuditRefreshKey((k) => k + 1);
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleOpenAdminDoc(applicationId: string, docPath: string) {
    const key = `${applicationId}:${docPath}`;
    setLoadingDocKey(key);
    setBanner(null);
    try {
      const res = await adminGetVerificationDocSignedUrlAction({
        applicationId,
        docPath,
      });
      if (!res.success || !res.signedUrl) {
        setBanner({
          type: "error",
          text: res.message || "Unable to open temporary signed document link.",
        });
        return;
      }
      window.open(res.signedUrl, "_blank", "noopener,noreferrer");
    } finally {
      setLoadingDocKey(null);
    }
  }

  function openActionModal(
    business: AdminBusinessModerationItem,
    action: AdminBusinessModerationAction
  ) {
    setPendingModal({ business, action });
    setReason("");
    setBanner(null);
  }

  function openModalForApp(
    app: AdminBusinessVerificationApplication,
    action: AdminBusinessModerationAction
  ) {
    const targetBiz = businessById.get(app.business_id);
    if (targetBiz) {
      openActionModal(targetBiz, action);
      return;
    }
    openActionModal(
      {
        id: app.business_id,
        slug: app.business_slug,
        business_name: app.business_name,
        contact_name: app.official_contact_name,
        business_category: app.business_category,
        city: app.registered_city,
        state: null,
        public_locality: null,
        description: null,
        website_url: null,
        instagram_url: null,
        account_status: app.account_status,
        is_verified: app.current_is_verified,
        verification_status: app.current_verification_status,
        verified_at: null,
        is_partner: false,
        partner_status: "none",
        partner_requested_at: null,
        partner_request_note: null,
        partner_opt_in: false,
        partner_opt_in_at: null,
        partner_public_directory_opt_in: false,
        partner_public_directory_opt_in_at: null,
        partner_approved_at: null,
        partner_revoked_at: null,
        partner_decision_reason: null,
        partner_reviewed_at: null,
        artist_directory_visible: false,
        moderation_notes: null,
        effective_verified: app.current_is_verified,
        effective_partner: false,
        open_gig_count: 0,
        created_at: app.created_at,
        updated_at: app.updated_at,
      },
      action
    );
  }

  async function confirmModeration(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingModal || isSubmitting) return;

    const needsReason = REQUIRES_REASON.includes(pendingModal.action);
    const trimmed = reason.trim();
    if (needsReason && trimmed.length < 5) {
      setBanner({
        type: "error",
        text: "Please enter a specific reason (at least 5 characters) for this audit record.",
      });
      return;
    }

    setIsSubmitting(true);
    setBanner(null);
    const res = await adminModerateBusinessAction({
      businessId: pendingModal.business.id,
      action: pendingModal.action,
      reason: trimmed || null,
      slug: pendingModal.business.slug,
    });
    setIsSubmitting(false);

    if (!res.success) {
      setBanner({
        type: "error",
        text: res.message || "Action failed.",
      });
      return;
    }

    setPendingModal(null);
    setReason("");
    setBanner({
      type: "success",
      text: res.message,
    });
    await refreshList();
  }

  return (
    <div className="space-y-6">
      {banner && (
        <div
          role="alert"
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Rules Reminder */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <strong className="font-bold block">
            3-Tier Business Governance Rules
          </strong>
          <span>
            Official Partnership requires <strong>Verified Business</strong> +{" "}
            <strong>Explicit Admin Approval</strong> +{" "}
            <strong>Business Opt-In</strong>. Verification never grants partner status automatically.{" "}
            {PARTNERSHIP_DISCLAIMER}
          </span>
        </div>
        <button
          type="button"
          onClick={refreshList}
          disabled={isRefreshing}
          className="shrink-0 px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100/60 cursor-pointer"
        >
          {isRefreshing ? "Refreshing…" : "Refresh List"}
        </button>
      </div>

      {/* Filters & Search */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              {
                id: "verification",
                label: `Verification Queue (${counts.verificationQueue}${counts.verificationTotal > counts.verificationQueue ? ` / ${counts.verificationTotal}` : ""})`,
              },
              {
                id: "requests",
                label: `Partnership Requests (${counts.requests})`,
              },
              { id: "partners", label: `Official Partners (${counts.partners})` },
              { id: "verified", label: `Verified (${counts.verified})` },
              { id: "unverified", label: `Unverified (${counts.unverified})` },
              { id: "suspended", label: `Suspended (${counts.suspended})` },
              { id: "audit", label: `Audit History (${auditTotal})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                filter === tab.id
                  ? "bg-purple-600 text-white border-purple-600 shadow-2xs"
                  : tab.id === "verification" && counts.verificationQueue > 0
                    ? "bg-indigo-50 text-indigo-900 border-indigo-300 hover:bg-indigo-100"
                    : tab.id === "requests" && counts.requests > 0
                      ? "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                      : "bg-white text-gray-600 border-gray-200 hover:border-purple-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filter !== "audit" && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              filter === "verification"
                ? "Filter verification applications by business, legal entity, registration no., city, or email…"
                : "Filter by business name, city, slug, or contact name…"
            }
            aria-label="Filter registered businesses"
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-purple-500"
          />
        )}
      </div>

      {/* Audit History Tab */}
      {filter === "audit" ? (
        <AdminBusinessAuditViewer
          key={auditRefreshKey}
          initialLogs={auditLogs}
          initialTotal={auditTotal}
          pageSize={50}
        />
      ) : filter === "verification" ? (
        filteredApps.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center text-xs text-gray-500">
            No Business verification applications submitted yet.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredApps.map((app) => {
              const isOpen =
                app.status === "pending" || app.status === "under_review";
              const isSuspended = app.account_status === "suspended";
              return (
                <article
                  key={app.id}
                  className={`bg-white border rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 ${
                    isOpen ? "border-indigo-200" : "border-gray-200"
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base sm:text-lg font-extrabold text-gray-900">
                          {app.business_name}
                        </h2>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${appStatusBadge(
                            app.status
                          )}`}
                        >
                          {appStatusLabel(app.status)}
                        </span>
                        <span className="text-[11px] text-gray-500">
                          Account verification:{" "}
                          <strong>
                            {BUSINESS_VERIFICATION_STATUS_META[
                              (app.current_verification_status as BusinessVerificationStatus) ||
                                "unverified"
                            ]?.label || app.current_verification_status}
                          </strong>
                        </span>
                        {isSuspended && (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                            Suspended
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-xs pt-1">
                        <div>
                          <span className="text-gray-400">Legal Entity:</span>{" "}
                          <strong className="text-gray-900">
                            {app.legal_business_name}
                          </strong>
                        </div>
                        <div>
                          <span className="text-gray-400">Category:</span>{" "}
                          <span className="text-gray-800 font-medium">
                            {BUSINESS_CATEGORY_LABELS[app.business_category] ??
                              app.business_category}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400">Registration:</span>{" "}
                          <strong className="text-gray-900">
                            {BUSINESS_REGISTRATION_TYPE_LABELS[
                              app.registration_type as BusinessRegistrationType
                            ] ?? app.registration_type}{" "}
                            · {app.registration_number_ref}
                          </strong>
                        </div>
                        <div>
                          <span className="text-gray-400">Location:</span>{" "}
                          <span className="text-gray-800">
                            {app.registered_city} — {app.registered_address}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400">Authorized Contact:</span>{" "}
                          <span className="text-gray-800">
                            {app.official_contact_name} ({app.official_phone})
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400">Official Email:</span>{" "}
                          <span className="text-gray-800">{app.official_email}</span>
                        </div>
                      </div>

                      <div className="text-[11px] text-gray-500 flex flex-wrap gap-4">
                        <span>Submitted: {formatIstTimestamp(app.created_at)}</span>
                        {app.reviewed_at && (
                          <span>Reviewed: {formatIstTimestamp(app.reviewed_at)}</span>
                        )}
                      </div>

                      {/* Supporting Documents (60s signed links) */}
                      <div className="pt-2">
                        <span className="text-[11px] font-bold text-gray-700 block mb-1.5">
                          Private Verification Documents ({app.supporting_doc_paths.length})
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {app.supporting_doc_paths.map((docPath) => {
                            const key = `${app.id}:${docPath}`;
                            return (
                              <button
                                key={docPath}
                                type="button"
                                disabled={loadingDocKey === key}
                                onClick={() => handleOpenAdminDoc(app.id, docPath)}
                                className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {loadingDocKey === key
                                  ? "Generating 60s link…"
                                  : `Open ${fileNameFromPath(docPath)} (60s)`}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {app.applicant_notes && (
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-700">
                          <strong className="block text-[10px] uppercase tracking-wider text-gray-500 mb-0.5">
                            Applicant Notes
                          </strong>
                          <p className="whitespace-pre-line">{app.applicant_notes}</p>
                        </div>
                      )}
                      {app.admin_decision_notes && (
                        <div className="p-3 rounded-xl bg-rose-50/60 border border-rose-200 text-xs text-gray-800">
                          <strong className="block text-[10px] uppercase tracking-wider text-rose-700 mb-0.5">
                            Recorded Owner Review Decision Note
                          </strong>
                          <p className="whitespace-pre-line">{app.admin_decision_notes}</p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {app.status === "pending" && !isSuspended && (
                        <button
                          type="button"
                          onClick={() =>
                            openModalForApp(app, "review_business_verification")
                          }
                          className="px-3.5 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer transition-colors"
                        >
                          Mark Under Review
                        </button>
                      )}
                      {isOpen && !isSuspended && (
                        <>
                          <button
                            type="button"
                            onClick={() => openModalForApp(app, "verify_business")}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            ✓ Approve Verification
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openModalForApp(app, "reject_business_verification")
                            }
                            className="px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer transition-colors"
                          >
                            Reject Application
                          </button>
                        </>
                      )}
                      {app.current_is_verified && (
                        <button
                          type="button"
                          onClick={() => openModalForApp(app, "unverify_business")}
                          className="px-3.5 py-2 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold cursor-pointer transition-colors"
                        >
                          Revoke Verification
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center text-xs text-gray-500">
          No Business accounts match this filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((biz) => {
            const catLabel =
              BUSINESS_CATEGORY_LABELS[biz.business_category] ??
              biz.business_category;
            const isVerified = biz.effective_verified;
            const isPartnerApproved =
              biz.is_partner && biz.partner_status === "approved";
            const isSuspended = biz.account_status === "suspended";
            const latestApp = latestAppByBusinessId.get(biz.id);
            const verifMeta =
              BUSINESS_VERIFICATION_STATUS_META[
                (biz.verification_status as BusinessVerificationStatus) ||
                  "unverified"
              ];

            return (
              <article
                key={biz.id}
                className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-extrabold text-gray-900">
                        {biz.business_name}
                      </h2>
                      <BusinessTrustBadges
                        isVerified={isVerified}
                        isPartner={biz.effective_partner}
                        showRegisteredFallback
                      />
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${appStatusBadge(
                          biz.verification_status === "verified"
                            ? "approved"
                            : biz.verification_status
                        )}`}
                      >
                        Verif: {verifMeta?.label || biz.verification_status}
                      </span>
                      {isPartnerApproved && !biz.effective_partner && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                          Partner Approved · Badge Opted Out / Suspended
                        </span>
                      )}
                      {biz.partner_status === "requested" && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                          ⏳ Partnership Requested
                        </span>
                      )}
                      {isSuspended && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                          Suspended
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-gray-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>{catLabel}</span>
                      <span>·</span>
                      <span>
                        📍{" "}
                        {[biz.public_locality, biz.city, biz.state]
                          .filter(Boolean)
                          .join(", ") || "Location not set"}
                      </span>
                      <span>·</span>
                      <span>
                        Contact: <strong>{biz.contact_name}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Open Gigs: <strong>{biz.open_gig_count}</strong>
                      </span>
                    </div>

                    {/* Explicit Visibility & Opt-In States */}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
                      <span
                        className={`px-2 py-0.5 rounded-md border font-semibold ${
                          biz.artist_directory_visible
                            ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                            : "bg-gray-50 text-gray-600 border-gray-200"
                        }`}
                      >
                        Visible to Artists:{" "}
                        {biz.artist_directory_visible ? "ON" : "OFF"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border font-semibold ${
                          biz.partner_opt_in
                            ? "bg-amber-50 text-amber-900 border-amber-200"
                            : "bg-gray-50 text-gray-600 border-gray-200"
                        }`}
                      >
                        Partner Visibility Opt-In:{" "}
                        {biz.partner_opt_in ? "ON" : "OFF"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border font-semibold ${
                          biz.partner_public_directory_opt_in
                            ? "bg-purple-50 text-purple-800 border-purple-200"
                            : "bg-gray-50 text-gray-600 border-gray-200"
                        }`}
                      >
                        Public Partner Opt-In (6B-3):{" "}
                        {biz.partner_public_directory_opt_in ? "ON" : "OFF"}
                      </span>
                    </div>
                  </div>

                  {/* Admin Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Verification */}
                    {biz.verification_status === "pending" &&
                      latestApp?.status === "pending" &&
                      !isSuspended && (
                        <button
                          type="button"
                          onClick={() =>
                            openActionModal(biz, "review_business_verification")
                          }
                          className="px-3.5 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer transition-colors"
                        >
                          Mark Under Review
                        </button>
                      )}
                    {!isVerified && !isSuspended && (
                      <button
                        type="button"
                        onClick={() => openActionModal(biz, "verify_business")}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        ✓ Verify Business
                      </button>
                    )}
                    {!isVerified &&
                      !isSuspended &&
                      (biz.verification_status === "pending" ||
                        biz.verification_status === "under_review") && (
                        <button
                          type="button"
                          onClick={() =>
                            openActionModal(biz, "reject_business_verification")
                          }
                          className="px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer transition-colors"
                        >
                          Reject Verification
                        </button>
                      )}
                    {isVerified && (
                      <button
                        type="button"
                        onClick={() =>
                          openActionModal(biz, "unverify_business")
                        }
                        className="px-3.5 py-2 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Revoke Verification
                      </button>
                    )}

                    {/* Official Partnership */}
                    {!isPartnerApproved && (
                      <button
                        type="button"
                        disabled={!isVerified || isSuspended}
                        title={
                          isSuspended
                            ? "Suspended businesses cannot be partnered"
                            : !isVerified
                              ? "Business must be verified before approving Official Partnership"
                              : "Approve Official Partnership"
                        }
                        onClick={() =>
                          openActionModal(biz, "approve_partnership")
                        }
                        className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        ★ Approve Partner
                      </button>
                    )}
                    {biz.partner_status === "requested" &&
                      !isPartnerApproved && (
                        <button
                          type="button"
                          onClick={() =>
                            openActionModal(biz, "reject_partnership")
                          }
                          className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer transition-colors"
                        >
                          Reject Request
                        </button>
                      )}
                    {isPartnerApproved && (
                      <button
                        type="button"
                        onClick={() =>
                          openActionModal(biz, "revoke_partnership")
                        }
                        className="px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer transition-colors"
                      >
                        Revoke Partnership
                      </button>
                    )}

                    {/* Suspension */}
                    {isSuspended ? (
                      <button
                        type="button"
                        onClick={() =>
                          openActionModal(biz, "reinstate_business")
                        }
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        Reinstate Business
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openActionModal(biz, "suspend_business")}
                        className="px-3.5 py-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                </div>

                {/* Latest Submitted Verification Application & Private Signed Docs */}
                {latestApp && (
                  <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/80 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-indigo-950">
                        Latest Verification Application:{" "}
                        {latestApp.legal_business_name} ·{" "}
                        {BUSINESS_REGISTRATION_TYPE_LABELS[
                          latestApp.registration_type as BusinessRegistrationType
                        ] ?? latestApp.registration_type}{" "}
                        ({latestApp.registration_number_ref})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${appStatusBadge(
                          latestApp.status
                        )}`}
                      >
                        {appStatusLabel(latestApp.status)}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      {latestApp.registered_city} — {latestApp.registered_address} ·{" "}
                      {latestApp.official_contact_name} ({latestApp.official_phone} ·{" "}
                      {latestApp.official_email})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {latestApp.supporting_doc_paths.map((docPath) => {
                        const key = `${latestApp.id}:${docPath}`;
                        return (
                          <button
                            key={docPath}
                            type="button"
                            disabled={loadingDocKey === key}
                            onClick={() => handleOpenAdminDoc(latestApp.id, docPath)}
                            className="px-2.5 py-1 rounded-md border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {loadingDocKey === key
                              ? "Signing…"
                              : `Open ${fileNameFromPath(docPath)} (60s)`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Request Note & Recorded Reasons */}
                {(biz.partner_request_note ||
                  biz.partner_decision_reason ||
                  biz.moderation_notes) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-gray-100 text-xs">
                    {biz.partner_request_note && (
                      <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950">
                        <strong className="block text-[10px] uppercase tracking-wider text-amber-800 mb-0.5">
                          Business Partnership Request Note
                        </strong>
                        <p className="whitespace-pre-line">
                          {biz.partner_request_note}
                        </p>
                      </div>
                    )}
                    {(biz.partner_decision_reason || biz.moderation_notes) && (
                      <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-gray-800">
                        <strong className="block text-[10px] uppercase tracking-wider text-gray-500 mb-0.5">
                          Recorded Admin Reason / Note (
                          {biz.partner_status})
                        </strong>
                        <p className="whitespace-pre-line">
                          {biz.partner_decision_reason || biz.moderation_notes}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Confirmation & Mandatory Reason Modal */}
      {pendingModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={confirmModeration}
            className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-gray-100 space-y-4"
          >
            <div>
              <h3 className="text-lg font-extrabold text-gray-900">
                {ACTION_TITLES[pendingModal.action]}
              </h3>
              <p className="text-xs text-gray-600 mt-1">
                Target Business:{" "}
                <strong className="text-gray-900">
                  {pendingModal.business.business_name}
                </strong>
              </p>
            </div>

            {pendingModal.action === "unverify_business" &&
              pendingModal.business.is_partner && (
                <p className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Revoking verification will also automatically revoke this Business&apos;s active Official Partnership and write both changes to the audit trail.
                </p>
              )}

            {pendingModal.action === "approve_partnership" &&
              !pendingModal.business.partner_opt_in && (
                <p className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                  Note: This Business has not turned on Partnership visibility opt-in yet (`partner_opt_in = false`). The Our Partnered Business badge will remain hidden until they opt in.
                </p>
              )}

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                {REQUIRES_REASON.includes(pendingModal.action)
                  ? "Mandatory Audit Reason (min 5 characters) *"
                  : "Audit Note (optional)"}
              </label>
              <textarea
                rows={3}
                required={REQUIRES_REASON.includes(pendingModal.action)}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  REQUIRES_REASON.includes(pendingModal.action)
                    ? "Provide clear policy, verification, or partnership review details..."
                    : "Optional internal admin audit note..."
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setPendingModal(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {isSubmitting ? "Recording..." : "Confirm Decision"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
