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
  media_type: "image" | "youtube" | "audio" | "link";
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
    .select("profile_status")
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

  // Sanitize data: Never permit passing is_verified or suspended status
  // Preserve published/legacy status for live profiles; default to draft for new/draft
  const preservedStatuses: string[] = ["published", "pending_review"];
  const currentStatus = formData.profile_status;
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
    profile_image_url: formData.profile_image_url || null,
    cover_image_url: formData.cover_image_url || null,
    instagram_url: normalizedInstagramUrl,
    youtube_url: normalizedYouTubeUrl,
    facebook_url: formData.facebook_url?.trim() || null,
    website_url: formData.website_url?.trim() || null,
    // Preserve published/legacy status; default to draft for new or draft profiles
    profile_status: currentStatus && preservedStatuses.includes(currentStatus) ? currentStatus : "draft",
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
 * Publish the artist's profile (self-publishing).
 * Validates mandatory fields at application level (friendly errors).
 * The database trigger enforce_publication_requirements also validates
 * at DB level, preventing bypass via direct API calls.
 */
export async function publishProfile(): Promise<{
  success: boolean;
  message: string;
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
  const { error: updateErr } = await supabase
    .from("artist_profiles")
    .update({ profile_status: "published" })
    .eq("id", user.id);

  if (updateErr) {
    return { success: false, message: updateErr.message };
  }

  revalidatePublicArtistCatalog(profile.slug);
  revalidateArtistAccessRoutes();

  return {
    success: true,
    message: "Your profile is now live! It will appear in Discover Artists.",
  };
}

/**
 * Unpublish the artist's profile (voluntarily take offline).
 * Sets profile_status back to 'draft'. Preserves all data.
 */
export async function unpublishProfile(): Promise<{
  success: boolean;
  message: string;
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
  const { error: updateErr } = await supabase
    .from("artist_profiles")
    .update({ profile_status: "draft" })
    .eq("id", user.id);

  if (updateErr) {
    return { success: false, message: updateErr.message };
  }

  revalidatePublicArtistCatalog(profile.slug);
  revalidateArtistAccessRoutes();

  return {
    success: true,
    message: "Your profile has been unpublished and is now a private draft.",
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

/**
 * Add a new portfolio item (image, youtube, audio, or link)
 */
export async function addPortfolioItem(item: {
  title: string;
  description?: string;
  media_type: "image" | "youtube" | "audio" | "link";
  media_url: string;
  thumbnail_url?: string;
}): Promise<{ success: boolean; message?: string; item?: PortfolioItemData }> {
  const { supabase, user, message } = await requireArtistActionSession();
  if (!supabase || !user) {
    return { success: false, message: message || "Unauthorized." };
  }

  // Block suspended artists (defense-in-depth; RLS also enforces)
  const { data: suspCheck } = await supabase
    .from("artist_profiles")
    .select("profile_status")
    .eq("id", user.id)
    .maybeSingle();
  if (suspCheck?.profile_status === "suspended") {
    return { success: false, message: "Your profile is suspended. Contact support for assistance." };
  }

  if (!item.title?.trim() || !item.media_url?.trim()) {
    return { success: false, message: "Title and media URL are required." };
  }

  // Count existing items to set display_order
  const { count } = await supabase
    .from("portfolio_items")
    .select("*", { count: "exact", head: true })
    .eq("artist_id", user.id);

  const { data, error } = await supabase
    .from("portfolio_items")
    .insert({
      artist_id: user.id,
      title: item.title.trim(),
      description: item.description?.trim() || null,
      media_type: item.media_type,
      media_url: item.media_url.trim(),
      thumbnail_url: item.thumbnail_url?.trim() || null,
      display_order: (count || 0) + 1,
    })
    .select()
    .single();

  if (error) {
    return { success: false, message: error.message };
  }

  revalidatePublicArtistCatalog();

  return {
    success: true,
    message: "Portfolio item added successfully.",
    item: data as PortfolioItemData,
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
    .select("profile_status")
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

  revalidatePublicArtistCatalog();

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

  // Update display_order for each item in parallel
  await Promise.all(
    orderedIds.map((id, index) =>
      supabase
        .from("portfolio_items")
        .update({ display_order: index + 1 })
        .eq("id", id)
        .eq("artist_id", user.id)
    )
  );

  revalidatePublicArtistCatalog();

  return { success: true, message: "Portfolio order updated." };
}

