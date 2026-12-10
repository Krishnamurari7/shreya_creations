import { getCloudflareContext } from "@opennextjs/cloudflare";
import { R2_MEDIA_ENABLED } from "@/lib/r2-media-config";

/**
 * Mirror an admin-uploaded public object into the private R2 bucket.
 * Supabase remains the source of truth and is retained if the mirror fails.
 */
export async function mirrorUploadedMedia(path, bytes, contentType) {
  if (!R2_MEDIA_ENABLED) return "";
  try {
    const bucket = getCloudflareContext().env.NEXT_INC_CACHE_R2_BUCKET;
    if (!bucket) throw new Error("R2 binding unavailable");
    const object = await bucket.put(`media/${path}`, bytes, {
      httpMetadata: { contentType },
    });
    if (!object || object.size !== bytes.byteLength) {
      throw new Error("R2 copy size mismatch");
    }
    return "";
  } catch {
    return "R2 mirror failed; the Supabase original remains available.";
  }
}
