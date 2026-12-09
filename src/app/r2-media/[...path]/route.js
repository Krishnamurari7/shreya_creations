import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const SOURCE = "https://mvnllmfidxslxfqexkxs.supabase.co/storage/v1/object/public/media/";

function validParts(parts) {
  return Array.isArray(parts) && parts.length > 0 && parts.every((part) =>
    typeof part === "string" && part.length > 0 && part !== "." && part !== ".." &&
    !part.includes("\\") && !/[\x00-\x1f]/.test(part)
  );
}

function sourceUrl(parts) {
  return SOURCE + parts.map(encodeURIComponent).join("/");
}

function missingCopy(parts) {
  const response = Response.redirect(sourceUrl(parts), 307);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function objectHeaders(object, parts, length) {
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has("Content-Type")) {
    const path = parts.join("/").toLowerCase();
    const type = path.endsWith(".webp") ? "image/webp"
      : path.endsWith(".png") ? "image/png"
      : /\.jpe?g$/.test(path) ? "image/jpeg"
      : path.endsWith(".mp4") ? "video/mp4"
      : path.endsWith(".pdf") ? "application/pdf"
      : "application/octet-stream";
    headers.set("Content-Type", type);
  }
  headers.set("ETag", object.httpEtag);
  headers.set("Last-Modified", object.uploaded.toUTCString());
  headers.set("Accept-Ranges", "bytes");
  headers.set("Content-Length", String(length));
  headers.set("X-Content-Type-Options", "nosniff");
  const versioned = parts.some((part) => /^\d{13}-/.test(part) || /-[a-f0-9]{8,}\./i.test(part));
  headers.set("Cache-Control", versioned
    ? "public, max-age=2592000, immutable"
    : "public, max-age=3600");
  return headers;
}

async function handle(request, context, headOnly) {
  const parts = (await context.params).path;
  if (!validParts(parts)) return new Response("Invalid media path", { status: 400 });
  let bucket;
  try {
    bucket = getCloudflareContext().env.NEXT_INC_CACHE_R2_BUCKET;
  } catch {
    return missingCopy(parts);
  }
  if (!bucket) return missingCopy(parts);
  const key = `media/${parts.join("/")}`;
  let object;
  try {
    object = headOnly ? await bucket.head(key) : await bucket.get(key, { range: request.headers });
  } catch (error) {
    if (String(error?.message || "").endsWith("(10039)")) {
      const head = await bucket.head(key);
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${head?.size || 0}`, "Cache-Control": "no-store" },
      });
    }
    throw error;
  }
  if (!object) return missingCopy(parts);
  const range = !headOnly && object.range && (
    object.range.offset > 0 || object.range.length < object.size
  ) ? object.range : null;
  const headers = objectHeaders(object, parts, range?.length ?? object.size);
  if (range) {
    headers.set("Content-Range", `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`);
  }
  return new Response(headOnly ? null : object.body, { status: range ? 206 : 200, headers });
}

export function GET(request, context) {
  return handle(request, context, false);
}

export function HEAD(request, context) {
  return handle(request, context, true);
}
