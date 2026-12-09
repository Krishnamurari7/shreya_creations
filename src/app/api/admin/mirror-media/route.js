import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireAdmin } from "@/lib/supabase/auth";

export const dynamic = "force-dynamic";

const TYPES = {
  webp: "image/webp", avif: "image/avif", jpg: "image/jpeg",
  jpeg: "image/jpeg", png: "image/png", gif: "image/gif",
  mp4: "video/mp4", webm: "video/webm", pdf: "application/pdf",
};
const MAX_BYTES = 50 * 1024 * 1024;

function validPath(path) {
  return typeof path === "string" && path.length > 0 && path.length <= 500 &&
    /^[a-zA-Z0-9/_\-.]+$/.test(path) &&
    path.split("/").every((part) => part && part !== "." && part !== "..") &&
    Boolean(TYPES[path.split(".").pop()?.toLowerCase()]);
}

export async function POST(request) {
  const session = await requireAdmin();
  if (!session.ok) {
    return Response.json({ error: session.message }, {
      status: session.status, headers: { "Cache-Control": "private, no-store" },
    });
  }

  let paths;
  try {
    ({ paths } = await request.json());
  } catch {
    paths = null;
  }
  if (!Array.isArray(paths) || paths.length < 1 || paths.length > 3 ||
      paths.some((path) => !validPath(path))) {
    return Response.json({ error: "Invalid public media paths." }, {
      status: 400, headers: { "Cache-Control": "private, no-store" },
    });
  }

  let bucket;
  try {
    bucket = getCloudflareContext().env.NEXT_INC_CACHE_R2_BUCKET;
  } catch {
    bucket = null;
  }
  if (!bucket) {
    return Response.json({ error: "R2 is not configured." }, {
      status: 503, headers: { "Cache-Control": "private, no-store" },
    });
  }

  const copied = [];
  for (const path of [...new Set(paths)]) {
    const sourceUrl = session.supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
    const response = await fetch(sourceUrl, { cache: "no-store" });
    if (!response.ok || !response.body) {
      return Response.json({ error: `Source media unavailable: ${path}`, copied }, {
        status: 502, headers: { "Cache-Control": "private, no-store" },
      });
    }
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > MAX_BYTES) {
      await response.body.cancel();
      return Response.json({ error: "Source media exceeds the 50 MB mirror limit.", copied }, {
        status: 413, headers: { "Cache-Control": "private, no-store" },
      });
    }

    const contentType = TYPES[path.split(".").pop().toLowerCase()];
    const cacheControl = /\d{13}-/.test(path) ? "public, max-age=2592000, immutable" : "public, max-age=3600";
    const object = await bucket.put(`media/${path}`, response.body, {
      httpMetadata: { contentType, cacheControl },
    });
    if (!object || (contentLength && object.size !== contentLength)) {
      return Response.json({ error: `R2 verification failed: ${path}`, copied }, {
        status: 502, headers: { "Cache-Control": "private, no-store" },
      });
    }
    copied.push({ path, bytes: object.size });
  }

  return Response.json({ ok: true, copied }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
