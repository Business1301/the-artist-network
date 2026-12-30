/**
 * Strict media URL validation and canonical embed URL builders.
 * Prevents arbitrary iframe hosts, javascript:/data: XSS, folder embeds,
 * and private Google Drive API/OAuth access.
 */

export type PortfolioMediaType = "image" | "youtube" | "gdrive" | "audio" | "link";

export interface ParsedYouTubeResult {
  isValid: boolean;
  videoId?: string;
  embedUrl?: string;
  watchUrl?: string;
  error?: string;
}

export interface ParsedGoogleDriveResult {
  isValid: boolean;
  fileId?: string;
  previewUrl?: string;
  viewUrl?: string;
  error?: string;
}

const VALID_YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

const VALID_YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{6,32}$/;
const VALID_GDRIVE_ID_RE = /^[A-Za-z0-9_-]{10,120}$/;

function hasUnsafeScheme(trimmed: string): boolean {
  return /^(javascript|data|vbscript|file|blob):/i.test(trimmed);
}

/**
 * Parse and validate a YouTube video link (watch, short link, shorts, live, or embed)
 * and return canonical https://www.youtube.com/embed/<videoId>.
 */
export function parseYouTubeVideoUrl(rawUrl?: string | null): ParsedYouTubeResult {
  const trimmed = rawUrl?.trim() || "";
  if (!trimmed) {
    return { isValid: false, error: "YouTube video URL is required." };
  }

  if (hasUnsafeScheme(trimmed)) {
    return {
      isValid: false,
      error: "Unsafe URL scheme detected. Only secure HTTPS YouTube links are allowed.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      error: "Please enter a valid YouTube video URL (e.g. https://www.youtube.com/watch?v=...).",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      isValid: false,
      error: "YouTube URL must start with https://.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!VALID_YOUTUBE_HOSTS.has(host)) {
    return {
      isValid: false,
      error: "Only youtube.com or youtu.be video links are permitted.",
    };
  }

  let videoId: string | null = null;
  const pathSegments = parsed.pathname.split("/").filter(Boolean);

  if (host === "youtu.be" || host === "www.youtu.be") {
    videoId = pathSegments[0] || null;
  } else if (parsed.pathname === "/watch" || parsed.pathname === "/watch/") {
    videoId = parsed.searchParams.get("v");
  } else if (
    pathSegments.length >= 2 &&
    (pathSegments[0] === "embed" ||
      pathSegments[0] === "shorts" ||
      pathSegments[0] === "live" ||
      pathSegments[0] === "v")
  ) {
    videoId = pathSegments[1];
  }

  if (!videoId || !VALID_YOUTUBE_ID_RE.test(videoId)) {
    return {
      isValid: false,
      error:
        "Please paste a direct YouTube video link (watch, shorts, live, or youtu.be share URL), not a channel or search page.",
    };
  }

  return {
    isValid: true,
    videoId,
    embedUrl: `https://www.youtube.com/embed/${videoId}`,
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

/**
 * Returns a strict YouTube embed URL only if valid; null otherwise.
 * Prevents arbitrary iframe hosts from ever being rendered.
 */
export function getSafeYouTubeEmbedSrc(rawUrl?: string | null): string | null {
  const result = parseYouTubeVideoUrl(rawUrl);
  return result.isValid && result.embedUrl ? result.embedUrl : null;
}

/**
 * Parse and validate a Google Drive file link for video portfolio preview.
 * Accepts:
 *   - https://drive.google.com/file/d/<FILE_ID>/view
 *   - https://drive.google.com/file/d/<FILE_ID>/preview
 *   - https://drive.google.com/file/d/<FILE_ID>/edit
 *   - https://drive.google.com/file/d/<FILE_ID>
 *   - https://drive.google.com/open?id=<FILE_ID>
 *   - https://drive.google.com/uc?id=<FILE_ID>
 * Rejects folders, Google Docs/Sheets/Slides, private schemes, and any non-Drive host.
 */
export function parseGoogleDriveVideoUrl(
  rawUrl?: string | null
): ParsedGoogleDriveResult {
  const trimmed = rawUrl?.trim() || "";
  if (!trimmed) {
    return { isValid: false, error: "Google Drive video link is required." };
  }

  if (hasUnsafeScheme(trimmed)) {
    return {
      isValid: false,
      error: "Unsafe URL scheme detected. Only secure HTTPS Google Drive links are allowed.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      error:
        "Please enter a valid Google Drive file URL (e.g. https://drive.google.com/file/d/.../view).",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      isValid: false,
      error: "Google Drive link must start with https://.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "drive.google.com") {
    return {
      isValid: false,
      error:
        "Only direct file links hosted on drive.google.com are supported (arbitrary hosts are blocked).",
    };
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, "");

  if (
    normalizedPath.includes("/drive/folders") ||
    normalizedPath.includes("/folders/")
  ) {
    return {
      isValid: false,
      error:
        "Google Drive folder links cannot be embedded. Please paste the sharing link to a single video file.",
    };
  }

  let fileId: string | null = null;
  const segments = normalizedPath.split("/").filter(Boolean);

  // Shape 1: /file/d/<FILE_ID>(/view|/preview|/edit)?
  // Handle optional /u/0 prefix like /file/u/0/d/<FILE_ID>/view
  const dIndex = segments.indexOf("d");
  if (segments[0] === "file" && dIndex !== -1 && segments[dIndex + 1]) {
    const trailing = segments[dIndex + 2];
    if (!trailing || trailing === "view" || trailing === "preview" || trailing === "edit") {
      fileId = segments[dIndex + 1];
    }
  } else if (normalizedPath === "/open" || normalizedPath === "/uc") {
    fileId = parsed.searchParams.get("id");
  }

  if (!fileId || !VALID_GDRIVE_ID_RE.test(fileId)) {
    return {
      isValid: false,
      error:
        "Unsupported Google Drive link format. Copy a file link such as https://drive.google.com/file/d/<file-id>/view with sharing enabled.",
    };
  }

  return {
    isValid: true,
    fileId,
    previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    viewUrl: `https://drive.google.com/file/d/${fileId}/view`,
  };
}

/**
 * Returns strict canonical preview and open-in-Drive URLs if valid, else null.
 */
export function getSafeGoogleDriveUrls(
  rawUrl?: string | null
): { previewUrl: string; viewUrl: string; fileId: string } | null {
  const result = parseGoogleDriveVideoUrl(rawUrl);
  if (!result.isValid || !result.previewUrl || !result.viewUrl || !result.fileId) {
    return null;
  }
  return {
    previewUrl: result.previewUrl,
    viewUrl: result.viewUrl,
    fileId: result.fileId,
  };
}

/**
 * Validates any optional http(s) URL (for posters, tickets, audio, external links).
 * Blocks dangerous schemes, rejects embedded credentials, and supports optional HTTPS-only enforcement.
 */
export function validateSafeExternalUrl(
  rawUrl: string | null | undefined,
  options?: { label?: string; requireHttps?: boolean; allowRelative?: boolean }
): { isValid: boolean; normalized: string | null; error?: string } {
  const label = options?.label || "URL";
  const trimmed = rawUrl?.trim() || "";
  if (!trimmed) {
    return { isValid: true, normalized: null };
  }

  if (options?.allowRelative && trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return { isValid: true, normalized: trimmed };
  }

  if (hasUnsafeScheme(trimmed)) {
    return {
      isValid: false,
      normalized: null,
      error: `Unsafe scheme in ${label}.`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      normalized: null,
      error: `${label} must be a valid URL starting with https://.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      isValid: false,
      normalized: null,
      error: `${label} cannot include embedded credentials.`,
    };
  }

  const allowedProtocols = options?.requireHttps ? ["https:"] : ["https:", "http:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    return {
      isValid: false,
      normalized: null,
      error: options?.requireHttps
        ? `${label} must use https://.`
        : `${label} must start with https:// or http://.`,
    };
  }

  return { isValid: true, normalized: parsed.toString() };
}
