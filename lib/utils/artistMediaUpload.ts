import type { SupabaseClient } from "@supabase/supabase-js";

export const ARTIST_MEDIA_BUCKET = "artist-media";
export const MAX_ARTIST_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const UPLOAD_TIMEOUT_MS = 25000;

export const ARTIST_IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const ARTIST_IMAGE_EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export type ArtistMediaSlot = "profile" | "cover" | "portfolio";

export interface UploadArtistMediaResult {
  success: boolean;
  publicUrl?: string;
  baseUrl?: string;
  storagePath?: string;
  fingerprint?: string;
  error?: string;
  code?: "invalid_file" | "too_large" | "session_expired" | "timeout" | "upload_failed";
}

export function stripUrlQuery(url: string): string {
  const idx = url.indexOf("?");
  return idx === -1 ? url : url.slice(0, idx);
}

/**
 * Derive a clean human title from a media filename when no title was typed yet.
 */
export function suggestTitleFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, "");
  const cleaned = withoutExt
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Stage Performance Photo";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).slice(0, 79);
}

/**
 * Inspect binary magic bytes to identify real JPEG / PNG / WebP images cleanly
 * even when browsers leave file.type empty or inconsistent.
 */
export function detectImageMimeFromBytes(
  bytes: Uint8Array
): { mime: string; ext: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

async function computeFileFingerprint(file: File, buffer: ArrayBuffer): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const digest = await crypto.subtle.digest("SHA-256", buffer);
      const hex = Array.from(new Uint8Array(digest))
        .slice(0, 10)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      return `${hex}-${file.size}`;
    }
  } catch {
    // Fallback below if crypto.subtle is unavailable in an insecure preview context
  }
  const safeMod = Number(file.lastModified || 0);
  const safeName = file.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "img";
  return `${safeName}-${file.size}-${safeMod}`;
}

function withPromiseTimeout<T>(
  promise: PromiseLike<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutMs);

    Promise.resolve(promise)
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Validate format + size, verify fresh client session, compute fingerprint,
 * and upload image to Supabase Storage `artist-media` under the artist's UID folder.
 *
 * Uses deterministic in-folder paths (`profile.<ext>`, `cover.<ext>`,
 * `portfolio-<hash>.<ext>`) with `upsert: true` so repeated uploads overwrite
 * cleanly instead of leaving orphaned objects behind (compatible with RLS policies
 * `artist_upload_own_folder` + `artist_update_own_files` with zero DELETE needed).
 */
export async function uploadArtistMediaImage({
  supabase,
  userId,
  slot,
  file,
  onProgress,
}: {
  supabase: SupabaseClient;
  userId: string;
  slot: ArtistMediaSlot;
  file: File;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<UploadArtistMediaResult> {
  onProgress?.(10, "Validating image...");

  if (!file || file.size === 0) {
    return {
      success: false,
      code: "invalid_file",
      error: "Selected file appears to be empty. Please choose a valid JPG, PNG, or WebP image.",
    };
  }

  if (file.size > MAX_ARTIST_IMAGE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      success: false,
      code: "too_large",
      error: `Image size is ${sizeMb} MB, exceeding the 5 MB limit. Please upload a compressed image.`,
    };
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return {
      success: false,
      code: "invalid_file",
      error: "Could not read the selected image file. Please try another file.",
    };
  }

  const bytes = new Uint8Array(buffer.slice(0, 16));
  const magic = detectImageMimeFromBytes(bytes);

  const rawExt = file.name.split(".").pop()?.toLowerCase() || "";
  const normalizedBrowserMime = (file.type || "").toLowerCase();
  const fallbackMime =
    (ARTIST_IMAGE_MIME_TO_EXT[normalizedBrowserMime] ? normalizedBrowserMime : "") ||
    ARTIST_IMAGE_EXT_TO_MIME[rawExt] ||
    "";

  const detectedMime = magic?.mime || fallbackMime;
  const safeExt = magic?.ext || (detectedMime ? ARTIST_IMAGE_MIME_TO_EXT[detectedMime] : "");

  if (!detectedMime || !safeExt) {
    return {
      success: false,
      code: "invalid_file",
      error: `"${file.name}" is not a supported image. Please upload JPG, PNG, or WebP.`,
    };
  }

  // Reject mismatch if a dangerous/corrupted non-image claims to have a .jpg/.png name
  if (normalizedBrowserMime && normalizedBrowserMime !== "application/octet-stream" && !ARTIST_IMAGE_MIME_TO_EXT[normalizedBrowserMime] && !magic) {
    return {
      success: false,
      code: "invalid_file",
      error: `"${file.name}" is not a valid JPG, PNG, or WebP image.`,
    };
  }

  onProgress?.(30, "Verifying session...");

  try {
    const authRes = await withPromiseTimeout(
      supabase.auth.getUser(),
      10000,
      "Session verification timed out. Please check your connection and try again."
    );
    if (authRes.error || !authRes.data.user) {
      return {
        success: false,
        code: "session_expired",
        error: "Your sign-in session has expired. Please refresh or sign in again before uploading photos.",
      };
    }
    if (authRes.data.user.id !== userId) {
      return {
        success: false,
        code: "session_expired",
        error: "Active account changed in another tab. Refresh this page before uploading photos.",
      };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Could not verify active session.";
    return {
      success: false,
      code: "timeout",
      error: msg,
    };
  }

  onProgress?.(55, "Preparing upload...");
  const fingerprint = await computeFileFingerprint(file, buffer);
  const storagePath =
    slot === "portfolio"
      ? `${userId}/portfolio-${fingerprint}.${safeExt}`
      : `${userId}/${slot}.${safeExt}`;

  onProgress?.(75, "Uploading photo...");

  try {
    const uploadRes = await withPromiseTimeout(
      supabase.storage.from(ARTIST_MEDIA_BUCKET).upload(storagePath, file, {
        upsert: true,
        contentType: detectedMime === "image/jpg" || detectedMime === "image/pjpeg" ? "image/jpeg" : detectedMime,
        cacheControl: "3600",
      }),
      UPLOAD_TIMEOUT_MS,
      "Image upload timed out after 25 seconds. Please check your internet connection and retry."
    );

    if (uploadRes.error) {
      const lower = (uploadRes.error.message || "").toLowerCase();
      if (lower.includes("jwt") || lower.includes("token") || lower.includes("unauthorized") || lower.includes("row-level security")) {
        return {
          success: false,
          code: "session_expired",
          error: "Permission or session error while uploading. Please sign in again and ensure you are signed in with your Artist account.",
        };
      }
      return {
        success: false,
        code: "upload_failed",
        error: uploadRes.error.message || "Storage upload failed.",
      };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Image upload timed out.";
    const isTimeout = msg.toLowerCase().includes("timed out");
    return {
      success: false,
      code: isTimeout ? "timeout" : "upload_failed",
      error: msg,
    };
  }

  onProgress?.(95, "Finalizing image URL...");
  const { data: urlData } = supabase.storage
    .from(ARTIST_MEDIA_BUCKET)
    .getPublicUrl(storagePath);

  const baseUrl = urlData.publicUrl;
  const publicUrl = `${baseUrl}?v=${Date.now()}`;
  onProgress?.(100, "Upload complete");

  return {
    success: true,
    publicUrl,
    baseUrl,
    storagePath,
    fingerprint,
  };
}
