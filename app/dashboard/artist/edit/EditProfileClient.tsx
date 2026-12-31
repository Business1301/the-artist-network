"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";

const PortfolioManager = dynamic(
  () => import("@/app/components/PortfolioManager"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl border border-gray-200 p-6 text-xs text-gray-500 shadow-sm">
        Loading portfolio editor…
      </div>
    ),
  }
);
import { createClient } from "@/lib/supabase/client";
import {
  saveArtistProfile,
  publishProfile,
  unpublishProfile,
  updateArtistProfileMedia,
  ArtistProfileData,
  PortfolioItemData,
} from "@/app/actions/artist";
import { uploadArtistMediaImage } from "@/lib/utils/artistMediaUpload";
import { validateInstagramUrl, validateYouTubeUrl } from "@/lib/utils/socialUrls";

interface EditProfileClientProps {
  initialUserId: string;
  initialUserEmail: string | null;
  initialProfile: ArtistProfileData | null;
  initialPortfolio: PortfolioItemData[];
}

const CATEGORIES = [
  "Singers & Vocalists",
  "DJs & Electronic Music",
  "Live Bands & Instrumentalists",
  "Stand-up Comedians",
  "Dancers & Choreographers",
  "Painters & Visual Artists",
  "Magicians & Illusionists",
  "Anchors & Event Hosts",
  "Classical & Folk Artists",
];

const POPULAR_GENRES = [
  "Bollywood",
  "Sufi",
  "Acoustic Pop",
  "EDM & House",
  "Indian Classical",
  "Rock",
  "Indie",
  "Hip-Hop",
  "Ghazal",
  "Jazz & Blues",
];

const POPULAR_SPECIALITIES = [
  "Weddings & Sangeet",
  "Corporate Galas",
  "Club & Lounge Nights",
  "Private Luxury Dinners",
  "College Festivals",
  "Outdoor Concerts",
  "Cocktail Receptions",
];

const POPULAR_LANGUAGES = [
  "Hindi",
  "English",
  "Punjabi",
  "Urdu",
  "Marathi",
  "Gujarati",
  "Tamil",
  "Bengali",
];

const DEFAULT_TECHNICAL_REQUIREMENTS = [
  "PA system: Speakers, amplifiers, and mixers for sound.",
  "Monitors: Stage monitors for band members.",
  "Microphones: For vocals and instruments (with stands).",
  "Instruments: Drums set required on stage.",
  "Power supply: Adequate outlets and extension cords.",
  "Air travel to venue: Flight arrangements for the band and crew.",
];

const COMMON_RIDER_SUGGESTIONS = [
  "PA system (Speakers, amplifiers, mixer)",
  "Stage monitors for band members",
  "Vocal microphones with boom stands",
  "Acoustic drum kit on stage",
  "16A clean power outlets on stage",
  "Dedicated green room with mirror",
  "Flight / travel arrangements for crew",
  "Hotel stay & local airport transfers",
];

export default function EditProfileClient({
  initialUserId,
  initialUserEmail,
  initialProfile,
  initialPortfolio,
}: EditProfileClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Preloaded cleanly from Server Component
  const [isLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Form State — Hydrated directly from SSR initialProfile
  const [stageName, setStageName] = useState(initialProfile?.stage_name || "");
  const [category, setCategory] = useState(initialProfile?.category || "");
  const [city, setCity] = useState(initialProfile?.city || "");
  const [state, setState] = useState(initialProfile?.state || "");
  const [country, setCountry] = useState(initialProfile?.country || "India");
  const [bio, setBio] = useState(initialProfile?.bio || "");
  const [experienceYears, setExperienceYears] = useState<number | "">(
    initialProfile?.experience_years !== null &&
      initialProfile?.experience_years !== undefined
      ? initialProfile.experience_years
      : ""
  );
  const [startingPrice, setStartingPrice] = useState<number | "">(
    initialProfile?.starting_price !== null &&
      initialProfile?.starting_price !== undefined
      ? initialProfile.starting_price
      : ""
  );
  const [pricingUnit, setPricingUnit] = useState<
    "per hour" | "per performance" | "per event"
  >(initialProfile?.pricing_unit || "per performance");
  const [genres, setGenres] = useState<string[]>(initialProfile?.genres || []);
  const [specialities, setSpecialities] = useState<string[]>(
    initialProfile?.specialities || []
  );
  const [languages, setLanguages] = useState<string[]>(
    initialProfile?.languages || []
  );
  const [technicalRequirements, setTechnicalRequirements] = useState<string[]>(
    initialProfile?.technical_requirements || []
  );
  const [customRequirement, setCustomRequirement] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState(
    initialProfile?.profile_image_url || ""
  );
  const [coverImageUrl, setCoverImageUrl] = useState(
    initialProfile?.cover_image_url || ""
  );
  const [instagramUrl, setInstagramUrl] = useState(
    initialProfile?.instagram_url || ""
  );
  const [youtubeUrl, setYoutubeUrl] = useState(initialProfile?.youtube_url || "");
  const [facebookUrl, setFacebookUrl] = useState(
    initialProfile?.facebook_url || ""
  );
  const [websiteUrl, setWebsiteUrl] = useState(initialProfile?.website_url || "");

  // Server Profile State (sync metadata/portfolio when SSR refreshes without overwriting unsaved edits)
  const [existingProfile, setExistingProfile] =
    useState<ArtistProfileData | null>(initialProfile);
  const [prevInitialProfile, setPrevInitialProfile] =
    useState<ArtistProfileData | null>(initialProfile);
  if (initialProfile !== prevInitialProfile) {
    setPrevInitialProfile(initialProfile);
    setExistingProfile(initialProfile);
  }

  const [portfolio, setPortfolio] =
    useState<PortfolioItemData[]>(initialPortfolio);
  const [prevInitialPortfolio, setPrevInitialPortfolio] =
    useState<PortfolioItemData[]>(initialPortfolio);
  if (initialPortfolio !== prevInitialPortfolio) {
    setPrevInitialPortfolio(initialPortfolio);
    setPortfolio(initialPortfolio);
  }
  const userId: string | null = initialUserId;
  const userEmail: string | null = initialUserEmail;
  const [uploadingImage, setUploadingImage] = useState<
    "profile" | "cover" | null
  >(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<string>("");
  const [profilePreviewUrl, setProfilePreviewUrl] = useState<string | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);

  const stageNameInputRef = useRef<HTMLInputElement>(null);
  const categorySelectRef = useRef<HTMLSelectElement>(null);
  const cityInputRef = useRef<HTMLInputElement>(null);
  const bioTextareaRef = useRef<HTMLTextAreaElement>(null);
  const startingPriceInputRef = useRef<HTMLInputElement>(null);
  const statusBannerRef = useRef<HTMLDivElement>(null);

  // Tag inputs
  const [customGenre, setCustomGenre] = useState("");
  const [customSpeciality, setCustomSpeciality] = useState("");

  useEffect(() => {
    return () => {
      if (profilePreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(profilePreviewUrl);
    };
  }, [profilePreviewUrl]);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const setSlotPreview = (type: "profile" | "cover", url: string | null) => {
    const setter = type === "profile" ? setProfilePreviewUrl : setCoverPreviewUrl;
    setter(url);
  };

  // Calculate profile completeness score (0 to 100%) based strictly on completed fields
  const calculateCompleteness = () => {
    let score = 0;
    if (stageName.trim()) score += 15;
    if (category.trim()) score += 10;
    if (city.trim()) score += 10;
    if (bio.trim().length >= 30) score += 20;
    if (startingPrice !== "" && Number(startingPrice) > 0) score += 15;
    if (genres.length > 0) score += 10;
    if (profileImageUrl.trim()) score += 10;
    if (portfolio.length > 0) score += 10;
    return Math.min(score, 100);
  };

  const completeness = calculateCompleteness();

  // Handle image upload to Supabase Storage bucket 'artist-media' with auto-persistence on existing profiles
  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "profile" | "cover"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId || uploadingImage !== null) return;

    const preview = URL.createObjectURL(file);
    setSlotPreview(type, preview);
    setUploadingImage(type);
    setUploadProgress(10);
    setUploadStage("Validating image...");
    setStatusMessage({
      type: "info",
      text: `Uploading ${type === "profile" ? "profile picture" : "cover banner"}...`,
    });

    try {
      const supabase = createClient();
      const uploadRes = await uploadArtistMediaImage({
        supabase,
        userId,
        slot: type,
        file,
        onProgress: (percent, stage) => {
          setUploadProgress(percent);
          setUploadStage(stage);
        },
      });

      if (!uploadRes.success || !uploadRes.publicUrl) {
        setSlotPreview(type, null);
        setStatusMessage({
          type: "error",
          text:
            uploadRes.error ||
            "Image upload failed. You may also paste a direct image URL.",
        });
        return;
      }

      const uploadedUrl = uploadRes.publicUrl;
      if (type === "profile") {
        setProfileImageUrl(uploadedUrl);
      } else {
        setCoverImageUrl(uploadedUrl);
      }
      setSlotPreview(type, null);

      const mediaUpdate =
        type === "profile"
          ? { profile_image_url: uploadedUrl }
          : { cover_image_url: uploadedUrl };

      const persistRes = await updateArtistProfileMedia(mediaUpdate);
      if (!persistRes.success) {
        setStatusMessage({
          type: "error",
          text: `Image uploaded, but could not auto-save to database: ${persistRes.message}. Click Save Draft to retry.`,
        });
        return;
      }

      if (persistRes.persisted && persistRes.profile) {
        setExistingProfile(persistRes.profile);
        setStatusMessage({
          type: "success",
          text: `${
            type === "profile" ? "Profile picture" : "Cover banner"
          } uploaded and saved automatically! Your other unsaved form edits remain intact.`,
        });
        router.refresh();
      } else {
        setStatusMessage({
          type: "success",
          text: `${
            type === "profile" ? "Profile picture" : "Cover banner"
          } uploaded! Fill in Stage Name, Category, and City and click 'Save Draft' to complete saving.`,
        });
      }
    } catch (err: unknown) {
      setSlotPreview(type, null);
      const errMsg = err instanceof Error ? err.message : "Upload failed.";
      setStatusMessage({
        type: "error",
        text: `Image upload failed: ${errMsg}. You may also paste a direct image URL.`,
      });
    } finally {
      setUploadingImage(null);
      setUploadProgress(0);
      setUploadStage("");
    }
  };

  const handleRemoveMedia = (type: "profile" | "cover") => {
    setSlotPreview(type, null);
    if (type === "profile") {
      setProfileImageUrl("");
    } else {
      setCoverImageUrl("");
    }

    if (!existingProfile) {
      setStatusMessage({
        type: "info",
        text: `${type === "profile" ? "Profile picture" : "Cover banner"} cleared from draft.`,
      });
      return;
    }

    startTransition(async () => {
      const res = await updateArtistProfileMedia(
        type === "profile" ? { profile_image_url: null } : { cover_image_url: null }
      );
      if (res.success && res.persisted && res.profile) {
        setExistingProfile(res.profile);
        setStatusMessage({
          type: "success",
          text: `${type === "profile" ? "Profile picture" : "Cover banner"} removed without affecting other edits.`,
        });
        router.refresh();
      } else if (!res.success) {
        setStatusMessage({ type: "error", text: res.message });
      }
    });
  };

  // Tag helper
  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const addCustomItem = (
    list: string[],
    setList: (v: string[]) => void,
    val: string,
    setVal: (v: string) => void
  ) => {
    const clean = val.trim();
    if (clean && !list.includes(clean)) {
      setList([...list, clean]);
      setVal("");
    }
  };

  const handleAddRequirement = (text?: string) => {
    const val = (text || customRequirement).trim();
    if (val && !technicalRequirements.includes(val)) {
      setTechnicalRequirements([...technicalRequirements, val]);
      if (!text) setCustomRequirement("");
    }
  };

  const handleRemoveRequirement = (index: number) => {
    setTechnicalRequirements(technicalRequirements.filter((_, i) => i !== index));
  };

  const handleClearAllRequirements = () => {
    setTechnicalRequirements([]);
  };

  const handleResetDefaultRequirements = () => {
    setTechnicalRequirements([...DEFAULT_TECHNICAL_REQUIREMENTS]);
  };

  const validateBeforeSubmit = (mode: "draft" | "publish"): boolean => {
    const errors: Record<string, string> = {};
    let firstInvalidRef: React.RefObject<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null
    > | null = null;

    if (!stageName.trim()) {
      errors.stage_name = "Artist / stage name is required.";
      firstInvalidRef ||= stageNameInputRef;
    }
    if (!category.trim()) {
      errors.category = "Please select your primary artist category.";
      firstInvalidRef ||= categorySelectRef;
    }
    if (!city.trim()) {
      errors.city = "City / base location is required.";
      firstInvalidRef ||= cityInputRef;
    }

    if (mode === "publish") {
      if (bio.trim().length < 30) {
        errors.bio = "Biography must be at least 30 characters before publishing.";
        firstInvalidRef ||= bioTextareaRef;
      }
      if (startingPrice === "" || Number(startingPrice) <= 0) {
        errors.starting_price = "Starting fee (greater than ₹0) is required before publishing.";
        firstInvalidRef ||= startingPriceInputRef;
      }
    }

    if (instagramUrl.trim()) {
      const igCheck = validateInstagramUrl(instagramUrl);
      if (!igCheck.isValid) {
        errors.instagram_url = igCheck.error || "Invalid Instagram URL.";
      }
    }

    if (youtubeUrl.trim()) {
      const ytCheck = validateYouTubeUrl(youtubeUrl);
      if (!ytCheck.isValid) {
        errors.youtube_url = ytCheck.error || "Invalid YouTube URL.";
      }
    }

    setFieldErrors(errors);
    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const summaryMessage = errors[errorKeys[0]];
      setStatusMessage({
        type: "error",
        text: summaryMessage,
      });
      if (firstInvalidRef?.current) {
        firstInvalidRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        firstInvalidRef.current.focus({ preventScroll: true });
      } else {
        statusBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return false;
    }

    return true;
  };

  // Save Draft
  const handleSaveDraft = () => {
    if (uploadingImage !== null) {
      setStatusMessage({
        type: "info",
        text: "Please wait for your photo upload to finish before saving.",
      });
      return;
    }

    setStatusMessage(null);
    if (!validateBeforeSubmit("draft")) return;

    const wasPublished = existingProfile?.profile_status === "published";

    startTransition(async () => {
      const res = await saveArtistProfile({
        stage_name: stageName,
        category,
        city,
        state,
        country,
        bio,
        experience_years: Number(experienceYears) || 0,
        starting_price: startingPrice ? Number(startingPrice) : null,
        pricing_unit: pricingUnit,
        genres,
        specialities,
        languages,
        technical_requirements: technicalRequirements,
        profile_image_url: profileImageUrl,
        cover_image_url: coverImageUrl,
        instagram_url: instagramUrl,
        youtube_url: youtubeUrl,
        facebook_url: facebookUrl,
        website_url: websiteUrl,
        profile_status: wasPublished ? "published" : "draft",
      });

      if (!res.success) {
        setStatusMessage({ type: "error", text: res.message || "Failed to save profile." });
        statusBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        if (res.profile) {
          setExistingProfile(res.profile);
        }
        setFieldErrors({});
        setStatusMessage({
          type: "success",
          text:
            res.profile?.profile_status === "published" || wasPublished
              ? "Live profile updated successfully!"
              : "Changes saved successfully as a draft! Click 'Publish Profile' when you are ready to go live.",
        });
        router.refresh();
      }
    });
  };

  // Publish Profile immediately (self-publishing)
  const handlePublish = () => {
    if (uploadingImage !== null) {
      setStatusMessage({
        type: "info",
        text: "Please wait for your photo upload to finish before publishing.",
      });
      return;
    }

    setStatusMessage(null);
    if (!validateBeforeSubmit("publish")) return;

    startTransition(async () => {
      // First save current fields cleanly
      const saveRes = await saveArtistProfile({
        stage_name: stageName,
        category,
        city,
        state,
        country,
        bio,
        experience_years: Number(experienceYears) || 0,
        starting_price: startingPrice ? Number(startingPrice) : null,
        pricing_unit: pricingUnit,
        genres,
        specialities,
        languages,
        technical_requirements: technicalRequirements,
        profile_image_url: profileImageUrl,
        cover_image_url: coverImageUrl,
        instagram_url: instagramUrl,
        youtube_url: youtubeUrl,
        facebook_url: facebookUrl,
        website_url: websiteUrl,
      });

      if (!saveRes.success) {
        setStatusMessage({
          type: "error",
          text: saveRes.message || "Failed to update profile before publishing.",
        });
        statusBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      if (saveRes.profile) {
        setExistingProfile(saveRes.profile);
      }

      // Then trigger self-publish
      const pubRes = await publishProfile();
      if (!pubRes.success) {
        setStatusMessage({ type: "error", text: pubRes.message });
        statusBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        setFieldErrors({});
        setStatusMessage({ type: "success", text: pubRes.message });
        if (pubRes.profile) {
          setExistingProfile(pubRes.profile);
        } else if (saveRes.profile) {
          setExistingProfile({ ...saveRes.profile, profile_status: "published" });
        } else {
          setExistingProfile((prev) => (prev ? { ...prev, profile_status: "published" } : null));
        }
        router.refresh();
      }
    });
  };

  // Unpublish Profile (take offline to draft)
  const handleUnpublish = () => {
    setStatusMessage(null);
    startTransition(async () => {
      const unpubRes = await unpublishProfile();
      if (!unpubRes.success) {
        setStatusMessage({ type: "error", text: unpubRes.message });
      } else {
        setStatusMessage({ type: "success", text: unpubRes.message });
        if (unpubRes.profile) {
          setExistingProfile(unpubRes.profile);
        } else {
          setExistingProfile((prev) => (prev ? { ...prev, profile_status: "draft" } : null));
        }
        router.refresh();
      }
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-gray-500 font-semibold">Loading your artist profile...</p>
        </div>
      </div>
    );
  }

  const isSuspended = existingProfile?.profile_status === "suspended";
  const isPublished = existingProfile?.profile_status === "published";
  const isPendingReview = existingProfile?.profile_status === "pending_review";
  const isRejected = existingProfile?.profile_status === "rejected";

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900 pt-20 pb-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* User Status / Account Bar */}
          <div className="mb-6 mt-4 p-4 rounded-2xl bg-white border border-gray-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-gray-700">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>
                Authenticated as <strong className="text-gray-900">{userEmail}</strong> (Artist Account)
              </span>
            </div>
            <div className="flex items-center gap-4">
              <Link
                href="/dashboard/artist"
                className="text-blue-600 hover:text-blue-800 font-bold transition-colors"
              >
                ← Back to Artist Dashboard
              </Link>
            </div>
          </div>

          {/* Status Banners */}
          {statusMessage && (
            <div
              ref={statusBannerRef}
              role="status"
              className={`mb-6 p-4 rounded-2xl text-xs font-medium flex items-center justify-between shadow-sm ${
                statusMessage.type === "success"
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                  : statusMessage.type === "error"
                  ? "bg-rose-50 border border-rose-200 text-rose-800"
                  : "bg-purple-50 border border-purple-200 text-purple-800"
              }`}
            >
              <span>{statusMessage.text}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="text-gray-400 hover:text-gray-700 ml-4 font-bold"
                aria-label="Dismiss notification"
              >
                ✕
              </button>
            </div>
          )}

          {/* REAL ARTIST PROFILE HEADER CARD (matching dashboard) */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm mb-8">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center text-white font-extrabold text-2xl shadow-md flex-shrink-0">
                  {(profilePreviewUrl || profileImageUrl) ? (
                    <SafeOptimizedImage
                      key={profilePreviewUrl || profileImageUrl}
                      src={profilePreviewUrl || profileImageUrl}
                      alt={stageName || "Artist"}
                      width={80}
                      height={80}
                      sizes="80px"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{(stageName || "AN").slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
                      {stageName ? `${stageName} — Profile Editor` : "Artist Profile & Onboarding"}
                    </h1>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                        isPublished
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : isSuspended
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : isPendingReview
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : isRejected
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : "bg-gray-100 text-gray-700 border border-gray-200"
                      }`}
                    >
                      {isPublished
                        ? "● Live on Marketplace"
                        : isSuspended
                        ? "🚫 Suspended by Admin"
                        : isPendingReview
                        ? "⏳ Legacy: In Review"
                        : isRejected
                        ? "⚠️ Changes Needed"
                        : "📝 Draft in Progress"}
                    </span>
                    {existingProfile?.is_verified ? (
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300"
                        title="Your profile is officially verified by platform administration."
                      >
                        <svg className="w-3 h-3 text-emerald-600" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                        Verified Artist
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 text-zinc-700 border border-zinc-200"
                        title="Your profile is published as a community artist. Administrative verification is granted by the platform team."
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" aria-hidden="true" />
                        Not Verified
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-gray-500">
                    {category || "Select a primary category"} • {city || "City not set"}
                    {state ? `, ${state}` : ""}
                  </p>
                  {existingProfile?.slug && (
                    <p className="text-xs text-purple-600 font-medium mt-1">
                      Public Slug: <code className="bg-purple-50 px-2 py-0.5 rounded">/artists/{existingProfile.slug}</code>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                {existingProfile?.slug && (
                  <Link
                    href={`/artists/${existingProfile.slug}`}
                    target="_blank"
                    className="flex-1 md:flex-none text-center px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors"
                  >
                    View Public Profile ↗
                  </Link>
                )}
                <Link
                  href="/dashboard/artist"
                  className="flex-1 md:flex-none text-center px-4 py-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold border border-purple-200 transition-colors"
                >
                  Dashboard Overview
                </Link>
              </div>
            </div>

            {/* Profile Completeness Bar */}
            <div className="mt-6 pt-6 border-t border-gray-100">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-gray-700">Profile Completeness</span>
                <span className="font-bold text-purple-600">{completeness}% Complete</span>
              </div>
              <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
                  style={{ width: `${completeness}%` }}
                />
              </div>
              <p className="text-[11px] text-gray-400 mt-2">
                {isSuspended
                  ? `Suspension reason: ${existingProfile?.rejection_reason || "Violation of marketplace standards."}`
                  : isRejected
                  ? `Review notes: ${existingProfile?.rejection_reason || "Please update your profile details and publish."}`
                  : completeness < 100
                  ? "Tip: Add your stage name, bio (30+ chars), photos, rates, genres, and portfolio to reach 100%."
                  : "Excellent! Your profile is 100% complete and ready to be published."}
              </p>
            </div>
          </div>

          {/* Suspended Alert Banner */}
          {isSuspended && (
            <div className="mb-6 p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 shadow-sm flex items-start gap-4">
              <span className="text-2xl">🚫</span>
              <div>
                <h3 className="text-sm font-bold text-rose-900">Your profile is suspended</h3>
                <p className="text-xs text-rose-700 mt-1 leading-relaxed">
                  {existingProfile?.rejection_reason
                    ? `Administrative note: "${existingProfile.rejection_reason}"`
                    : "An administrator has suspended your account. Editing your profile and portfolio is frozen."}
                </p>
                <p className="text-xs text-rose-600 mt-2 font-semibold">
                  To appeal or request reinstatement, please contact support.
                </p>
              </div>
            </div>
          )}

          <form
            id="artist-profile-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveDraft();
            }}
            className="space-y-8"
          >
            <fieldset disabled={isSuspended} className="space-y-8">
            {/* SECTION 1: Basic Information */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center text-xs font-extrabold">1</span> Basic Stage Identity
              </h2>
              <p className="text-xs text-gray-500 mb-6">
                This is how event planners, restaurants, and clients will recognize you.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Stage Name */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Artist / Stage Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    ref={stageNameInputRef}
                    type="text"
                    value={stageName}
                    onChange={(e) => {
                      clearFieldError("stage_name");
                      setStageName(e.target.value);
                    }}
                    placeholder="e.g. DJ Kabir, Aakash Trio, Maya Sen"
                    aria-invalid={Boolean(fieldErrors.stage_name)}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-white border text-sm text-gray-900 placeholder-gray-400 focus:outline-none transition-colors ${
                      fieldErrors.stage_name
                        ? "border-rose-500 ring-2 ring-rose-500/20"
                        : "border-gray-300 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20"
                    }`}
                  />
                  {fieldErrors.stage_name && (
                    <p className="text-[11px] text-rose-600 font-medium mt-1">
                      {fieldErrors.stage_name}
                    </p>
                  )}
                  {existingProfile?.slug && (
                    <p className="text-[11px] text-gray-500 mt-1">
                      Public Slug: <code className="text-purple-600 font-semibold">/artists/{existingProfile.slug}</code>
                    </p>
                  )}
                </div>

                {/* Primary Category */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Primary Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    ref={categorySelectRef}
                    value={category}
                    onChange={(e) => {
                      clearFieldError("category");
                      setCategory(e.target.value);
                    }}
                    aria-invalid={Boolean(fieldErrors.category)}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-white border text-sm text-gray-900 focus:outline-none transition-colors cursor-pointer ${
                      fieldErrors.category
                        ? "border-rose-500 ring-2 ring-rose-500/20"
                        : "border-gray-300 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20"
                    }`}
                  >
                    <option value="">Select your primary category...</option>
                    {category && !CATEGORIES.includes(category) && (
                      <option value={category}>{category} (Saved category)</option>
                    )}
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.category && (
                    <p className="text-[11px] text-rose-600 font-medium mt-1">
                      {fieldErrors.category}
                    </p>
                  )}
                </div>

                {/* Profile Image */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Profile Picture (Headshot or Stage Photo)
                  </label>
                  <div className="flex items-start gap-4">
                    {(profilePreviewUrl || profileImageUrl) ? (
                      <SafeOptimizedImage
                        key={profilePreviewUrl || profileImageUrl}
                        src={profilePreviewUrl || profileImageUrl}
                        alt="Profile preview"
                        width={56}
                        height={56}
                        sizes="56px"
                        className="w-14 h-14 rounded-2xl object-cover border border-purple-200 shadow-2xs shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-xs font-bold shrink-0">
                        Photo
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          className={`inline-block px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors shadow-2xs ${
                            uploadingImage !== null
                              ? "bg-purple-50 border-purple-200 text-purple-700 cursor-not-allowed"
                              : "bg-white hover:bg-gray-100 border-gray-300 text-gray-700 cursor-pointer"
                          }`}
                        >
                          {uploadingImage === "profile"
                            ? `Uploading (${uploadProgress}%)...`
                            : "📁 Upload Photo (Max 5MB)"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => handleFileUpload(e, "profile")}
                            disabled={uploadingImage !== null}
                          />
                        </label>
                        {profileImageUrl && uploadingImage !== "profile" && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMedia("profile")}
                            disabled={isPending}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {uploadingImage === "profile" && (
                        <div className="mt-2 space-y-1">
                          <div className="w-full h-1.5 rounded-full bg-purple-100 overflow-hidden">
                            <div
                              className="h-full bg-purple-600 transition-all duration-300 rounded-full"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-purple-700 font-medium">{uploadStage}</p>
                        </div>
                      )}
                      <input
                        type="url"
                        value={profileImageUrl}
                        onChange={(e) => {
                          setSlotPreview("profile", null);
                          setProfileImageUrl(e.target.value);
                        }}
                        placeholder="Or paste direct image URL"
                        className="w-full mt-2 px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Cover Banner Image */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Cover Banner Image (Stage/Atmosphere)
                  </label>
                  <div className="flex items-start gap-4">
                    {(coverPreviewUrl || coverImageUrl) ? (
                      <SafeOptimizedImage
                        key={coverPreviewUrl || coverImageUrl}
                        src={coverPreviewUrl || coverImageUrl}
                        alt="Cover preview"
                        width={80}
                        height={56}
                        sizes="80px"
                        className="w-20 h-14 rounded-xl object-cover border border-purple-200 shadow-2xs shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-14 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-xs font-bold shrink-0">
                        Banner
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          className={`inline-block px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors shadow-2xs ${
                            uploadingImage !== null
                              ? "bg-purple-50 border-purple-200 text-purple-700 cursor-not-allowed"
                              : "bg-white hover:bg-gray-100 border-gray-300 text-gray-700 cursor-pointer"
                          }`}
                        >
                          {uploadingImage === "cover"
                            ? `Uploading (${uploadProgress}%)...`
                            : "📁 Upload Banner (Max 5MB)"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => handleFileUpload(e, "cover")}
                            disabled={uploadingImage !== null}
                          />
                        </label>
                        {coverImageUrl && uploadingImage !== "cover" && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMedia("cover")}
                            disabled={isPending}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {uploadingImage === "cover" && (
                        <div className="mt-2 space-y-1">
                          <div className="w-full h-1.5 rounded-full bg-purple-100 overflow-hidden">
                            <div
                              className="h-full bg-purple-600 transition-all duration-300 rounded-full"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-purple-700 font-medium">{uploadStage}</p>
                        </div>
                      )}
                      <input
                        type="url"
                        value={coverImageUrl}
                        onChange={(e) => {
                          setSlotPreview("cover", null);
                          setCoverImageUrl(e.target.value);
                        }}
                        placeholder="Or paste direct banner URL"
                        className="w-full mt-2 px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 2: Location */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center text-xs font-extrabold">2</span> Location &amp; Service Radius
              </h2>
              <p className="text-xs text-gray-500 mb-6">
                Tell clients where you are based and available to perform.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    City / Base <span className="text-rose-500">*</span>
                  </label>
                  <input
                    ref={cityInputRef}
                    type="text"
                    value={city}
                    onChange={(e) => {
                      clearFieldError("city");
                      setCity(e.target.value);
                    }}
                    placeholder="e.g. Mumbai, Delhi, Bangalore"
                    aria-invalid={Boolean(fieldErrors.city)}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-white border text-sm text-gray-900 focus:outline-none ${
                      fieldErrors.city
                        ? "border-rose-500 ring-2 ring-rose-500/20"
                        : "border-gray-300 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20"
                    }`}
                  />
                  {fieldErrors.city && (
                    <p className="text-[11px] text-rose-600 font-medium mt-1">
                      {fieldErrors.city}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">State</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="e.g. Maharashtra, Karnataka"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm text-gray-900 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Country</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm text-gray-900 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 3: Professional Bio & Talent Tags */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center text-xs font-extrabold">3</span> Professional Biography &amp; Talent Tags
              </h2>
              <p className="text-xs text-gray-500 mb-6">
                Share your journey, stage experience, and highlight your repertoire.
              </p>

              <div className="space-y-6">
                {/* Biography */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-bold text-gray-700">
                      Artist Biography <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-gray-500">
                      {bio.length} characters (min 30 for submission)
                    </span>
                  </div>
                  <textarea
                    ref={bioTextareaRef}
                    rows={4}
                    value={bio}
                    onChange={(e) => {
                      clearFieldError("bio");
                      setBio(e.target.value);
                    }}
                    placeholder="Describe your musical style, notable performances, and what makes your live act unique..."
                    aria-invalid={Boolean(fieldErrors.bio)}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-white border text-sm text-gray-900 placeholder-gray-400 focus:outline-none ${
                      fieldErrors.bio
                        ? "border-rose-500 ring-2 ring-rose-500/20"
                        : "border-gray-300 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20"
                    }`}
                  />
                  {fieldErrors.bio && (
                    <p className="text-[11px] text-rose-600 font-medium mt-1">
                      {fieldErrors.bio}
                    </p>
                  )}
                </div>

                {/* Experience */}
                <div className="w-full sm:w-1/3">
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Years of Stage Experience
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={experienceYears}
                    onChange={(e) =>
                      setExperienceYears(
                        e.target.value === "" ? "" : Math.max(0, Number(e.target.value))
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
                  />
                </div>

                {/* Genres */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-2">
                    Genres &amp; Styles (Select or add custom)
                  </label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {POPULAR_GENRES.map((g) => (
                      <button
                        type="button"
                        key={g}
                        onClick={() => toggleItem(genres, setGenres, g)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                          genres.includes(g)
                            ? "bg-purple-600 text-white shadow-sm border border-purple-600"
                            : "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200"
                        }`}
                      >
                        {genres.includes(g) ? `✓ ${g}` : `+ ${g}`}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 max-w-sm">
                    <input
                      type="text"
                      value={customGenre}
                      onChange={(e) => setCustomGenre(e.target.value)}
                      placeholder="Add custom genre..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addCustomItem(genres, setGenres, customGenre, setCustomGenre)
                      }
                      className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 text-xs font-semibold text-gray-700 rounded-lg transition-colors"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Specialities */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-2">
                    Event Specialities
                  </label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {POPULAR_SPECIALITIES.map((s) => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => toggleItem(specialities, setSpecialities, s)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                          specialities.includes(s)
                            ? "bg-pink-600 text-white shadow-sm border border-pink-600"
                            : "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200"
                        }`}
                      >
                        {specialities.includes(s) ? `✓ ${s}` : `+ ${s}`}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 max-w-sm">
                    <input
                      type="text"
                      value={customSpeciality}
                      onChange={(e) => setCustomSpeciality(e.target.value)}
                      placeholder="Add custom speciality..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addCustomItem(
                          specialities,
                          setSpecialities,
                          customSpeciality,
                          setCustomSpeciality
                        )
                      }
                      className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 text-xs font-semibold text-gray-700 rounded-lg transition-colors"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Languages */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-2">
                    Performance Languages
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {POPULAR_LANGUAGES.map((lang) => (
                      <button
                        type="button"
                        key={lang}
                        onClick={() => toggleItem(languages, setLanguages, lang)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                          languages.includes(lang)
                            ? "bg-indigo-600 text-white shadow-sm border border-indigo-600"
                            : "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200"
                        }`}
                      >
                        {languages.includes(lang) ? `✓ ${lang}` : `+ ${lang}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 4: Pricing */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center text-xs font-extrabold">4</span> Performance Fee &amp; Pricing
              </h2>
              <p className="text-xs text-gray-500 mb-6">
                Provide an indicative starting fee so clients understand your price tier.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Starting Fee (₹ INR) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-gray-400 font-bold">₹</span>
                    <input
                      ref={startingPriceInputRef}
                      type="number"
                      min="1000"
                      step="500"
                      value={startingPrice}
                      onChange={(e) => {
                        clearFieldError("starting_price");
                        setStartingPrice(e.target.value === "" ? "" : Number(e.target.value));
                      }}
                      placeholder="e.g. 15000"
                      aria-invalid={Boolean(fieldErrors.starting_price)}
                      className={`w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white border text-sm text-gray-900 focus:outline-none ${
                        fieldErrors.starting_price
                          ? "border-rose-500 ring-2 ring-rose-500/20"
                          : "border-gray-300 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20"
                      }`}
                    />
                  </div>
                  {fieldErrors.starting_price && (
                    <p className="text-[11px] text-rose-600 font-medium mt-1">
                      {fieldErrors.starting_price}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Pricing Unit
                  </label>
                  <select
                    value={pricingUnit}
                    onChange={(e) =>
                      setPricingUnit(
                        e.target.value as "per hour" | "per performance" | "per event"
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm text-gray-900 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20 focus:outline-none cursor-pointer"
                  >
                    <option value="per performance">per performance (Standard set)</option>
                    <option value="per hour">per hour</option>
                    <option value="per event">per event (Full day / Occasion)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* SECTION 5: Stage Requirements & Terms (Technical Rider) */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-1">
                <h2 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center text-xs font-extrabold">5</span> Stage Requirements &amp; Terms (Technical Rider)
                </h2>
                <div className="flex items-center gap-2">
                  {technicalRequirements.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleClearAllRequirements}
                      className="text-[11px] text-rose-600 hover:text-rose-700 font-bold underline"
                    >
                      Remove All
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResetDefaultRequirements}
                      className="text-[11px] text-purple-600 hover:text-purple-700 font-bold underline"
                    >
                      Restore Standard Defaults
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-gray-500 mb-6">
                Specify what sound equipment, gear, power, or travel arrangements you require from venues. You can add custom items, remove unwanted items with ✕, or remove all requirements if you have none.
              </p>

              {/* Active Requirements List */}
              <div className="space-y-2 mb-6">
                {technicalRequirements.length === 0 ? (
                  <div className="p-4 rounded-xl bg-gray-50 border border-dashed border-gray-200 text-center text-xs text-gray-500">
                    No technical requirements specified. Your public profile will omit the requirements section.
                  </div>
                ) : (
                  technicalRequirements.map((req, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200 hover:border-gray-300 transition-colors"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="text-purple-600 font-bold text-xs mt-0.5">•</span>
                        <span className="text-xs text-gray-800 leading-relaxed font-medium break-words">{req}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveRequirement(idx)}
                        className="shrink-0 w-7 h-7 rounded-lg bg-white hover:bg-rose-50 border border-gray-200 hover:border-rose-300 text-gray-400 hover:text-rose-600 text-xs font-bold flex items-center justify-center transition-colors shadow-2xs"
                        title="Remove this requirement"
                        aria-label={`Remove requirement: ${req}`}
                      >
                        ✕
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Add Custom Requirement Input */}
              <div className="mb-6">
                <label className="block text-xs font-bold text-gray-700 mb-2">
                  Add Custom Requirement
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customRequirement}
                    onChange={(e) => setCustomRequirement(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddRequirement();
                      }
                    }}
                    placeholder="e.g. 2 cordless Shure microphones, keyboard stand, 16A power socket..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddRequirement()}
                    disabled={!customRequirement.trim()}
                    className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-xs font-bold text-white rounded-xl transition-colors shadow-sm"
                  >
                    + Add
                  </button>
                </div>
              </div>

              {/* Quick Add Suggestions */}
              <div>
                <span className="block text-[11px] font-bold text-gray-500 mb-2 uppercase tracking-wider">
                  Quick Add Common Requirements:
                </span>
                <div className="flex flex-wrap gap-2">
                  {COMMON_RIDER_SUGGESTIONS.map((suggestion) => {
                    const isAdded = technicalRequirements.includes(suggestion);
                    return (
                      <button
                        type="button"
                        key={suggestion}
                        onClick={() => {
                          if (isAdded) {
                            setTechnicalRequirements(technicalRequirements.filter((r) => r !== suggestion));
                          } else {
                            handleAddRequirement(suggestion);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                          isAdded
                            ? "bg-purple-50 border border-purple-300 text-purple-700 font-semibold"
                            : "bg-gray-100 hover:bg-gray-200 border border-gray-200 text-gray-700"
                        }`}
                      >
                        {isAdded ? `✓ ${suggestion} (Added)` : `+ ${suggestion}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* SECTION 6: Social Media & Links */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center text-xs font-extrabold">6</span> Social Media &amp; Web Links
              </h2>
              <p className="text-xs text-gray-500 mb-6">
                Link your verified social media and streaming accounts.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Instagram Profile URL
                  </label>
                  <input
                    type="url"
                    value={instagramUrl}
                    onChange={(e) => setInstagramUrl(e.target.value)}
                    placeholder="https://instagram.com/yourhandle"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Adds a clickable Instagram icon to your artist card and public profile.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    YouTube Channel / Video Link
                  </label>
                  <input
                    type="url"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://youtube.com/@channel or watch link"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Adds a clickable YouTube icon to your artist card and public profile.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Facebook Page URL
                  </label>
                  <input
                    type="url"
                    value={facebookUrl}
                    onChange={(e) => setFacebookUrl(e.target.value)}
                    placeholder="https://facebook.com/yourpage"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Official Website / Electronic Press Kit (EPK)
                  </label>
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://yourdomain.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
            </fieldset>
          </form>

          {/* SECTION 7: Portfolio Management (independent top-level form; never nested) */}
          <div className="mt-8">
            {userId && (
              <PortfolioManager
                userId={userId}
                items={portfolio}
                hasSavedProfile={Boolean(existingProfile)}
                onItemsChange={(newItems) => setPortfolio(newItems)}
                disabled={isSuspended}
              />
            )}
          </div>

          {/* Bottom Floating/Sticky Action Bar */}
          <div className={`sticky bottom-6 z-20 mt-8 bg-white/95 backdrop-blur-md border ${isSuspended ? "border-rose-200" : "border-gray-200/90"} rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4`}>
            <div className="text-xs text-center sm:text-left">
              {isSuspended ? (
                <span className="text-rose-700 font-semibold">🚫 Profile is suspended. Contact support for assistance.</span>
              ) : isPublished ? (
                <span className="text-emerald-700 font-semibold">● Your profile is live on Discover Artists!</span>
              ) : (
                <span className="text-gray-500">Saving updates your profile draft. Ready to go live? Click Publish!</span>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              {isSuspended ? (
                <Link
                  href="/dashboard/artist"
                  className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold transition-all"
                >
                  Return to Dashboard
                </Link>
              ) : (
                <>
                  <button
                    type="submit"
                    form="artist-profile-form"
                    disabled={isPending || uploadingImage !== null}
                    className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold transition-all disabled:opacity-50 shadow-2xs"
                  >
                    {isPending ? "Saving..." : isPublished ? "Save Changes" : "Save Draft"}
                  </button>

                  {isPublished ? (
                    <button
                      type="button"
                      onClick={handleUnpublish}
                      disabled={isPending || uploadingImage !== null}
                      className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-all disabled:opacity-50"
                    >
                      {isPending ? "Updating..." : "Unpublish Profile"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePublish}
                      disabled={isPending || uploadingImage !== null}
                      className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white text-xs font-bold shadow-md shadow-purple-600/20 transition-all disabled:opacity-50"
                    >
                      {isPending ? "Publishing..." : "Publish Profile →"}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </main>
  );
}
