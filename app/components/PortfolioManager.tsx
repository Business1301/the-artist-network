"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import SafeOptimizedImage from "@/app/components/SafeOptimizedImage";
import {
  PortfolioItemData,
  addPortfolioItem,
  deletePortfolioItem,
  reorderPortfolioItems,
  updatePortfolioItem,
} from "@/app/actions/artist";
import GoogleDriveVideoEmbed from "@/app/components/GoogleDriveVideoEmbed";
import {
  getSafeGoogleDriveUrls,
  getSafeYouTubeEmbedSrc,
  parseGoogleDriveVideoUrl,
  parseYouTubeVideoUrl,
  type PortfolioMediaType,
} from "@/lib/utils/mediaUrls";
import {
  stripUrlQuery,
  suggestTitleFromFilename,
  uploadArtistMediaImage,
} from "@/lib/utils/artistMediaUpload";

interface PortfolioManagerProps {
  userId: string;
  items: PortfolioItemData[];
  hasSavedProfile?: boolean;
  onItemsChange: (items: PortfolioItemData[]) => void;
  disabled?: boolean;
}

export default function PortfolioManager({
  userId,
  items,
  hasSavedProfile = true,
  onItemsChange,
  disabled = false,
}: PortfolioManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isAdding, setIsAdding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // New Item Form State
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [mediaType, setMediaType] = useState<PortfolioMediaType>("image");
  const [mediaUrl, setMediaUrl] = useState("");
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");

  // Edit Existing Item State
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editMediaUrl, setEditMediaUrl] = useState("");

  const submitLockRef = useRef(false);

  const revokePreview = () => {
    setLocalPreviewUrl(null);
  };

  useEffect(() => {
    return () => {
      if (localPreviewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const resetFormState = () => {
    setTitle("");
    setDescription("");
    setMediaUrl("");
    setUploadProgress(0);
    setUploadStage("");
    revokePreview();
  };

  const resetEditState = () => {
    setEditingItemId(null);
    setEditTitle("");
    setEditDescription("");
    setEditMediaUrl("");
  };

  const startEditingItem = (item: PortfolioItemData) => {
    setStatusMessage(null);
    setConfirmDeleteId(null);
    setIsAdding(false);
    resetFormState();
    setEditingItemId(item.id);
    setEditTitle(item.title || "");
    setEditDescription(item.description || "");
    setEditMediaUrl(item.media_url || "");
  };

  // Upload image to Supabase Storage with magic-byte validation, session check, and content hashing
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId || isUploading) return;

    const preview = URL.createObjectURL(file);
    setLocalPreviewUrl(preview);
    setIsUploading(true);
    setUploadProgress(10);
    setUploadStage("Validating image...");
    setStatusMessage(null);

    try {
      const supabase = createClient();
      const result = await uploadArtistMediaImage({
        supabase,
        userId,
        slot: "portfolio",
        file,
        onProgress: (percent, stage) => {
          setUploadProgress(percent);
          setUploadStage(stage);
        },
      });

      if (!result.success || !result.publicUrl || !result.baseUrl) {
        revokePreview();
        setStatusMessage({
          type: "error",
          text: result.error || "Upload failed. You can also paste a direct image URL.",
        });
        return;
      }

      const duplicate = items.some(
        (existing) =>
          existing.media_type === "image" &&
          stripUrlQuery(existing.media_url) === result.baseUrl
      );
      if (duplicate) {
        revokePreview();
        setStatusMessage({
          type: "error",
          text: "This exact photo is already in your portfolio showcase.",
        });
        return;
      }

      setMediaUrl(result.publicUrl);
      if (!title.trim()) {
        setTitle(suggestTitleFromFilename(file.name));
      }
      setStatusMessage({
        type: "success",
        text: "Photo uploaded! Review the title and click Save Media Item to add it to your showcase.",
      });
    } catch (err: unknown) {
      revokePreview();
      const msg = err instanceof Error ? err.message : "Upload failed.";
      setStatusMessage({
        type: "error",
        text: `Upload failed: ${msg}. You can also paste a direct image URL.`,
      });
    } finally {
      setIsUploading(false);
    }
  };

  // Submit New Item (runs safely in its own top-level <form>, never nested)
  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending || isUploading || submitLockRef.current) return;

    if (!hasSavedProfile) {
      setStatusMessage({
        type: "error",
        text: "Please complete and save your Basic Stage Identity draft (Stage Name, Category, City) first.",
      });
      return;
    }

    if (!title.trim() || !mediaUrl.trim()) {
      setStatusMessage({
        type: "error",
        text: "Both item title and media photo/URL are required.",
      });
      return;
    }

    let finalUrl = mediaUrl.trim();
    if (mediaType === "youtube") {
      const parsedYt = parseYouTubeVideoUrl(finalUrl);
      if (!parsedYt.isValid || !parsedYt.embedUrl) {
        setStatusMessage({
          type: "error",
          text: parsedYt.error || "Please enter a valid YouTube video URL.",
        });
        return;
      }
      finalUrl = parsedYt.embedUrl;
    } else if (mediaType === "gdrive") {
      const parsedDrive = parseGoogleDriveVideoUrl(finalUrl);
      if (!parsedDrive.isValid || !parsedDrive.previewUrl) {
        setStatusMessage({
          type: "error",
          text:
            parsedDrive.error ||
            "Please enter a valid Google Drive file URL (https://drive.google.com/file/d/.../view).",
        });
        return;
      }
      finalUrl = parsedDrive.previewUrl;
    }

    const finalBase = stripUrlQuery(finalUrl);
    if (
      (mediaType === "image" &&
        items.some(
          (existing) =>
            existing.media_type === "image" &&
            stripUrlQuery(existing.media_url) === finalBase
        )) ||
      ((mediaType === "youtube" || mediaType === "gdrive") &&
        items.some(
          (existing) =>
            existing.media_type === mediaType &&
            existing.media_url === finalUrl
        ))
    ) {
      setStatusMessage({
        type: "error",
        text:
          mediaType === "image"
            ? "This photo is already saved in your portfolio."
            : "This video is already saved in your portfolio.",
      });
      return;
    }

    submitLockRef.current = true;
    startTransition(async () => {
      try {
        const res = await addPortfolioItem({
          title,
          description,
          media_type: mediaType,
          media_url: finalUrl,
        });

        if (!res.success || !res.item) {
          setStatusMessage({ type: "error", text: res.message || "Failed to add item." });
          return;
        }

        onItemsChange([...items, res.item]);
        setStatusMessage({ type: "success", text: "Portfolio item added and saved!" });
        resetFormState();
        setIsAdding(false);
        router.refresh();
      } finally {
        submitLockRef.current = false;
      }
    });
  };

  // Save Edited Item
  const handleUpdateItem = (e: React.FormEvent, item: PortfolioItemData) => {
    e.preventDefault();
    if (isPending || isUploading || submitLockRef.current) return;

    if (!editTitle.trim()) {
      setStatusMessage({ type: "error", text: "Item title is required." });
      return;
    }

    let nextUrl = editMediaUrl.trim();
    if (item.media_type !== "image") {
      if (!nextUrl) {
        setStatusMessage({ type: "error", text: "Media URL is required." });
        return;
      }
      if (item.media_type === "youtube") {
        const parsedYt = parseYouTubeVideoUrl(nextUrl);
        if (!parsedYt.isValid || !parsedYt.embedUrl) {
          setStatusMessage({
            type: "error",
            text: parsedYt.error || "Please enter a valid YouTube video URL.",
          });
          return;
        }
        nextUrl = parsedYt.embedUrl;
      } else if (item.media_type === "gdrive") {
        const parsedDrive = parseGoogleDriveVideoUrl(nextUrl);
        if (!parsedDrive.isValid || !parsedDrive.previewUrl) {
          setStatusMessage({
            type: "error",
            text:
              parsedDrive.error ||
              "Please enter a valid Google Drive file link.",
          });
          return;
        }
        nextUrl = parsedDrive.previewUrl;
      }
    }

    submitLockRef.current = true;
    startTransition(async () => {
      try {
        const res = await updatePortfolioItem(item.id, {
          title: editTitle,
          description: editDescription,
          media_url: item.media_type === "image" ? undefined : nextUrl,
        });

        if (!res.success || !res.item) {
          setStatusMessage({
            type: "error",
            text: res.message || "Failed to update portfolio item.",
          });
          return;
        }

        onItemsChange(
          items.map((existing) =>
            existing.id === item.id ? res.item! : existing
          )
        );
        setStatusMessage({
          type: "success",
          text: res.message || "Portfolio item updated.",
        });
        resetEditState();
        router.refresh();
      } finally {
        submitLockRef.current = false;
      }
    });
  };

  // Delete Item
  const handleDeleteItem = (id: string) => {
    if (isPending) return;
    setConfirmDeleteId(null);

    startTransition(async () => {
      const res = await deletePortfolioItem(id);
      if (res.success) {
        onItemsChange(items.filter((item) => item.id !== id));
        setStatusMessage({ type: "success", text: "Portfolio item removed." });
        router.refresh();
      } else {
        setStatusMessage({ type: "error", text: res.message || "Failed to delete item." });
      }
    });
  };

  // Reorder Item (move up / down)
  const handleMove = (index: number, direction: "up" | "down") => {
    if (isPending) return;
    const previousItems = items;
    const newItems = [...items];
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newItems.length) return;

    const [moved] = newItems.splice(index, 1);
    newItems.splice(targetIndex, 0, moved);

    onItemsChange(newItems);

    startTransition(async () => {
      const res = await reorderPortfolioItems(newItems.map((i) => i.id));
      if (!res.success) {
        onItemsChange(previousItems);
        setStatusMessage({
          type: "error",
          text: res.message || "Could not update portfolio order.",
        });
      } else {
        setStatusMessage({
          type: "success",
          text: res.message || "Portfolio order updated.",
        });
        router.refresh();
      }
    });
  };

  const activePreviewSrc = mediaUrl.trim() || localPreviewUrl;

  return (
    <section
      aria-labelledby="portfolio-showcase-heading"
      className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2
            id="portfolio-showcase-heading"
            className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2"
          >
            <span>🎨</span> Portfolio &amp; Media Showcase
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Add performance photos, YouTube videos, and public Google Drive video links to showcase your live acts.
          </p>
        </div>

        {!isAdding && !disabled && (
          <button
            type="button"
            disabled={!hasSavedProfile}
            onClick={() => {
              setStatusMessage(null);
              resetEditState();
              setIsAdding(true);
            }}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-gray-200 disabled:text-gray-500 disabled:cursor-not-allowed text-white text-xs font-bold shadow-sm transition-colors self-start sm:self-auto"
          >
            {hasSavedProfile ? "+ Add Media Item" : "Save Draft First to Add Media"}
          </button>
        )}
      </div>

      {/* Prompt for brand-new profiles without a saved DB row yet */}
      {!hasSavedProfile && !disabled && (
        <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
          Fill in your Stage Name, Category, and City above and click <strong>Save Draft</strong> once to unlock portfolio uploads.
        </div>
      )}

      {/* Disabled / Suspended Banner */}
      {disabled && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          🚫 Portfolio uploads and edits are frozen while your profile is suspended.
        </div>
      )}

      {/* Status banner */}
      {statusMessage && (
        <div
          role="status"
          className={`mb-4 p-3 rounded-xl text-xs flex items-center justify-between ${
            statusMessage.type === "success"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : "bg-rose-50 border border-rose-200 text-rose-800"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-gray-400 hover:text-gray-700 font-bold ml-2"
            aria-label="Dismiss status message"
          >
            ✕
          </button>
        </div>
      )}

      {/* Add New Item Form */}
      {isAdding && (
        <div className="mb-8 p-5 rounded-2xl bg-gray-50 border border-purple-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-bold text-purple-700 uppercase tracking-wider">
              New Portfolio Item
            </h3>
            <button
              type="button"
              onClick={() => {
                resetFormState();
                setIsAdding(false);
              }}
              className="text-xs text-gray-500 hover:text-gray-800 font-semibold"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleAddItem} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Media Type */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Media Type
                </label>
                <select
                  value={mediaType}
                  onChange={(e) => {
                    const nextType = e.target.value as PortfolioMediaType;
                    setMediaType(nextType);
                    setMediaUrl("");
                    revokePreview();
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
                >
                  <option value="image">📸 Performance Photograph</option>
                  <option value="youtube">🎥 YouTube Video Embed</option>
                  <option value="gdrive">🎬 Google Drive Video Link</option>
                  <option value="audio">🎵 Audio Track (SoundCloud/Spotify/MP3)</option>
                  <option value="link">🔗 External Portfolio Link</option>
                </select>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Item Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Live Performance at Sangeet Gala"
                  required
                  className="w-full px-3 py-2 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Short Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Acoustic medley performed for 500+ guests in Udaipur"
                className="w-full px-3 py-2 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
              />
            </div>

            {/* Media URL / Upload Input */}
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                {mediaType === "image"
                  ? "Image Upload (JPG, PNG, WebP — Max 5MB) or Direct URL"
                  : mediaType === "youtube"
                  ? "YouTube Video URL (e.g. https://www.youtube.com/watch?v=...)"
                  : mediaType === "gdrive"
                  ? "Google Drive Video File Link (Anyone with the link)"
                  : "Audio / Link URL"}
              </label>

              {mediaType === "image" ? (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                    <label
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors shadow-2xs shrink-0 ${
                        isUploading
                          ? "bg-purple-50 border-purple-200 text-purple-700 cursor-wait"
                          : "bg-white hover:bg-gray-100 border-gray-300 text-gray-700 cursor-pointer"
                      }`}
                    >
                      {isUploading ? `Uploading (${uploadProgress}%)...` : "📁 Upload Photo (Max 5MB)"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleImageUpload}
                        disabled={isUploading || isPending}
                      />
                    </label>
                    <span className="text-xs text-gray-400">or</span>
                    <input
                      type="url"
                      value={mediaUrl}
                      onChange={(e) => {
                        revokePreview();
                        setMediaUrl(e.target.value);
                      }}
                      placeholder="Paste direct image URL"
                      className="flex-1 w-full px-3 py-2 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                    />
                  </div>

                  {isUploading && (
                    <div className="space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-purple-100 overflow-hidden">
                        <div
                          className="h-full bg-purple-600 transition-all duration-300 rounded-full"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-purple-700 font-medium">{uploadStage}</p>
                    </div>
                  )}

                  {activePreviewSrc && (
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-gray-200">
                      <div className="w-20 h-14 rounded-lg overflow-hidden bg-gray-100 shrink-0 relative">
                        <SafeOptimizedImage
                          key={activePreviewSrc}
                          src={activePreviewSrc}
                          alt={title || "Portfolio image preview"}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1 text-[11px] text-gray-600">
                        <p className="font-semibold text-gray-800 truncate">
                          {isUploading ? "Uploading preview..." : "Image ready to save"}
                        </p>
                        <p className="text-gray-400 truncate">{mediaUrl || "Preparing uploaded file..."}</p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <input
                    type="url"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder={
                      mediaType === "youtube"
                        ? "https://www.youtube.com/watch?v=..."
                        : mediaType === "gdrive"
                        ? "https://drive.google.com/file/d/.../view"
                        : "https://soundcloud.com/..."
                    }
                    required
                    className="w-full px-3 py-2 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                  />

                  {mediaType === "gdrive" && (
                    <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200 text-[11px] text-purple-950 space-y-1">
                      <p className="font-bold text-purple-900">
                        Google Drive Public Sharing Required
                      </p>
                      <p className="text-purple-800 leading-relaxed">
                        In Google Drive, right-click your video → <strong>Share</strong> → set{" "}
                        <strong>General access</strong> to{" "}
                        <strong>&ldquo;Anyone with the link&rdquo; (Viewer)</strong>. Private files will not play for visitors, and folder links are not supported.
                      </p>
                    </div>
                  )}

                  {mediaType === "gdrive" &&
                    mediaUrl.trim() &&
                    parseGoogleDriveVideoUrl(mediaUrl).isValid && (
                      <div className="rounded-xl overflow-hidden border border-gray-200 bg-black aspect-video max-w-sm">
                        <GoogleDriveVideoEmbed
                          mediaUrl={mediaUrl}
                          title={title || "Google Drive preview"}
                          compact
                        />
                      </div>
                    )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  resetFormState();
                  setIsAdding(false);
                }}
                className="px-4 py-2 rounded-xl border border-gray-300 hover:bg-gray-100 text-xs font-semibold text-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || isUploading || !hasSavedProfile}
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-all disabled:opacity-50 shadow-sm"
              >
                {isPending ? "Saving Item..." : "Save Media Item"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Portfolio Items Grid */}
      {items.length === 0 ? (
        <div className="text-center py-10 border border-dashed border-gray-200 rounded-2xl bg-gray-50/50">
          <span className="text-3xl block mb-2">📸</span>
          <p className="text-xs font-bold text-gray-700">No portfolio items added yet.</p>
          <p className="text-[11px] text-gray-500 mt-1 max-w-sm mx-auto">
            Adding 2-3 stage photos and YouTube or Google Drive performance clips drastically increases client bookings.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item, index) => {
            const safeYoutubeSrc =
              item.media_type === "youtube"
                ? getSafeYouTubeEmbedSrc(item.media_url)
                : null;
            const driveUrls =
              item.media_type === "gdrive"
                ? getSafeGoogleDriveUrls(item.media_url)
                : null;
            const isEditingThis = editingItemId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs hover:border-purple-300 transition-all flex flex-col justify-between group"
              >
                {/* Media Preview */}
                <div className="aspect-video bg-gray-100 relative overflow-hidden">
                  {item.media_type === "image" ? (
                    <SafeOptimizedImage
                      key={item.media_url}
                      src={item.media_url}
                      alt={item.title}
                      fill
                      sizes="(max-width: 640px) 100vw, 33vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : item.media_type === "youtube" ? (
                    safeYoutubeSrc ? (
                      <iframe
                        src={safeYoutubeSrc}
                        title={item.title}
                        loading="lazy"
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs p-4 text-center">
                        Invalid YouTube URL
                      </div>
                    )
                  ) : item.media_type === "gdrive" ? (
                    <GoogleDriveVideoEmbed
                      mediaUrl={item.media_url}
                      title={item.title}
                      compact
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs p-4 text-center">
                      <span>🎵 Audio / External Link</span>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/90 text-gray-700 uppercase tracking-wider backdrop-blur-sm border border-gray-200/60 shadow-2xs">
                    {item.media_type === "gdrive" ? "Google Drive" : item.media_type}
                  </span>
                </div>

                {/* Details / Edit Form & Controls */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  {isEditingThis ? (
                    <form
                      onSubmit={(e) => handleUpdateItem(e, item)}
                      className="space-y-2.5"
                    >
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-0.5">
                          Title <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          required
                          className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-0.5">
                          Description
                        </label>
                        <input
                          type="text"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="Optional description"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
                        />
                      </div>
                      {item.media_type !== "image" && (
                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-0.5">
                            Media URL
                          </label>
                          <input
                            type="url"
                            value={editMediaUrl}
                            onChange={(e) => setEditMediaUrl(e.target.value)}
                            required
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
                          />
                          {item.media_type === "gdrive" && (
                            <p className="text-[10px] text-purple-700 mt-1">
                              Ensure Drive file sharing is &ldquo;Anyone with the link&rdquo; (Viewer).
                            </p>
                          )}
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={resetEditState}
                          className="px-2.5 py-1 rounded-lg border border-gray-300 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isPending}
                          className="px-3 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold disabled:opacity-50"
                        >
                          {isPending ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div>
                        <h4 className="text-xs font-bold text-gray-900 mb-0.5 truncate">
                          {item.title}
                        </h4>
                        {item.description && (
                          <p className="text-[11px] text-gray-500 line-clamp-2">
                            {item.description}
                          </p>
                        )}
                        {driveUrls && (
                          <a
                            href={driveUrls.viewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 hover:underline mt-1"
                          >
                            Open in Google Drive ↗
                          </a>
                        )}
                      </div>

                      <div className="flex items-center justify-between border-t border-gray-100 pt-3 mt-3">
                        {/* Reordering */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0 || isPending}
                            onClick={() => handleMove(index, "up")}
                            className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700 disabled:opacity-20 text-xs"
                            title="Move Up"
                            aria-label={`Move ${item.title} up`}
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            disabled={index === items.length - 1 || isPending}
                            onClick={() => handleMove(index, "down")}
                            className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700 disabled:opacity-20 text-xs"
                            title="Move Down"
                            aria-label={`Move ${item.title} down`}
                          >
                            ▼
                          </button>
                        </div>

                        {/* Edit & Delete with accessible inline confirmation */}
                        {!disabled && (
                          <div className="flex items-center gap-3">
                            {confirmDeleteId !== item.id && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => startEditingItem(item)}
                                aria-label={`Edit ${item.title}`}
                                className="text-xs text-purple-700 hover:text-purple-900 font-semibold disabled:opacity-40"
                              >
                                Edit
                              </button>
                            )}
                            {confirmDeleteId === item.id ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleDeleteItem(item.id)}
                                  aria-label={`Confirm delete ${item.title}`}
                                  className="text-[11px] px-2 py-0.5 rounded bg-rose-600 text-white font-bold hover:bg-rose-700 disabled:opacity-40"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-[11px] text-gray-500 hover:text-gray-800 font-semibold"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Delete ${item.title}`}
                                className="text-xs text-rose-600 hover:text-rose-700 font-semibold disabled:opacity-40"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
