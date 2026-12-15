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
} from "@/app/actions/artist";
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
  const [mediaType, setMediaType] = useState<"image" | "youtube" | "audio" | "link">("image");
  const [mediaUrl, setMediaUrl] = useState("");
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");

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

  // Helper: Extract YouTube Embed URL
  const getYouTubeEmbedUrl = (url: string) => {
    try {
      const parsed = new URL(url);
      if (parsed.hostname.includes("youtu.be")) {
        return `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`;
      }
      const v = parsed.searchParams.get("v");
      if (v) {
        return `https://www.youtube.com/embed/${v}`;
      }
      return url;
    } catch {
      return url;
    }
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
      finalUrl = getYouTubeEmbedUrl(finalUrl);
    }

    const finalBase = stripUrlQuery(finalUrl);
    if (
      mediaType === "image" &&
      items.some(
        (existing) =>
          existing.media_type === "image" &&
          stripUrlQuery(existing.media_url) === finalBase
      )
    ) {
      setStatusMessage({
        type: "error",
        text: "This photo is already saved in your portfolio.",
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
            Add high-resolution performance photos and embedded YouTube videos to showcase your live acts.
          </p>
        </div>

        {!isAdding && !disabled && (
          <button
            type="button"
            disabled={!hasSavedProfile}
            onClick={() => {
              setStatusMessage(null);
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
                    const nextType = e.target.value as "image" | "youtube" | "audio" | "link";
                    setMediaType(nextType);
                    setMediaUrl("");
                    revokePreview();
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 focus:border-purple-600 focus:outline-none"
                >
                  <option value="image">📸 Performance Photograph</option>
                  <option value="youtube">🎥 YouTube Video Embed</option>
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
                  ? "YouTube URL (e.g. https://www.youtube.com/watch?v=...)"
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
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder={
                    mediaType === "youtube"
                      ? "https://www.youtube.com/watch?v=..."
                      : "https://soundcloud.com/..."
                  }
                  required
                  className="w-full px-3 py-2 rounded-xl bg-white border border-gray-300 text-xs text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
                />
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
            Adding 2-3 stage photos and a live YouTube clip drastically increases client bookings.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item, index) => (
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
                  <iframe
                    src={item.media_url}
                    title={item.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs p-4 text-center">
                    <span>🎵 Audio / External Link</span>
                  </div>
                )}
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/90 text-gray-700 uppercase tracking-wider backdrop-blur-sm border border-gray-200/60 shadow-2xs">
                  {item.media_type}
                </span>
              </div>

              {/* Details & Controls */}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="text-xs font-bold text-gray-900 mb-0.5 truncate">{item.title}</h4>
                  {item.description && (
                    <p className="text-[11px] text-gray-500 line-clamp-2">{item.description}</p>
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

                  {/* Delete with accessible inline confirmation */}
                  {!disabled && (
                    confirmDeleteId === item.id ? (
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
                    )
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
