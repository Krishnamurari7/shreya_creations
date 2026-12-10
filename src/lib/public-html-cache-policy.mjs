// Only anonymous HTML for known public routes may enter the Worker page cache.
const STATIC_PATHS = new Set([
  "/", "/about", "/contact", "/faq", "/register", "/courses", "/portfolio",
  "/blog", "/shop", "/boutique-boring-road", "/hire-trained-professionals",
  "/ladies-tailor-patna", "/nri-clients",
]);
const SINGLE_SLUG = /^\/(?:blog|boutique|courses|pages|policies|portfolio|shop)\/[a-z0-9-]+$/;
const OFFER_SLUG = /^\/courses\/offers\/[a-z0-9-]+$/;
const TRACKING_KEYS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
  "gclid", "gbraid", "wbraid", "fbclid", "gad_source", "gad_campaignid",
]);
const ANALYTICS_COOKIE = /^(?:_ga(?:_.+)?|_gid|_gcl_au|_fbp|_fbc|__cf_bm|cf_clearance)$/;

export function isPublicHtmlRequest(request) {
  if (request.method !== "GET") return false;
  const headers = request.headers;
  if (!/\btext\/html\b/i.test(headers.get("accept") || "")) return false;
  for (const name of ["authorization", "rsc", "next-router-state-tree", "next-router-prefetch",
    "next-router-segment-prefetch", "next-action", "range", "x-middleware-prefetch"]) {
    if (headers.has(name)) return false;
  }
  if (/prefetch/i.test(headers.get("purpose") || "") ||
      /prefetch/i.test(headers.get("sec-purpose") || "")) return false;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/hi(?=\/|$)/, "") || "/";
  if (!STATIC_PATHS.has(path) && !SINGLE_SLUG.test(path) && !OFFER_SLUG.test(path)) return false;
  if ([...url.searchParams.keys()].some((key) => !TRACKING_KEYS.has(key))) return false;
  const cookie = headers.get("cookie");
  if (cookie && cookie.split(";").some((part) => {
    const name = part.trim().split("=", 1)[0];
    return !ANALYTICS_COOKIE.test(name);
  })) return false;
  return true;
}

export function publicCacheKey(request) {
  // Tracking parameters do not affect server-rendered public HTML.
  return new URL(request.url).pathname;
}

export function anonymousPublicRequest(request) {
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  return new Request(request, { headers });
}

const SHARED_CACHE_FORBIDDEN = /(?:^|,)\s*(?:private|no-store|no-cache)\b/i;
const SENSITIVE_VARY = /(?:^|,)\s*(?:\*|cookie|authorization|rsc)\s*(?:,|$)/i;

export function isCacheableHtmlResponse(response) {
  if (response.status !== 200 ||
      !/\btext\/html\b/i.test(response.headers.get("content-type") || "") ||
      response.headers.has("set-cookie") ||
      response.headers.has("www-authenticate")) return false;
  for (const name of ["cache-control", "cdn-cache-control",
    "cloudflare-cdn-cache-control", "surrogate-control"]) {
    if (SHARED_CACHE_FORBIDDEN.test(response.headers.get(name) || "")) return false;
  }
  if (/no-cache/i.test(response.headers.get("pragma") || "") ||
      SENSITIVE_VARY.test(response.headers.get("vary") || "")) return false;
  return true;
}

/** The route checks requireAdmin() before its successful response can purge. */
export function isAdminRevalidationSuccess(request, response) {
  return request.method === "POST" &&
    new URL(request.url).pathname === "/api/admin/revalidate" &&
    response.status === 200;
}

/** Preserve private/no-store origin responses exactly; cache only explicitly safe HTML. */
export function publicHtmlCacheResponse(response) {
  if (!isCacheableHtmlResponse(response)) return response;
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "public, max-age=0, s-maxage=300");
  headers.append("Cache-Tag", "site-content");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
