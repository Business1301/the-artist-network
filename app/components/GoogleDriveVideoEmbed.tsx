"use client";

import { useEffect, useState } from "react";
import { getSafeGoogleDriveUrls } from "@/lib/utils/mediaUrls";

interface GoogleDriveVideoEmbedProps {
  mediaUrl: string;
  title: string;
  compact?: boolean;
}

function GoogleDriveVideoFrame({
  previewUrl,
  viewUrl,
  title,
  compact,
}: {
  previewUrl: string;
  viewUrl: string;
  title: string;
  compact: boolean;
}) {
  const [embedStatus, setEmbedStatus] = useState<"loading" | "loaded" | "fallback">("loading");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setEmbedStatus((prev) => (prev === "loading" ? "fallback" : prev));
    }, 10000);

    return () => window.clearTimeout(timer);
  }, []);

  if (embedStatus === "fallback") {
    return (
      <div className="w-full h-full bg-zinc-950 text-white flex flex-col items-center justify-center p-4 text-center gap-2.5">
        <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-lg">
          ▶
        </div>
        <div>
          <p className="text-xs font-bold text-white">
            Embedded preview unavailable
          </p>
          <p className="text-[11px] text-zinc-300 mt-0.5 max-w-[240px]">
            Google Drive prevented inline playback here. Watch directly on Drive:
          </p>
        </div>
        <a
          href={viewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-zinc-900 hover:bg-purple-50 text-xs font-bold transition-colors shadow-sm"
        >
          Open in Google Drive ↗
        </a>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black">
      {embedStatus === "loading" && (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-zinc-950/90 text-zinc-300 gap-2 pointer-events-none"
          aria-hidden="true"
        >
          <div className="w-5 h-5 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-[11px] font-medium">
            {compact ? "Loading preview..." : "Loading Google Drive video..."}
          </span>
        </div>
      )}

      <iframe
        src={previewUrl}
        title={title || "Google Drive performance video"}
        loading="lazy"
        allow="autoplay; fullscreen"
        allowFullScreen
        referrerPolicy="no-referrer"
        className="w-full h-full border-0"
        onLoad={() => setEmbedStatus("loaded")}
        onError={() => setEmbedStatus("fallback")}
      />
    </div>
  );
}

/**
 * Renders an inline 16:9 Google Drive video preview iframe strictly pinned to
 * https://drive.google.com/file/d/<FILE_ID>/preview, with an automatic
 * error/timeout fallback state and an "Open in Google Drive" action.
 */
export default function GoogleDriveVideoEmbed({
  mediaUrl,
  title,
  compact = false,
}: GoogleDriveVideoEmbedProps) {
  const driveUrls = getSafeGoogleDriveUrls(mediaUrl);

  if (!driveUrls) {
    return (
      <div className="w-full h-full bg-zinc-900 text-zinc-200 flex flex-col items-center justify-center p-4 text-center gap-2">
        <span className="text-xl" aria-hidden="true">
          🎥
        </span>
        <p className="text-xs font-semibold text-zinc-200">
          Google Drive video preview unavailable
        </p>
        <p className="text-[11px] text-zinc-400">
          Unsupported or invalid Google Drive video URL.
        </p>
      </div>
    );
  }

  return (
    <GoogleDriveVideoFrame
      key={driveUrls.previewUrl}
      previewUrl={driveUrls.previewUrl}
      viewUrl={driveUrls.viewUrl}
      title={title}
      compact={compact}
    />
  );
}
