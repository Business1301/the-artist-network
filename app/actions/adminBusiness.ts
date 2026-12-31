"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import type { AdminActionResult } from "@/app/actions/admin";
import {
  adminModerateBusinessSchema,
  VERIFICATION_DOC_PATH_REGEX,
} from "@/lib/gigs/schemas";
import type {
  AdminBusinessAuditRecord,
  AdminBusinessModerationAction,
  AdminBusinessModerationItem,
  AdminBusinessVerificationApplication,
} from "@/lib/gigs/types";
import { formatZodErrors, isValidUuid } from "@/lib/auth/actionSession";

function revalidateBusinessModerationPaths(slug?: string | null) {
  revalidatePath("/admin");
  revalidatePath("/admin/businesses");
  revalidatePath("/admin/audit-logs");
  revalidatePath("/dashboard/restaurant");
  revalidatePath("/opportunities");
  revalidatePath("/opportunities/businesses");
  revalidatePath("/opportunities/business-gigs");
  if (slug && slug.trim()) {
    revalidatePath(`/opportunities/businesses/${slug.trim()}`);
  }
}

/**
 * Retrieve all registered Business profiles and their verification,
 * partnership, opt-in, and moderation state for the Owner Admin dashboard.
 */
export async function getAdminBusinessesAction(): Promise<
  AdminBusinessModerationItem[]
> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "admin_get_businesses_for_moderation"
  );

  if (error) {
    throw new Error(
      `Database error querying registered businesses: ${error.message}`
    );
  }

  return (data || []) as AdminBusinessModerationItem[];
}

export interface AdminBusinessOverviewCounts {
  partnerRequestCount: number;
  pendingVerificationCount: number;
  approvedPartnerCount: number;
  verifiedBusinessCount: number;
}

/**
 * Lightweight status-only counts for the Admin Overview dashboard.
 * Mirrors is_effective_verified_business without running heavy directory RPC subqueries.
 */
export async function getAdminBusinessOverviewCountsAction(): Promise<AdminBusinessOverviewCounts> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("business_profiles")
    .select(
      "is_verified, verification_status, account_status, is_partner, partner_status"
    );

  if (error) {
    throw new Error(
      `Database error querying business overview counts: ${error.message}`
    );
  }

  let partnerRequestCount = 0;
  let pendingVerificationCount = 0;
  let approvedPartnerCount = 0;
  let verifiedBusinessCount = 0;

  for (const row of data || []) {
    if (row.partner_status === "requested") {
      partnerRequestCount += 1;
    }
    if (
      row.verification_status === "pending" ||
      row.verification_status === "under_review"
    ) {
      pendingVerificationCount += 1;
    }
    if (row.is_partner && row.partner_status === "approved") {
      approvedPartnerCount += 1;
    }
    if (
      Boolean(row.is_verified) &&
      row.verification_status === "verified" &&
      row.account_status === "active"
    ) {
      verifiedBusinessCount += 1;
    }
  }

  return {
    partnerRequestCount,
    pendingVerificationCount,
    approvedPartnerCount,
    verifiedBusinessCount,
  };
}

/**
 * Execute an atomic Owner-only Business moderation or partnership action
 * (verify/unverify, suspend/reinstate, approve/reject/revoke partnership),
 * writing an immutable entry in admin_business_audit_logs.
 */
export async function adminModerateBusinessAction(input: {
  businessId: string;
  action: AdminBusinessModerationAction;
  reason?: string | null;
  slug?: string | null;
}): Promise<AdminActionResult> {
  await requireAdmin();

  const parsed = adminModerateBusinessSchema.safeParse({
    businessId: input.businessId,
    action: input.action,
    reason: input.reason ?? null,
  });

  if (!parsed.success) {
    const fieldMsgs = Object.values(formatZodErrors(parsed.error)).flat();
    return {
      success: false,
      message: fieldMsgs[0] || "Invalid business moderation request.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_moderate_business", {
    p_business_id: parsed.data.businessId,
    p_action: parsed.data.action,
    p_reason: parsed.data.reason ?? null,
  });

  if (error) {
    return {
      success: false,
      message: error.message || "Failed to execute business moderation action.",
    };
  }

  revalidateBusinessModerationPaths(input.slug);

  const actionMessages: Record<AdminBusinessModerationAction, string> = {
    verify_business: "Business verification badge granted.",
    review_business_verification:
      "Business verification application marked Under Review.",
    reject_business_verification:
      "Business verification application rejected with reason logged.",
    unverify_business: "Business verification badge revoked.",
    suspend_business: "Business account suspended and hidden from discovery.",
    reinstate_business: "Business account reinstated to active standing.",
    approve_partnership: "Official Partnership approved and recorded.",
    reject_partnership: "Partnership request rejected with reason logged.",
    revoke_partnership: "Official Partnership revoked with reason logged.",
  };

  return {
    success: true,
    message: actionMessages[parsed.data.action],
    data,
  };
}

/**
 * Retrieve submitted Business verification applications (with registration details
 * and private storage object references) for the Owner Admin dashboard.
 */
export async function getAdminBusinessVerificationApplicationsAction(): Promise<
  AdminBusinessVerificationApplication[]
> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc(
    "admin_get_business_verification_applications"
  );

  if (error) {
    throw new Error(
      `Database error querying business verification applications: ${error.message}`
    );
  }

  return (data || []) as AdminBusinessVerificationApplication[];
}

/**
 * Generate a short-lived (60-second) signed URL for inspecting a Business's
 * private verification document. Uses authenticated Owner Admin RLS rather than service_role.
 */
export async function adminGetVerificationDocSignedUrlAction(input: {
  applicationId: string;
  docPath: string;
}): Promise<AdminActionResult & { signedUrl?: string }> {
  await requireAdmin();

  const applicationId = input.applicationId?.trim();
  const docPath = input.docPath?.trim();

  if (!applicationId || !isValidUuid(applicationId)) {
    return { success: false, message: "Invalid verification application ID." };
  }

  if (
    !docPath ||
    docPath.includes("..") ||
    docPath.includes("://") ||
    docPath.includes("\\") ||
    !VERIFICATION_DOC_PATH_REGEX.test(docPath)
  ) {
    return {
      success: false,
      message: "Invalid supporting document path format.",
    };
  }

  const supabase = await createClient();
  const { data: appRow, error: lookupError } = await supabase
    .from("business_verification_applications")
    .select("id, supporting_doc_paths")
    .eq("id", applicationId)
    .maybeSingle();

  if (lookupError || !appRow) {
    return {
      success: false,
      message: "Unable to verify ownership of the requested document.",
    };
  }

  const listedPaths = Array.isArray(appRow.supporting_doc_paths)
    ? (appRow.supporting_doc_paths as string[])
    : [];
  if (!listedPaths.includes(docPath)) {
    return {
      success: false,
      message:
        "Access Denied: Document is not linked to the specified verification application.",
    };
  }

  const { data, error } = await supabase.storage
    .from("business-verification-docs")
    .createSignedUrl(docPath, 60);

  if (error || !data?.signedUrl) {
    return {
      success: false,
      message:
        error?.message ||
        "Unable to generate temporary signed URL for verification document.",
    };
  }

  return {
    success: true,
    message: "Temporary 60-second secure document link ready.",
    signedUrl: data.signedUrl,
  };
}

/**
 * Retrieve paginated immutable Business & Partnership audit logs.
 */
export async function getAdminBusinessAuditLogsAction(
  page = 1,
  pageSize = 25
): Promise<{
  logs: AdminBusinessAuditRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  await requireAdmin();
  const supabase = await createClient();

  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(1, pageSize));
  const from = (safePage - 1) * safePageSize;
  const to = from + safePageSize - 1;

  const { data, count, error } = await supabase
    .from("admin_business_audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(
      `Database error fetching business audit logs: ${error.message}`
    );
  }

  return {
    logs: (data || []) as AdminBusinessAuditRecord[],
    totalCount: count ?? 0,
    page: safePage,
    pageSize: safePageSize,
  };
}
