import { createClient } from "@/lib/supabase/client";
import { mirrorPublicMedia } from "@/lib/supabase/mirror-r2";
import { prepareImageVariants, VERSIONED_MEDIA_CACHE_CONTROL } from "@/lib/supabase/client-image-variants";

const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

async function imageDimensions(file) {
  if (typeof createImageBitmap !== "function") return {};
  try {
    const bitmap = await createImageBitmap(file);
    const dimensions = { width: bitmap.width, height: bitmap.height };
    bitmap.close?.();
    return dimensions;
  } catch {
    return {};
  }
}

// Upload directly from the admin browser to avoid proxy request limits on Cloudflare.
export async function uploadAdminImage(file, { folder = "uploads", altEn = "", altHi = "", hero = false } = {}) {
  if (!IMAGE_TYPES[file?.type]) throw new Error("Choose a JPG, PNG, WebP or AVIF image.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Choose an image smaller than 15 MB.");

  const supabase = createClient();
  if (!supabase) throw new Error("Connect Supabase to upload images.");

  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) throw new Error("Session expired. Log in again at /admin/login.");

  const variants = await prepareImageVariants(file, { hero });
  const safeFolder = /^[a-z0-9/_-]+$/i.test(folder) && !folder.includes("..") ? folder.replace(/^\/+|\/+$/g, "") : "uploads";
  const basePath = `${safeFolder}/${Date.now()}-${crypto.randomUUID()}`;
  const path = `${basePath}-full.webp`;
  const uploaded = [];
  try {
    for (const variant of ["thumb", "medium", "full"]) {
      const variantPath = `${basePath}-${variant}.webp`;
      const { error } = await supabase.storage.from("media").upload(variantPath, variants[variant], {
        contentType: "image/webp",
        cacheControl: VERSIONED_MEDIA_CACHE_CONTROL,
        upsert: false,
      });
      if (error) throw error;
      uploaded.push(variantPath);
    }
  } catch (error) {
    if (uploaded.length) await supabase.storage.from("media").remove(uploaded);
    throw error;
  }

  const { data } = supabase.storage.from("media").getPublicUrl(path);
  const { error: libraryError } = await supabase.from("media_library").insert({
    file_path: path,
    public_url: data.publicUrl,
    alt_text_en: altEn || null,
    alt_text_hi: altHi || null,
    uploaded_by: auth.user.id,
    ...(await imageDimensions(variants.full)),
  });

  const mirrorWarning = await mirrorPublicMedia(uploaded);

  return {
    path,
    url: data.publicUrl,
    mediumUrl: supabase.storage.from("media").getPublicUrl(`${basePath}-medium.webp`).data.publicUrl,
    thumbnailUrl: supabase.storage.from("media").getPublicUrl(`${basePath}-thumb.webp`).data.publicUrl,
    warning: [libraryError ? "Image uploaded, but its Media Library record could not be saved." : "", mirrorWarning].filter(Boolean).join(" "),
  };
}
