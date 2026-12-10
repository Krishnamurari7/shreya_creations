export const PUBLIC_DATA_CACHE_TTL_MS = 10 * 60 * 1000;
export const PUBLIC_DATA_CACHE_MAX_BYTES = 512 * 1024;
export const PUBLIC_DATA_CACHE_VERSION_KEY = "site-public-data-cache/v1/generation";

const FORBIDDEN_CACHE_CONTROL = /(?:^|,)\s*(?:private|no-store|no-cache)\b/i;

export function isPublicDataCacheRequest(request, supabaseUrl, anonKey) {
  if (request.method !== "GET" || request.headers.has("cookie") || request.headers.has("range")) return false;
  let url;
  try {
    url = new URL(request.url);
    if (url.origin !== new URL(supabaseUrl).origin) return false;
  } catch {
    return false;
  }
  const authorization = request.headers.get("authorization");
  const apiKey = request.headers.get("apikey");
  if (authorization !== "Bearer " + anonKey || apiKey !== anonKey) return false;
  const selection = url.searchParams.get("select");
  if (!selection || selection === "*" || /(?:^|,)\s*(?:pages|[a-zA-Z_][\w]*:pages)(?:,|$)/.test(selection)) return false;
  if (url.pathname === "/rest/v1/settings") {
    return url.searchParams.get("id") === "eq.1";
  }
  if (url.pathname === "/rest/v1/courses") {
    return url.searchParams.get("published") === "eq.true";
  }
  if (url.pathname === "/rest/v1/batches") {
    return url.searchParams.get("is_active") === "eq.true" &&
      selection === "start_date,seats_left,seats_total,course_id";
  }
  return false;
}

export function isPublicDataCacheResponse(response) {
  if (response.status !== 200 ||
      !/application\/(?:json|vnd\.pgrst\.object\+json)/i.test(response.headers.get("content-type") || "") ||
      response.headers.has("set-cookie")) return false;
  for (const name of ["cache-control", "cdn-cache-control", "cloudflare-cdn-cache-control", "surrogate-control"]) {
    if (FORBIDDEN_CACHE_CONTROL.test(response.headers.get(name) || "")) return false;
  }
  return true;
}
