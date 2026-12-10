// Switch on only after the checksum-verified R2 migration and binding are live.
import { R2_MEDIA_ENABLED } from "@/lib/r2-media-config";

/** Keep the existing Supabase upload as source of truth while mirroring public media. */
export async function mirrorPublicMedia(paths) {
  if (!R2_MEDIA_ENABLED || !paths?.length) return "";
  try {
    const response = await fetch("/api/admin/mirror-media", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paths }),
    });
    if (response.ok) return "";
    const body = await response.json().catch(() => ({}));
    return body.error || "R2 mirror failed; the Supabase original remains available.";
  } catch {
    return "R2 mirror failed; the Supabase original remains available.";
  }
}
