"use client";

import Image from "next/image";
import { resolveMediaSrc } from "@/lib/media";
import { mediaVariantUrl } from "@/lib/supabase/client-image-variants";
import { cn } from "@/lib/utils";

function isOptimizableSrc(src) {
  if (!src || typeof src !== "string") return false;
  if (src.startsWith("/")) return true;
  if (src.startsWith("https://") && src.includes("supabase.co")) return true;
  return false;
}

function r2VariantLoader({ src, width }) {
  if (width <= 400) return mediaVariantUrl(src, "thumb");
  if (width <= 800) return mediaVariantUrl(src, "medium");
  return src;
}

/**
 * next/image wrapper with WebP/AVIF, responsive srcset, and legacy path resolution.
 */
export default function OptimizedImage({
  src,
  alt = "",
  width,
  height,
  fill = false,
  sizes,
  priority = false,
  fetchPriority,
  quality,
  loading,
  className,
  imgClassName,
  style,
  onClick,
  ...rest
}) {
  const resolved = resolveMediaSrc(src);

  if (!resolved) return null;

  if (!isOptimizableSrc(resolved)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={resolved}
        alt={alt}
        width={width}
        height={height}
        className={cn(className, imgClassName)}
        loading={priority ? "eager" : loading || "lazy"}
        decoding="async"
        style={style}
        onClick={onClick}
        {...rest}
      />
    );
  }

  const r2Media = resolved.startsWith("/r2-media/");
  const hasR2Variants = r2Media && /-full\.webp(?:$|[?#])/.test(resolved);
  const preoptimizedWebp = resolved.startsWith("/optimized-media/") && /\.webp(?:$|[?#])/.test(resolved);
  const shared = {
    src: resolved,
    alt,
    className: cn(className, imgClassName),
    sizes: sizes || (fill ? "100vw" : undefined),
    priority,
    // Dynamic R2 routes cannot be fetched by the OpenNext image optimizer.
    // New uploads have three verified variants; legacy R2 files and
    // precompressed local WebP assets serve directly from their public URLs.
    unoptimized: (r2Media && !hasR2Variants) || preoptimizedWebp,
    ...(hasR2Variants ? { loader: r2VariantLoader } : {}),
    ...(quality != null ? { quality } : {}),
    ...(fetchPriority ? { fetchPriority } : priority ? { fetchPriority: "high" } : {}),
    style,
    onClick,
    ...rest,
  };

  if (fill) {
    return (
      <Image
        {...shared}
        fill
        loading={priority ? undefined : loading || "lazy"}
      />
    );
  }

  return (
    <Image
      {...shared}
      width={width || 800}
      height={height || 600}
      loading={priority ? undefined : loading || "lazy"}
    />
  );
}
