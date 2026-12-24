"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import type { AdminActionResult } from "@/app/actions/admin";
import { formatZodErrors } from "@/lib/auth/actionSession";
import { adminModerateLocalEventSchema } from "@/lib/events/schemas";
import type { AdminLocalEventItem } from "@/lib/events/types";
import { revalidatePublicLocalEvents } from "@/lib/revalidate/publicCache";

export async function getAdminLocalEventsAction(
  moderationFilter = "all",
  statusFilter = "all"
): Promise<AdminLocalEventItem[]> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("admin_get_local_events", {
    p_moderation: moderationFilter,
    p_status: statusFilter,
  });

  if (error) {
    throw new Error(`Failed to fetch Local Events for admin: ${error.message}`);
  }

  return (data || []) as AdminLocalEventItem[];
}

export async function adminModerateLocalEventAction(input: {
  eventId: string;
  action: "remove_event" | "restore_event";
  reason: string;
  eventSlug?: string | null;
}): Promise<AdminActionResult> {
  await requireAdmin();

  const parsed = adminModerateLocalEventSchema.safeParse({
    eventId: input.eventId,
    action: input.action,
    reason: input.reason,
  });

  if (!parsed.success) {
    const firstMsg =
      Object.values(formatZodErrors(parsed.error)).flat()[0] ||
      "Invalid event moderation request.";
    return { success: false, message: firstMsg };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_moderate_local_event", {
    p_event_id: parsed.data.eventId,
    p_action: parsed.data.action,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return {
      success: false,
      message: error.message || "Failed to moderate Local Event.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/events");
  revalidatePath("/dashboard/artist");
  revalidatePath("/dashboard/restaurant");
  revalidatePublicLocalEvents({ eventSlug: input.eventSlug });

  return {
    success: true,
    message:
      parsed.data.action === "remove_event"
        ? "Event removed from public listings and recorded in audit log."
        : "Event restored and audit log updated.",
  };
}
