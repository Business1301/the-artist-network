"use server";

import { revalidatePath } from "next/cache";
import {
  formatZodErrors,
  isValidUuid,
  requireRoleActionSession,
} from "@/lib/auth/actionSession";
import {
  requestBusinessPartnershipSchema,
  setArtistDirectoryVisibilitySchema,
  setBusinessPartnershipVisibilitySchema,
  submitBusinessVerificationSchema,
  updateBusinessProfileSchema,
  VERIFICATION_DOC_PATH_REGEX,
  type RequestBusinessPartnershipInput,
  type SetArtistDirectoryVisibilityInput,
  type SetBusinessPartnershipVisibilityInput,
  type SubmitBusinessVerificationInput,
  type UpdateBusinessProfileInput,
} from "@/lib/gigs/schemas";
import type {
  ActiveBusinessForArtist,
  ArtistVisibleGig,
  BusinessDirectoryFilterParams,
  BusinessOwnProfile,
  BusinessPublicProfile,
  BusinessVerificationApplication,
  GigActionResult,
} from "@/lib/gigs/types";

function parseDirectoryRpcError(
  error: { message?: string } | null,
  fallback: string
): string {
  const msg = error?.message || "";
  if (
    msg.includes("Authentication required") ||
    msg.includes("Access Denied") ||
    msg.includes("Action Denied") ||
    msg.includes("Invalid input") ||
    msg.includes("Invalid state") ||
    msg.includes("Business profile not found") ||
    msg.includes("already Verified") ||
    msg.includes("already pending")
  ) {
    return msg;
  }
  return fallback;
}

/* ============================================================================
 * ARTIST ACTIONS — Business Directory & Profile Discovery
 * ============================================================================ */

export async function getArtistBusinessDirectoryAction(
  filters: BusinessDirectoryFilterParams = {}
): Promise<GigActionResult<ActiveBusinessForArtist[]>> {
  const session = await requireRoleActionSession("artist", {
    unauthMsg: "Please log in as an Artist to browse registered Businesses.",
    wrongRoleMsg:
      "Access Denied: The Business Directory is exclusively accessible to registered Artist accounts.",
  });
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const { data, error } = await session.supabase.rpc(
    "get_artist_business_directory",
    {
      p_search: filters.search?.trim() || null,
      p_category: filters.category?.trim() || null,
      p_city: filters.city?.trim() || null,
      p_has_open_gigs: filters.hasOpenGigs === true ? true : null,
      p_limit: 50,
      p_offset: 0,
    }
  );

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(error, "Unable to load business directory."),
    };
  }

  return {
    success: true,
    data: (data || []) as ActiveBusinessForArtist[],
  };
}

export async function getArtistBusinessProfileAction(
  slug: string
): Promise<GigActionResult<BusinessPublicProfile | null>> {
  const session = await requireRoleActionSession("artist", {
    unauthMsg: "Please log in as an Artist to view Business profiles.",
    wrongRoleMsg:
      "Access Denied: Business profiles are exclusively visible to registered Artist accounts.",
  });
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const cleaned = typeof slug === "string" ? slug.trim() : "";
  if (!cleaned) {
    return { success: true, data: null };
  }

  const { data, error } = await session.supabase.rpc(
    "get_artist_business_profile",
    { p_slug: cleaned }
  );

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(error, "Unable to load business profile."),
    };
  }

  const row = Array.isArray(data) ? data[0] ?? null : data ?? null;
  return {
    success: true,
    data: row as BusinessPublicProfile | null,
  };
}

export async function getArtistBusinessDirectoryGigsAction(
  businessId: string
): Promise<GigActionResult<ArtistVisibleGig[]>> {
  const session = await requireRoleActionSession("artist", {
    unauthMsg: "Please log in as an Artist to view Business gigs.",
    wrongRoleMsg:
      "Access Denied: Business Gigs are exclusively accessible to registered Artist accounts.",
  });
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  if (!isValidUuid(businessId)) {
    return { success: true, data: [] };
  }

  const { data, error } = await session.supabase.rpc(
    "get_artist_business_directory_gigs",
    { p_business_id: businessId.trim() }
  );

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(error, "Unable to load gigs for this business."),
    };
  }

  return {
    success: true,
    data: (data || []) as ArtistVisibleGig[],
  };
}

/* ============================================================================
 * BUSINESS OWNER ACTIONS — Profile Details & Artist Directory Consent Toggle
 * ============================================================================ */

export async function getMyBusinessProfileAction(): Promise<
  GigActionResult<BusinessOwnProfile | null>
> {
  const session = await requireRoleActionSession("business");
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const { data, error } = await session.supabase.rpc("get_my_business_profile");

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(error, "Unable to load your business profile."),
    };
  }

  const row = Array.isArray(data) ? data[0] ?? null : data ?? null;
  return {
    success: true,
    data: row as BusinessOwnProfile | null,
  };
}

export async function updateMyBusinessProfileAction(
  input: UpdateBusinessProfileInput
): Promise<GigActionResult<boolean>> {
  const session = await requireRoleActionSession("business");
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const parsed = updateBusinessProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: "Please fix the highlighted profile fields.",
      validationErrors: formatZodErrors(parsed.error),
    };
  }

  const v = parsed.data;
  const { error } = await session.supabase.rpc("update_my_business_profile", {
    p_business_name: v.businessName,
    p_business_category: v.businessCategory,
    p_city: v.city,
    p_state: v.state,
    p_public_locality: v.publicLocality,
    p_description: v.description,
    p_website_url: v.websiteUrl,
    p_instagram_url: v.instagramUrl,
    p_artist_directory_visible: v.artistDirectoryVisible,
  });

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(error, "Unable to save business profile."),
    };
  }

  revalidatePath("/dashboard/restaurant");
  revalidatePath("/opportunities");
  revalidatePath("/opportunities/businesses");
  revalidatePath("/opportunities/business-gigs");
  revalidatePath("/admin/businesses");
  return {
    success: true,
    message: v.artistDirectoryVisible
      ? "Business profile saved and discoverable in the Artist-only Business Directory."
      : "Business profile saved. Your venue and posted gigs are hidden from Artist discovery; existing records are preserved.",
    data: true,
  };
}

export async function requestBusinessPartnershipAction(
  input: RequestBusinessPartnershipInput
): Promise<GigActionResult<boolean>> {
  const session = await requireRoleActionSession("business");
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const parsed = requestBusinessPartnershipSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: "Please fix the partnership request note.",
      validationErrors: formatZodErrors(parsed.error),
    };
  }

  const { error } = await session.supabase.rpc(
    "request_business_partnership",
    { p_request_note: parsed.data.requestNote }
  );

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(
        error,
        "Unable to submit partnership request."
      ),
    };
  }

  revalidatePath("/dashboard/restaurant");
  revalidatePath("/admin");
  revalidatePath("/admin/businesses");
  return {
    success: true,
    message:
      "Partnership interest submitted! Platform Owner review is required before official partner status is granted.",
    data: true,
  };
}

export async function setBusinessPartnershipVisibilityAction(
  input: SetBusinessPartnershipVisibilityInput
): Promise<GigActionResult<boolean>> {
  const session = await requireRoleActionSession("business");
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const parsed = setBusinessPartnershipVisibilitySchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid partnership visibility settings.",
      validationErrors: formatZodErrors(parsed.error),
    };
  }

  const { error } = await session.supabase.rpc(
    "set_business_partnership_visibility",
    {
      p_partner_opt_in: parsed.data.partnerOptIn,
      p_partner_public_directory_opt_in:
        parsed.data.partnerPublicDirectoryOptIn ?? null,
    }
  );

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(
        error,
        "Unable to update partnership visibility settings."
      ),
    };
  }

  revalidatePath("/dashboard/restaurant");
  revalidatePath("/opportunities");
  revalidatePath("/opportunities/businesses");
  revalidatePath("/opportunities/business-gigs");
  revalidatePath("/admin/businesses");
  return {
    success: true,
    message: parsed.data.partnerOptIn
      ? "Partnership visibility opt-in saved."
      : "Partnership badge visibility withdrawn.",
    data: true,
  };
}

export async function setArtistDirectoryVisibilityAction(
  input: SetArtistDirectoryVisibilityInput
): Promise<GigActionResult<boolean>> {
  const session = await requireRoleActionSession("business");
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const parsed = setArtistDirectoryVisibilitySchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: "Invalid visibility setting.",
      validationErrors: formatZodErrors(parsed.error),
    };
  }

  const { error } = await session.supabase.rpc(
    "set_my_artist_directory_visibility",
    {
      p_visible: parsed.data.visible,
    }
  );

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(
        error,
        "Unable to update Artist Directory visibility."
      ),
    };
  }

  revalidatePath("/dashboard/restaurant");
  revalidatePath("/opportunities");
  revalidatePath("/opportunities/businesses");
  revalidatePath("/opportunities/business-gigs");
  revalidatePath("/admin/businesses");
  return {
    success: true,
    message: parsed.data.visible
      ? "Visible to Artists is now ON. Artists can view your venue profile and gigs."
      : "Visible to Artists is now OFF. Your profile and gigs are hidden from Artist discovery; existing applications and booking records remain preserved.",
    data: true,
  };
}

export async function getMyBusinessVerificationApplicationsAction(): Promise<
  GigActionResult<BusinessVerificationApplication[]>
> {
  const session = await requireRoleActionSession("business");
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const { data, error } = await session.supabase.rpc(
    "get_my_business_verification_applications"
  );

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(
        error,
        "Unable to load your verification applications."
      ),
    };
  }

  return {
    success: true,
    data: (data || []) as BusinessVerificationApplication[],
  };
}

export async function submitBusinessVerificationAction(
  input: SubmitBusinessVerificationInput
): Promise<GigActionResult<string>> {
  const session = await requireRoleActionSession("business");
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const parsed = submitBusinessVerificationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: "Please review the highlighted verification fields.",
      validationErrors: formatZodErrors(parsed.error),
    };
  }

  const v = parsed.data;
  const ownPrefix = `${session.userId}/`;
  if (!v.supportingDocPaths.every((p) => p.startsWith(ownPrefix))) {
    return {
      success: false,
      error:
        "Access Denied: All supporting documents must belong to your own Business verification folder.",
    };
  }

  const { data, error } = await session.supabase.rpc(
    "submit_business_verification",
    {
      p_legal_business_name: v.legalBusinessName,
      p_business_category: v.businessCategory,
      p_registered_city: v.registeredCity,
      p_registered_address: v.registeredAddress,
      p_official_contact_name: v.officialContactName,
      p_official_phone: v.officialPhone,
      p_official_email: v.officialEmail,
      p_registration_type: v.registrationType,
      p_registration_number_ref: v.registrationNumberRef,
      p_supporting_doc_paths: v.supportingDocPaths,
      p_applicant_notes: v.applicantNotes,
    }
  );

  if (error) {
    return {
      success: false,
      error: parseDirectoryRpcError(
        error,
        "Unable to submit your verification application."
      ),
    };
  }

  revalidatePath("/dashboard/restaurant");
  revalidatePath("/admin");
  revalidatePath("/admin/businesses");
  return {
    success: true,
    message:
      "Business verification application submitted! Your status is now Pending Platform Owner review.",
    data: String(data || ""),
  };
}

export async function getMyVerificationDocSignedUrlAction(
  docPath: string
): Promise<GigActionResult<string>> {
  const session = await requireRoleActionSession("business");
  if (!session.authorized) {
    return { success: false, error: session.error };
  }

  const cleaned = docPath.trim();
  if (
    !cleaned ||
    cleaned.includes("..") ||
    cleaned.includes("://") ||
    cleaned.includes("\\") ||
    !VERIFICATION_DOC_PATH_REGEX.test(cleaned) ||
    !cleaned.startsWith(`${session.userId}/`)
  ) {
    return {
      success: false,
      error: "Access Denied: Invalid or unauthorized verification document path.",
    };
  }

  const { data, error } = await session.supabase.storage
    .from("business-verification-docs")
    .createSignedUrl(cleaned, 60);

  if (error || !data?.signedUrl) {
    return {
      success: false,
      error:
        error?.message ||
        "Unable to generate a temporary download link for this document.",
    };
  }

  return {
    success: true,
    data: data.signedUrl,
  };
}
