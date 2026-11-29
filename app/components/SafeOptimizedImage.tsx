"use client";

import { useState } from "react";
import Image from "next/image";

interface SafeOptimizedImageProps {
  src: string;
  alt: string;
  className?: string;
  fill?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  priority?: boolean;
}

function isOptimizableSupabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".supabase.co") &&
      parsed.pathname.startsWith("/storage/v1/object/public/")
    );
  } catch {
    return false;
  }
}

export default function SafeOptimizedImage({
  src,
  alt,
  className = "",
  fill = false,
  width,
  height,
  sizes,
  priority = false,
}: SafeOptimizedImageProps) {
  const [fallbackToImg, setFallbackToImg] = useState(false);

  if (!fallbackToImg && isOptimizableSupabaseUrl(src)) {
    if (fill) {
      return (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes || "(max-width: 768px) 100vw, 50vw"}
          priority={priority}
          className={className}
          onError={() => setFallbackToImg(true)}
        />
      );
    }

    return (
      <Image
        src={src}
        alt={alt}
        width={width || 800}
        height={height || 600}
        sizes={sizes || "(max-width: 768px) 100vw, 50vw"}
        priority={priority}
        className={className}
        onError={() => setFallbackToImg(true)}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={className}
    />
  );
}
