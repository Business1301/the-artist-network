"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import type { AdminActionResult } from "@/app/actions/admin";
import { adminModerateBusinessSchema } from "@/lib/gigs/schemas";
import type {
  AdminBusinessAuditRecord,
  AdminBusinessModerationAction,
  AdminBusinessModerationItem,
} from "@/lib/gigs/types";
import { formatZodErrors } from "@/lib/auth/actionSession";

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
