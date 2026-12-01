/** Browser-only image preparation. No paid image transformation service is used. */
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

export const VERSIONED_MEDIA_CACHE_CONTROL = "2592000";

export function mediaVariantUrl(url, variant = "thumb") {
  if (typeof url !== "string" || !/-full\.webp(?:$|[?#])/.test(url)) return url;
  return url.replace(/-full\.webp(?=$|[?#])/, `-${variant}.webp`);
}

async function compress(file, { maxSizeMB, maxWidthOrHeight }) {
  // Lazy import keeps the compression library out of the public site bundle.
  const { default: imageCompression } = await import("browser-image-compression");
  const result = await imageCompression(file, {
    maxSizeMB,
    maxWidthOrHeight,
    fileType: "image/webp",
    initialQuality: 0.82,
    maxIteration: 10,
    useWebWorker: false,
  });
  if (result.type !== "image/webp") throw new Error("This browser cannot create WebP images.");
  return result;
}

export async function prepareImageVariants(file, { hero = false } = {}) {
  if (!IMAGE_TYPES.has(file?.type)) throw new Error("Choose a JPG, PNG, WebP or AVIF image.");
  if (file.size > 15 * 1024 * 1024) throw new Error("Choose an image smaller than 15 MB.");

  try {
    const full = await compress(file, {
      maxSizeMB: hero ? 0.25 : 0.15,
      maxWidthOrHeight: hero ? 1920 : 1600,
    });
    const medium = await compress(full, { maxSizeMB: 0.1, maxWidthOrHeight: 800 });
    const thumb = await compress(full, { maxSizeMB: 0.045, maxWidthOrHeight: 400 });
    return { full, medium, thumb };
  } catch (error) {
    throw new Error(`Image optimization failed: ${error instanceof Error ? error.message : "try another browser or image"}`);
  }
}
