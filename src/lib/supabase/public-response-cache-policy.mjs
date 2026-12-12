export const PUBLIC_DATA_CACHE_TTL_MS = 10 * 60 * 1000;
export const PUBLIC_DATA_CACHE_MAX_BYTES = 512 * 1024;
export const PUBLIC_DATA_CACHE_VERSION_KEY = "site-public-data-cache/v1/generation";
export const PUBLIC_DATA_CACHE_DATA_PREFIX = "site-public-data-cache/v1/data/";

export const PUBLIC_SETTINGS_COLUMNS = [
  "id",
  "brand",
  "boutique",
  "tagline",
  "tagline_hi",
  "intro",
  "intro_hi",
  "about_body",
  "about_body_hi",
  "about_pillars",
  "whatsapp",
  "phone",
  "email",
  "address",
  "city",
  "founded",
  "map_embed_url",
  "socials",
  "services",
  "process_steps",
  "hero_marquee",
  "instagram_embed",
  "default_language",
  "updated_at",
  "boutique_hi",
  "founding_year",
  "students_taught",
  "outfits_delivered",
  "express_delivery_hours",
  "phone_primary",
  "phone_secondary",
  "address_line",
  "pincode",
  "studio_hours",
  "closed_days",
  "whatsapp_number",
  "founded_hi",
  "google_reviews_url",
  "google_rating",
  "google_review_count",
  "geo_lat",
  "geo_lng"
].join(",");
export const PUBLIC_SETTINGS_CHROME_SELECT = PUBLIC_SETTINGS_COLUMNS +
  ",boutique_nav:pages->shop->boutiqueNav,cta_boxes:pages->ctaBoxes";
export const PUBLIC_COURSE_LIST_SELECT = "id,created_at,title,slug,category,price,duration,language,description,image,preview_video,published,meta_title,meta_description,og_image,image_alt,focus_keyword,title_hi,compare_price,description_hi,includes,includes_hi,course_pdf,is_addon,badge,coming_soon,updated_at";

// These keys are rendered publicly. customPages is excluded because it may
// contain unpublished draft entries alongside published pages.
const PUBLIC_PAGE_FRAGMENT_KEYS = new Set([
  "about",
  "home",
  "contact",
  "shop",
  "courses",
  "portfolio",
  "lookbook",
  "nri",
  "faq",
  "ladiesTailor",
  "boutiqueBoringRoad",
  "ctaBoxes",
  "homePopup",
  "boutiqueStitching",
  "boutiqueBlouse",
  "boutiqueLehenga",
  "boutiqueSuit",
  "boutiqueGown",
  "boutiqueBridal",
  "boutiqueJewellery",
  "boutiqueAccessories"
]);

const FORBIDDEN_CACHE_CONTROL = /(?:^|[,;\s])(?:private|no-store|no-cache)\b|(?:^|[,;\s])(?:s-maxage|max-age)\s*=\s*0\b/i;
function hasUnsafeVary(value) {
  return value.split(",").some((part) => {
    const name = part.trim().toLowerCase();
    return name !== "" && name !== "accept-encoding";
  });
}

function isApprovedPageProjection(selection) {
  const fragments = selection.split(",");
  if (!fragments.length || fragments.length > PUBLIC_PAGE_FRAGMENT_KEYS.size) return false;
  const keys = new Set();
  for (const [index, fragment] of fragments.entries()) {
    const match = /^page(\d+):pages->([A-Za-z][A-Za-z0-9]*)$/.exec(fragment);
    if (!match || Number(match[1]) !== index ||
        !PUBLIC_PAGE_FRAGMENT_KEYS.has(match[2]) || keys.has(match[2])) return false;
    keys.add(match[2]);
  }
  return true;
}

export function isPublicDataCacheRequest(request, supabaseUrl, anonKey) {
  if (request.method !== "GET" || request.headers.has("cookie") || request.headers.has("range")) return false;
  let url;
  try {
    url = new URL(request.url);
    if (url.origin !== new URL(supabaseUrl).origin) return false;
  } catch {
    return false;
  }
  if (request.headers.get("authorization") !== "Bearer " + anonKey ||
      request.headers.get("apikey") !== anonKey) return false;
  if (url.searchParams.getAll("select").length !== 1) return false;
  const keys = [...url.searchParams.keys()];
  const selection = url.searchParams.get("select");
  if (url.pathname === "/rest/v1/settings") {
    return keys.length === 2 && keys.every((key) => key === "select" || key === "id") &&
      url.searchParams.getAll("id").length === 1 &&
      url.searchParams.get("id") === "eq.1" &&
      (selection === PUBLIC_SETTINGS_CHROME_SELECT || isApprovedPageProjection(selection));
  }
  if (url.pathname === "/rest/v1/courses") {
    return keys.length >= 2 && keys.length <= 3 &&
      keys.every((key) => key === "select" || key === "published" || key === "order") &&
      url.searchParams.getAll("order").length <= 1 &&
      (!url.searchParams.has("order") || url.searchParams.get("order") === "created_at.desc") &&
      url.searchParams.getAll("published").length === 1 &&
      url.searchParams.get("published") === "eq.true" &&
      (selection === "is_addon" || selection === PUBLIC_COURSE_LIST_SELECT);
  }
  // Seat counts must remain live; batch queries never enter the public cache.
  return false;
}

export function isPublicDataCacheResponse(response) {
  if (response.status !== 200 ||
      !/application\/(?:json|vnd\.pgrst\.object\+json)/i.test(response.headers.get("content-type") || "") ||
      response.headers.has("set-cookie") ||
      response.headers.has("www-authenticate") ||
      /no-cache/i.test(response.headers.get("pragma") || "") ||
      hasUnsafeVary(response.headers.get("vary") || "")) return false;
  for (const name of ["cache-control", "cdn-cache-control", "cloudflare-cdn-cache-control", "surrogate-control"]) {
    if (FORBIDDEN_CACHE_CONTROL.test(response.headers.get(name) || "")) return false;
  }
  return true;
}
