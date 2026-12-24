"use server";

import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { getVerifiedAuthUser, getVerifiedUserProfile } from "@/lib/supabase/authCache";
import { getCachedPublishedArtistShowcase } from "@/lib/data/artists";
import {
  revalidateArtistAccessRoutes,
  revalidatePublicArtistCatalog,
} from "@/lib/revalidate/publicCache";
import { validateInstagramUrl, validateYouTubeUrl } from "@/lib/utils/socialUrls";
import {
  parseGoogleDriveVideoUrl,
  parseYouTubeVideoUrl,
  type PortfolioMediaType,
} from "@/lib/utils/mediaUrls";

export interface ArtistProfileData {
  id: string;
  stage_name: string;
  slug: string;
  category: string;
  country: string;
  state: string | null;
  city: string;
  bio: string | null;
  experience_years: number;
  genres: string[];
  specialities: string[];
  languages: string[];
  performance_types: string[];
  technical_requirements?: string[];
  starting_price: number | null;
  pricing_unit: "per hour" | "per performance" | "per event";
  profile_image_url: string | null;
  cover_image_url: string | null;
  instagram_url: string | null;
  youtube_url: string | null;
  facebook_url: string | null;
  website_url: string | null;
  profile_status: "draft" | "published" | "suspended" | "pending_review" | "rejected";
  rejection_reason: string | null;  // Also used as suspension_reason contextually
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface PortfolioItemData {
  id: string;
  artist_id: string;
  title: string;
  description: string | null;
  media_type: PortfolioMediaType;
  media_url: string;
  thumbnail_url: string | null;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface ArtistProfileResponse {
  success: boolean;
  message?: string;
  profile?: ArtistProfileData | null;
  portfolio?: PortfolioItemData[];
}

/**
 * Shared server-side artist verification helper.
 * Uses per-request React.cache() verification — verifies authenticated Supabase user
 * AND confirms role === 'artist' in public.profiles.
 */
async function requireArtistActionSession() {
  if (!isSupabaseConfigured()) {
    return { supabase: null, user: null, message: "Database not configured." };
  }

  const verified = await getVerifiedUserProfile();
  if (!verified) {
    return { supabase: null, user: null, message: "Unauthorized. Please log in." };
  }

  if (verified.profile.role !== "artist") {
    return {
      supabase: verified.supabase,
      user: null,
      message: "Artist account required.",
    };
  }

  return { supabase: verified.supabase, user: verified.user, message: null };
}

function normalizeOptionalHttpUrl(
  url: string | null | undefined,
  fieldLabel = "URL"
): { valid: boolean; value: string | null; error?: string } {
  const trimmed = url?.trim() || "";
  if (!trimmed) {
    return { valid: true, value: null };
  }
  if (trimmed.startsWith("/")) {
    return { valid: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return { valid: true, value: trimmed };
    }
  } catch {
    // Handled below
  }
  return {
    valid: false,
    value: null,
    error: `${fieldLabel} must start with https:// or http://.`,
  };
}

/**
 * Fetch the current authenticated artist's private profile & portfolio
 */
export async function getArtistProfile(): Promise<ArtistProfileResponse> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Authentication required." };
  }

  const [{ data: profile, error }, { data: items }] = await Promise.all([
    supabase
      .from("artist_profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("portfolio_items")
      .select("*")
      .eq("artist_id", user.id)
      .order("display_order", { ascending: true }),
  ]);

  if (error) {
    return { success: false, message: error.message };
  }

  const portfolio: PortfolioItemData[] = profile
    ? (items as PortfolioItemData[]) || []
    : [];

  return {
    success: true,
    profile: (profile as ArtistProfileData) || null,
    portfolio,
  };
}

/**
 * Save / Update artist profile draft
 */
export async function saveArtistProfile(
  formData: Partial<ArtistProfileData>
): Promise<ArtistProfileResponse> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Unauthorized. Please log in." };
  }

  // Block suspended artists from editing (defense-in-depth; DB trigger also enforces this)
  const { data: existingCheck } = await supabase
    .from("artist_profiles")
    .select("profile_status, slug")
    .eq("id", user.id)
    .maybeSingle();

  if (existingCheck?.profile_status === "suspended") {
    return { success: false, message: "Your profile is suspended. Contact support for assistance." };
  }

  // Validate required minimums for saving draft
  if (!formData.stage_name?.trim()) {
    return { success: false, message: "Artist or stage name is required." };
  }
  if (!formData.category?.trim()) {
    return { success: false, message: "Please select an artist category." };
  }
  if (!formData.city?.trim()) {
    return { success: false, message: "City location is required." };
  }

  const profileImageCheck = normalizeOptionalHttpUrl(formData.profile_image_url, "Profile photo URL");
  if (!profileImageCheck.valid) {
    return { success: false, message: profileImageCheck.error || "Invalid profile photo URL." };
  }

  const coverImageCheck = normalizeOptionalHttpUrl(formData.cover_image_url, "Cover banner URL");
  if (!coverImageCheck.valid) {
    return { success: false, message: coverImageCheck.error || "Invalid cover banner URL." };
  }

  // Validate and normalize Instagram and YouTube URLs if provided
  let normalizedInstagramUrl: string | null = null;
  if (formData.instagram_url && formData.instagram_url.trim()) {
    const igCheck = validateInstagramUrl(formData.instagram_url);
    if (!igCheck.isValid) {
      return { success: false, message: igCheck.error || "Invalid Instagram URL." };
    }
    normalizedInstagramUrl = igCheck.normalized;
  }

  let normalizedYouTubeUrl: string | null = null;
  if (formData.youtube_url && formData.youtube_url.trim()) {
    const ytCheck = validateYouTubeUrl(formData.youtube_url);
    if (!ytCheck.isValid) {
      return { success: false, message: ytCheck.error || "Invalid YouTube URL." };
    }
    normalizedYouTubeUrl = ytCheck.normalized;
  }

  // Sanitize data: Never permit passing is_verified or suspended status.
  // Preserve existing DB 'published' / 'pending_review' status cleanly without requiring caller to pass it.
  const preservedStatuses: string[] = ["published", "pending_review"];
  const requestedStatus = formData.profile_status;
  const resolvedStatus =
    existingCheck?.profile_status && preservedStatuses.includes(existingCheck.profile_status)
      ? existingCheck.profile_status
      : requestedStatus && preservedStatuses.includes(requestedStatus)
        ? requestedStatus
        : "draft";

  const payload = {
    id: user.id,
    stage_name: formData.stage_name.trim(),
    category: formData.category.trim(),
    country: formData.country?.trim() || "India",
    state: formData.state?.trim() || null,
    city: formData.city.trim(),
    bio: formData.bio?.trim() || null,
    experience_years: Math.max(0, Number(formData.experience_years) || 0),
    genres: formData.genres || [],
    specialities: formData.specialities || [],
    languages: formData.languages || [],
    performance_types: formData.performance_types || [],
    technical_requirements: formData.technical_requirements || [],
    starting_price: formData.starting_price ? Number(formData.starting_price) : null,
    pricing_unit: formData.pricing_unit || "per performance",
    profile_image_url: profileImageCheck.value,
    cover_image_url: coverImageCheck.value,
    instagram_url: normalizedInstagramUrl,
    youtube_url: normalizedYouTubeUrl,
    facebook_url: formData.facebook_url?.trim() || null,
    website_url: formData.website_url?.trim() || null,
    profile_status: resolvedStatus,
  };

  let { data: updated, error } = await supabase
    .from("artist_profiles")
    .upsert(payload, { onConflict: "id" })
    .select()
    .single();

  // Graceful fallback if technical_requirements column has not been added to Supabase yet
  if (error && error.message?.includes("technical_requirements")) {
    const fallbackPayload = { ...payload };
    delete (fallbackPayload as { technical_requirements?: unknown }).technical_requirements;
    const retry = await supabase
      .from("artist_profiles")
      .upsert(fallbackPayload, { onConflict: "id" })
      .select()
      .single();
    updated = retry.data;
    error = retry.error;
  }

  if (error) {
    return { success: false, message: error.message };
  }

  const savedProfile = updated as ArtistProfileData;
  if (savedProfile?.profile_status === "published") {
    revalidatePublicArtistCatalog(savedProfile.slug);
  }
  revalidateArtistAccessRoutes();

  return {
    success: true,
    message: "Profile draft saved successfully.",
    profile: savedProfile,
  };
}

/**
 * Scope-isolated media update: persists uploaded profile/cover photo URLs
 * on an existing artist profile WITHOUT touching or overwriting unsaved form fields.
 */
export async function updateArtistProfileMedia(media: {
  profile_image_url?: string | null;
  cover_image_url?: string | null;
}): Promise<{
  success: boolean;
  persisted: boolean;
  needsProfileDraft?: boolean;
  message: string;
  profile?: ArtistProfileData | null;
}> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return {
      success: false,
      persisted: false,
      message: message || "Unauthorized. Please log in.",
    };
  }

  const hasProfileKey = Object.prototype.hasOwnProperty.call(media, "profile_image_url");
  const hasCoverKey = Object.prototype.hasOwnProperty.call(media, "cover_image_url");
  if (!hasProfileKey && !hasCoverKey) {
    return { success: false, persisted: false, message: "No image update supplied." };
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("artist_profiles")
    .select("id, slug, profile_status")
    .eq("id", user.id)
    .maybeSingle();

  if (fetchErr) {
    return { success: false, persisted: false, message: fetchErr.message };
  }

  if (!existing) {
    return {
      success: true,
      persisted: false,
      needsProfileDraft: true,
      message:
        "Image uploaded to storage! Fill in Stage Name, Category, and City, then click 'Save Draft' or 'Publish Profile' to save your profile.",
    };
  }

  if (existing.profile_status === "suspended") {
    return {
      success: false,
      persisted: false,
      message: "Your profile is suspended. Contact support for assistance.",
    };
  }

  const updateFields: Record<string, string | null> = {};
  if (hasProfileKey) {
    const check = normalizeOptionalHttpUrl(media.profile_image_url, "Profile photo URL");
    if (!check.valid) {
      return {
        success: false,
        persisted: false,
        message: check.error || "Invalid profile photo URL.",
      };
    }
    updateFields.profile_image_url = check.value;
  }

  if (hasCoverKey) {
    const check = normalizeOptionalHttpUrl(media.cover_image_url, "Cover banner URL");
    if (!check.valid) {
      return {
        success: false,
        persisted: false,
        message: check.error || "Invalid cover banner URL.",
      };
    }
    updateFields.cover_image_url = check.value;
  }

  const { data: updated, error: updateErr } = await supabase
    .from("artist_profiles")
    .update(updateFields)
    .eq("id", user.id)
    .select()
    .single();

  if (updateErr) {
    return { success: false, persisted: false, message: updateErr.message };
  }

  if (existing.profile_status === "published") {
    revalidatePublicArtistCatalog(existing.slug);
  }
  revalidateArtistAccessRoutes();

  return {
    success: true,
    persisted: true,
    profile: updated as ArtistProfileData,
    message: "Photo saved to your profile without altering unsaved form edits.",
  };
}

/**
 * Publish the artist's profile (self-publishing).
 * Validates mandatory fields at application level (friendly errors).
 * The database trigger enforce_publication_requirements also validates
 * at DB level, preventing bypass via direct API calls.
 */
export async function publishProfile(): Promise<{
  success: boolean;
  message: string;
  profile?: ArtistProfileData | null;
}> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Unauthorized. Please log in." };
  }

  // 1. Fetch current profile to validate completeness
  const { data: profile, error: fetchErr } = await supabase
    .from("artist_profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (fetchErr || !profile) {
    return {
      success: false,
      message: "Please complete and save your profile details before publishing.",
    };
  }

  // 2. Block suspended profiles (defense-in-depth; DB trigger also enforces)
  if (profile.profile_status === "suspended") {
    return {
      success: false,
      message: "Your profile is suspended. Contact support for assistance.",
    };
  }

  // 3. Block already-published profiles
  if (profile.profile_status === "published") {
    return {
      success: false,
      message: "Your profile is already published.",
      profile: profile as ArtistProfileData,
    };
  }

  // 4. Validate required fields for publication (friendly error messages)
  if (!profile.stage_name || !profile.category || !profile.city) {
    return {
      success: false,
      message: "Stage name, category, and city are required before publishing.",
    };
  }
  if (!profile.bio || profile.bio.length < 30) {
    return {
      success: false,
      message: "Please provide a biography of at least 30 characters describing your talent.",
    };
  }
  if (!profile.starting_price || profile.starting_price <= 0) {
    return {
      success: false,
      message: "Please set your starting performance fee before publishing.",
    };
  }

  // 5. Set profile to published
  const { data: updated, error: updateErr } = await supabase
    .from("artist_profiles")
    .update({ profile_status: "published" })
    .eq("id", user.id)
    .select()
    .single();

  if (updateErr) {
    return { success: false, message: updateErr.message };
  }

  const publishedProfile = (updated || {
    ...profile,
    profile_status: "published",
  }) as ArtistProfileData;

  revalidatePublicArtistCatalog(publishedProfile.slug);
  revalidateArtistAccessRoutes();

  return {
    success: true,
    message: "Your profile is now live! It will appear in Discover Artists.",
    profile: publishedProfile,
  };
}

/**
 * Unpublish the artist's profile (voluntarily take offline).
 * Sets profile_status back to 'draft'. Preserves all data.
 */
export async function unpublishProfile(): Promise<{
  success: boolean;
  message: string;
  profile?: ArtistProfileData | null;
}> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Unauthorized. Please log in." };
  }

  // 1. Fetch current profile
  const { data: profile, error: fetchErr } = await supabase
    .from("artist_profiles")
    .select("profile_status, slug")
    .eq("id", user.id)
    .single();

  if (fetchErr || !profile) {
    return { success: false, message: "Profile not found." };
  }

  // 2. Only published profiles can be unpublished
  if (profile.profile_status !== "published") {
    return {
      success: false,
      message: "Only published profiles can be unpublished.",
    };
  }

  // 3. Set back to draft
  const { data: updated, error: updateErr } = await supabase
    .from("artist_profiles")
    .update({ profile_status: "draft" })
    .eq("id", user.id)
    .select()
    .single();

  if (updateErr) {
    return { success: false, message: updateErr.message };
  }

  revalidatePublicArtistCatalog(profile.slug);
  revalidateArtistAccessRoutes();

  return {
    success: true,
    message: "Your profile has been unpublished and is now a private draft.",
    profile: (updated as ArtistProfileData) || null,
  };
}

const getPublicArtistBySlugCached = cache(
  async (
    slug: string
  ): Promise<{
    profile: ArtistProfileData | null;
    portfolio: PortfolioItemData[];
    isOwnerPreview: boolean;
  }> => {
    if (!isSupabaseConfigured() || !slug) {
      return { profile: null, portfolio: [], isOwnerPreview: false };
    }

    // 1. Fast path: Serve published profiles from shared cookie-less `"use cache"`
    const cachedShowcase = await getCachedPublishedArtistShowcase(slug);
    if (cachedShowcase?.profile) {
      return {
        profile: cachedShowcase.profile as unknown as ArtistProfileData,
        portfolio: cachedShowcase.portfolio as unknown as PortfolioItemData[],
        isOwnerPreview: false,
      };
    }

    // 2. Unpublished/draft preview or missing slug: skip DB query for unauthenticated visitors
    const authCtx = await getVerifiedAuthUser();
    if (!authCtx || !authCtx.user) {
      return { profile: null, portfolio: [], isOwnerPreview: false };
    }

    const verified = await getVerifiedUserProfile();
    if (!verified || verified.profile.role !== "artist") {
      return { profile: null, portfolio: [], isOwnerPreview: false };
    }

    const { supabase, user } = verified;
    const { data: profile } = await supabase
      .from("artist_profiles")
      .select("*")
      .eq("slug", slug)
      .eq("id", user.id)
      .maybeSingle();

    if (!profile) {
      return { profile: null, portfolio: [], isOwnerPreview: false };
    }

    const { data: items } = await supabase
      .from("portfolio_items")
      .select("*")
      .eq("artist_id", profile.id)
      .order("display_order", { ascending: true });

    return {
      profile: profile as ArtistProfileData,
      portfolio: (items as PortfolioItemData[]) || [],
      isOwnerPreview: profile.profile_status !== "published",
    };
  }
);

/**
 * Fetch a public artist profile by slug with preview support for the owner.
 * Deduplicated per-request (`React.cache`) across `generateMetadata` and page render.
 */
export async function getPublicArtistBySlug(slug: string): Promise<{
  profile: ArtistProfileData | null;
  portfolio: PortfolioItemData[];
  isOwnerPreview: boolean;
}> {
  return getPublicArtistBySlugCached(slug);
}

const ALLOWED_PORTFOLIO_MEDIA_TYPES = new Set<PortfolioMediaType>([
  "image",
  "youtube",
  "gdrive",
  "audio",
  "link",
]);

function validatePortfolioMediaEntry(
  mediaType: PortfolioMediaType,
  rawUrl: string
): { valid: boolean; normalizedUrl?: string; error?: string } {
  if (!ALLOWED_PORTFOLIO_MEDIA_TYPES.has(mediaType)) {
    return { valid: false, error: "Unsupported portfolio media type." };
  }

  if (mediaType === "youtube") {
    const parsed = parseYouTubeVideoUrl(rawUrl);
    if (!parsed.isValid || !parsed.embedUrl) {
      return {
        valid: false,
        error:
          parsed.error ||
          "Please provide a valid YouTube video URL (arbitrary hosts are not allowed).",
      };
    }
    return { valid: true, normalizedUrl: parsed.embedUrl };
  }

  if (mediaType === "gdrive") {
    const parsed = parseGoogleDriveVideoUrl(rawUrl);
    if (!parsed.isValid || !parsed.previewUrl) {
      return {
        valid: false,
        error:
          parsed.error ||
          "Please provide a valid Google Drive file URL (https://drive.google.com/file/d/.../view).",
      };
    }
    return { valid: true, normalizedUrl: parsed.previewUrl };
  }

  const urlCheck = normalizeOptionalHttpUrl(rawUrl, "Media URL");
  if (!urlCheck.valid || !urlCheck.value) {
    return {
      valid: false,
      error: urlCheck.error || "Please provide a valid URL starting with https://.",
    };
  }

  return { valid: true, normalizedUrl: urlCheck.value };
}

/**
 * Add a new portfolio item (image, youtube, gdrive, audio, or link)
 */
export async function addPortfolioItem(item: {
  title: string;
  description?: string;
  media_type: PortfolioMediaType;
  media_url: string;
  thumbnail_url?: string;
}): Promise<{ success: boolean; message?: string; item?: PortfolioItemData }> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Unauthorized." };
  }

  const { data: artistProfile } = await supabase
    .from("artist_profiles")
    .select("id, profile_status, slug")
    .eq("id", user.id)
    .maybeSingle();

  if (!artistProfile) {
    return {
      success: false,
      message:
        "Please complete and save your Basic Stage Identity draft (Stage Name, Category, City) before adding portfolio items.",
    };
  }

  // Block suspended artists (defense-in-depth; RLS also enforces)
  if (artistProfile.profile_status === "suspended") {
    return { success: false, message: "Your profile is suspended. Contact support for assistance." };
  }

  if (!item.title?.trim() || !item.media_url?.trim()) {
    return { success: false, message: "Title and media URL are required." };
  }

  if (item.title.trim().length > 160) {
    return { success: false, message: "Item title must be 160 characters or fewer." };
  }

  const validated = validatePortfolioMediaEntry(item.media_type, item.media_url);
  if (!validated.valid || !validated.normalizedUrl) {
    return {
      success: false,
      message: validated.error || "Please provide a valid media URL.",
    };
  }

  const normalizedUrl = validated.normalizedUrl;
  const stripQuery = (u: string) => {
    const idx = u.indexOf("?");
    return idx === -1 ? u : u.slice(0, idx);
  };

  // Prevent duplicate portfolio records referencing the same uploaded image or video link
  const { data: existingItems } = await supabase
    .from("portfolio_items")
    .select("id, media_url, media_type, display_order")
    .eq("artist_id", user.id);

  const normalizedBase = stripQuery(normalizedUrl);
  if (
    (item.media_type === "image" &&
      (existingItems || []).some(
        (existing) =>
          existing.media_type === "image" &&
          stripQuery(existing.media_url) === normalizedBase
      )) ||
    ((item.media_type === "youtube" || item.media_type === "gdrive") &&
      (existingItems || []).some(
        (existing) =>
          existing.media_type === item.media_type &&
          existing.media_url === normalizedUrl
      ))
  ) {
    return {
      success: false,
      message:
        item.media_type === "image"
          ? "This photo is already in your portfolio showcase."
          : "This video is already in your portfolio showcase.",
    };
  }

  const nextDisplayOrder =
    (existingItems || []).reduce(
      (max, curr) => Math.max(max, Number(curr.display_order || 0)),
      0
    ) + 1;

  const { data, error } = await supabase
    .from("portfolio_items")
    .insert({
      artist_id: user.id,
      title: item.title.trim(),
      description: item.description?.trim() || null,
      media_type: item.media_type,
      media_url: normalizedUrl,
      thumbnail_url: item.thumbnail_url?.trim() || null,
      display_order: nextDisplayOrder,
    })
    .select()
    .single();

  if (error) {
    return { success: false, message: error.message };
  }

  revalidatePublicArtistCatalog(artistProfile.slug);
  revalidateArtistAccessRoutes();

  return {
    success: true,
    message: "Portfolio item added successfully.",
    item: data as PortfolioItemData,
  };
}

/**
 * Update title, optional description, and URL of an existing portfolio item owned by the current artist.
 */
export async function updatePortfolioItem(
  itemId: string,
  updates: {
    title: string;
    description?: string;
    media_url?: string;
  }
): Promise<{ success: boolean; message?: string; item?: PortfolioItemData }> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Unauthorized." };
  }

  const { data: artistProfile } = await supabase
    .from("artist_profiles")
    .select("id, profile_status, slug")
    .eq("id", user.id)
    .maybeSingle();

  if (!artistProfile) {
    return { success: false, message: "Artist profile not found." };
  }

  if (artistProfile.profile_status === "suspended") {
    return {
      success: false,
      message: "Your profile is suspended. Contact support for assistance.",
    };
  }

  const trimmedTitle = updates.title?.trim() || "";
  if (!trimmedTitle) {
    return { success: false, message: "Item title is required." };
  }
  if (trimmedTitle.length > 160) {
    return { success: false, message: "Item title must be 160 characters or fewer." };
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("portfolio_items")
    .select("*")
    .eq("id", itemId)
    .eq("artist_id", user.id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { success: false, message: "Portfolio item not found." };
  }

  const existingMediaType = existing.media_type as PortfolioMediaType;
  let nextMediaUrl = existing.media_url as string;

  if (updates.media_url !== undefined) {
    const trimmedUrl = updates.media_url.trim();
    if (!trimmedUrl) {
      return { success: false, message: "Media URL cannot be empty." };
    }
    const validated = validatePortfolioMediaEntry(existingMediaType, trimmedUrl);
    if (!validated.valid || !validated.normalizedUrl) {
      return {
        success: false,
        message: validated.error || "Please provide a valid media URL.",
      };
    }
    nextMediaUrl = validated.normalizedUrl;
  }

  const { data: updated, error: updateErr } = await supabase
    .from("portfolio_items")
    .update({
      title: trimmedTitle,
      description: updates.description?.trim() || null,
      media_url: nextMediaUrl,
    })
    .eq("id", itemId)
    .eq("artist_id", user.id)
    .select()
    .single();

  if (updateErr || !updated) {
    return {
      success: false,
      message: updateErr?.message || "Failed to update portfolio item.",
    };
  }

  revalidatePublicArtistCatalog(artistProfile.slug);
  revalidateArtistAccessRoutes();

  return {
    success: true,
    message: "Portfolio item updated.",
    item: updated as PortfolioItemData,
  };
}

/**
 * Delete a portfolio item owned by the current artist
 */
export async function deletePortfolioItem(
  itemId: string
): Promise<{ success: boolean; message?: string }> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Unauthorized." };
  }

  // Block suspended artists (defense-in-depth; RLS also enforces)
  const { data: suspCheck } = await supabase
    .from("artist_profiles")
    .select("profile_status, slug")
    .eq("id", user.id)
    .maybeSingle();
  if (suspCheck?.profile_status === "suspended") {
    return { success: false, message: "Your profile is suspended. Contact support for assistance." };
  }

  const { error } = await supabase
    .from("portfolio_items")
    .delete()
    .eq("id", itemId)
    .eq("artist_id", user.id);

  if (error) {
    return { success: false, message: error.message };
  }

  revalidatePublicArtistCatalog(suspCheck?.slug);
  revalidateArtistAccessRoutes();

  return { success: true, message: "Portfolio item removed." };
}

/**
 * Reorder portfolio items
 */
export async function reorderPortfolioItems(
  orderedIds: string[]
): Promise<{ success: boolean; message?: string }> {
  if (orderedIds.length === 0) {
    return { success: false, message: "Invalid request." };
  }

  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Unauthorized." };
  }

  const { data: artistProfile } = await supabase
    .from("artist_profiles")
    .select("profile_status, slug")
    .eq("id", user.id)
    .maybeSingle();
  if (artistProfile?.profile_status === "suspended") {
    return { success: false, message: "Your profile is suspended. Contact support for assistance." };
  }

  // Update display_order for each item in parallel
  const results = await Promise.all(
    orderedIds.map((id, index) =>
      supabase
        .from("portfolio_items")
        .update({ display_order: index + 1 })
        .eq("id", id)
        .eq("artist_id", user.id)
    )
  );

  const failed = results.find((r) => r.error);
  if (failed?.error) {
    return { success: false, message: failed.error.message };
  }

  revalidatePublicArtistCatalog(artistProfile?.slug);
  revalidateArtistAccessRoutes();

  return { success: true, message: "Portfolio order updated." };
}

