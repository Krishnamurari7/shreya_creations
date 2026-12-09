import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { mergePageDefaults, mergePageDefaultsForKeys, normalizePillars, PAGE_DEFAULTS } from "@/lib/cms";
import { buildSITE, buildTrustFromSite } from "@/lib/site-config";
import * as seed from "@/lib/seed";

const SITE_CONTENT_TAG = "site-content";
const PUBLIC_REVALIDATE = 3600;

function normalizeSettings(data, { mergePages = true } = {}) {
  if (!data) return null;
  return {
    ...data,
    taglineHi: data.tagline_hi ?? data.taglineHi,
    boutiqueHi: data.boutique_hi ?? data.boutiqueHi,
    introHi: data.intro_hi ?? data.introHi,
    aboutBody: data.about_body ?? data.aboutBody,
    aboutBodyHi: data.about_body_hi ?? data.aboutBodyHi,
    mapEmbedUrl: data.map_embed_url ?? data.mapEmbedUrl,
    googleReviewsUrl: data.google_reviews_url ?? data.googleReviewsUrl,
    googleRating: data.google_rating ?? data.googleRating,
    googleReviewCount: data.google_review_count ?? data.googleReviewCount,
    foundedHi: data.founded_hi ?? data.foundedHi,
    processSteps: data.process_steps ?? data.processSteps ?? [],
    heroMarquee: data.hero_marquee ?? data.heroMarquee ?? [],
    instagramEmbed: data.instagram_embed ?? data.instagramEmbed,
    defaultLanguage: data.default_language ?? data.defaultLanguage ?? "en",
    services: data.services ?? [],
    pages: mergePages ? mergePageDefaults(data.pages) : (data.pages || {}),
    aboutPillars: normalizePillars(data.about_pillars ?? data.aboutPillars),
    foundingYear: data.founding_year ?? data.foundingYear,
    studentsTaught: data.students_taught ?? data.studentsTaught,
    outfitsDelivered: data.outfits_delivered ?? data.outfitsDelivered,
    expressDeliveryHours: data.express_delivery_hours ?? data.expressDeliveryHours,
    phonePrimary: data.phone_primary ?? data.phonePrimary,
    phoneSecondary: data.phone_secondary ?? data.phoneSecondary,
    addressLine: data.address_line ?? data.addressLine,
    pincode: data.pincode,
    studioHours: data.studio_hours ?? data.studioHours,
    closedDays: data.closed_days ?? data.closedDays,
    geo_lat: data.geo_lat ?? data.geoLat,
    geo_lng: data.geo_lng ?? data.geoLng,
    geoLat: data.geo_lat ?? data.geoLat,
    geoLng: data.geo_lng ?? data.geoLng,
    whatsappNumber: data.whatsapp_number ?? data.whatsappNumber ?? data.whatsapp,
  };
}

function normalizeSyllabus(syllabus) {
  if (Array.isArray(syllabus)) return syllabus;
  if (typeof syllabus === "string") return syllabus.split("\n").filter(Boolean);
  return [];
}

function slugifyTitle(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function withSeoFields(row) {
  if (!row) return null;
  return {
    ...row,
    meta_title: row.meta_title ?? row.metaTitle ?? null,
    meta_description: row.meta_description ?? row.metaDescription ?? null,
    og_image: row.og_image ?? row.ogImage ?? null,
    image_alt: row.image_alt ?? row.imageAlt ?? null,
    focus_keyword: row.focus_keyword ?? row.focusKeyword ?? null,
  };
}

function normalizeCourse(row) {
  if (!row) return null;
  return withSeoFields({
    ...row,
    titleHi: row.title_hi ?? row.titleHi,
    compare_price: row.compare_price ?? row.comparePrice,
    preview_video: row.preview_video ?? row.previewVideo,
    course_pdf: row.course_pdf ?? row.coursePdf ?? row.pdf_url ?? row.pdfUrl,
    syllabus: normalizeSyllabus(row.syllabus),
    price: row.price != null ? Number(row.price) : row.price,
    price_tbd: row.price_tbd ?? row.priceTbd ?? false,
    price_confirmed: row.price_confirmed ?? row.priceConfirmed,
    published: row.published ?? true,
    coming_soon: row.coming_soon ?? row.comingSoon,
  });
}

function normalizeProduct(row) {
  if (!row) return null;
  return withSeoFields({
    ...row,
    ready_made: row.ready_made ?? row.readyMade ?? false,
  });
}

function normalizePortfolioItem(row) {
  if (!row) return null;
  const title = row.title || row.caption || "Portfolio piece";
  return withSeoFields({
    ...row,
    title,
    slug: row.slug || slugifyTitle(title) || `portfolio-${row.id}`,
    featured: row.featured === true,
  });
}

/** Fill empty DB fields from matching seed row — never invents a course that isn't in Supabase. */
function enrichCourseFromSeed(dbCourse) {
  if (!dbCourse?.slug) return dbCourse;
  const seedCourse = seed.COURSES.find((c) => c.slug === dbCourse.slug);
  if (!seedCourse) return dbCourse;
  const merged = { ...seedCourse, ...dbCourse };
  // Prefer real DB media/pricing; only fill blanks from seed (empty string counts as blank).
  if (!(typeof dbCourse.image === "string" && dbCourse.image.trim()) && seedCourse.image) {
    merged.image = seedCourse.image;
  }
  if (dbCourse.price == null && seedCourse.price != null) merged.price = seedCourse.price;
  if (!dbCourse.course_pdf && seedCourse.course_pdf) merged.course_pdf = seedCourse.course_pdf;
  const blank = (value) => value == null || (typeof value === "string" && !value.trim());
  for (const key of [
    "about",
    "about_hi",
    "description",
    "description_hi",
    "meta_title",
    "meta_description",
    "image_alt",
    "focus_keyword",
  ]) {
    if (blank(dbCourse[key]) && !blank(seedCourse[key])) merged[key] = seedCourse[key];
  }
  if ((!Array.isArray(dbCourse.includes) || !dbCourse.includes.length) && seedCourse.includes?.length) {
    merged.includes = seedCourse.includes;
  }
  if ((!Array.isArray(dbCourse.includes_hi) || !dbCourse.includes_hi.length) && seedCourse.includes_hi?.length) {
    merged.includes_hi = seedCourse.includes_hi;
  }
  if ((!Array.isArray(dbCourse.syllabus) || !dbCourse.syllabus.length) && seedCourse.syllabus?.length) {
    merged.syllabus = seedCourse.syllabus;
  }
  return merged;
}

function publishedSeedCourses(includeUnpublished) {
  return includeUnpublished
    ? seed.COURSES
    : seed.COURSES.filter((c) => c.published !== false);
}

/** Supabase/admin is the catalog source of truth — seed is only used offline or to enrich matching rows. */
function coursesFromDbRows(dbRows) {
  return (dbRows || []).map((row) => enrichCourseFromSeed(normalizeCourse(row)));
}

async function query(supabase, table, options = {}) {
  let q = supabase.from(table).select("*");
  if (options.eq) Object.entries(options.eq).forEach(([k, v]) => { q = q.eq(k, v); });
  if (options.filterPublished) q = q.eq("published", true);
  if (options.order) q = q.order(options.order.col, { ascending: options.order.asc ?? true });
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

/**
 * Canonical site object — always includes coursesCount from published courses.
 */
const getSiteSettingsCached = unstable_cache(
  async () => getSiteSettingsUncached(),
  ["site-settings-v6"],
  { tags: [SITE_CONTENT_TAG], revalidate: PUBLIC_REVALIDATE }
);

const getSiteSettingsForRequest = cache(() => getSiteSettingsCached());

export async function getSiteSettings() {
  return getSiteSettingsForRequest();
}

async function getSiteSettingsUncached() {
  const [courses, nextBatch] = await Promise.all([
    getCourses({ includeUnpublished: false }),
    getNextBatch(),
  ]);
  const coursesCount = courses.filter((c) => !c.is_addon).length || courses.length;

  if (!isSupabaseConfigured()) {
    const site = buildSITE(
      { ...seed.SITE, pages: mergePageDefaults(), aboutPillars: normalizePillars() },
      { coursesCount }
    );
    return {
      ...site,
      pages: mergePageDefaults(),
      aboutPillars: normalizePillars(),
    };
  }
  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from("settings").select("*").eq("id", 1).single();
    const normalized = normalizeSettings(data);
    if (!normalized) {
      return buildSITE({ ...seed.SITE, pages: mergePageDefaults() }, { coursesCount });
    }
    const merged = {
      ...seed.SITE,
      ...normalized,
      nextBatchDate: nextBatch?.start_date ?? normalized.next_batch_date ?? normalized.nextBatchDate,
      nextBatchSeats: nextBatch?.seats_left ?? normalized.next_batch_seats ?? normalized.nextBatchSeats,
      socials: {
        ...seed.SITE.socials,
        ...(normalized.socials || {}),
        facebook:
          normalized.socials?.facebook?.trim() || seed.SITE.socials.facebook,
      },
    };
    return buildSITE(merged, { coursesCount });
  } catch {
    return buildSITE({ ...seed.SITE, pages: mergePageDefaults() }, { coursesCount });
  }
}


/**
 * Public chrome only. The 300 KB settings.pages document must never be read by
 * the root layout, especially on paid-admission and authenticated routes.
 * The existing full getSiteSettings() remains available for admin-compatible
 * fallbacks; all normal public pages use page-scoped JSON projections below.
 */
const PUBLIC_SETTINGS_COLUMNS = [
  "id", "brand", "boutique", "tagline", "tagline_hi", "intro", "intro_hi",
  "about_body", "about_body_hi", "about_pillars", "whatsapp", "phone",
  "email", "address", "city", "founded", "map_embed_url", "socials",
  "services", "process_steps", "hero_marquee", "instagram_embed",
  "default_language", "updated_at", "boutique_hi", "founding_year",
  "students_taught", "outfits_delivered", "express_delivery_hours",
  "phone_primary", "phone_secondary", "address_line", "pincode",
  "studio_hours", "closed_days", "whatsapp_number", "founded_hi",
  "google_reviews_url", "google_rating", "google_review_count",
  "geo_lat", "geo_lng",
].join(",");

const getSiteChromeCached = unstable_cache(async () => {
  if (!isSupabaseConfigured()) {
    return buildSITE(
      { ...seed.SITE, pages: mergePageDefaults(), aboutPillars: normalizePillars() },
      { coursesCount: seed.COURSES.filter((course) => course.published !== false && !course.is_addon).length }
    );
  }

  const supabase = createPublicClient();
  if (!supabase) throw new Error("Public Supabase client is unavailable");
  const [settingsResult, coursesResult, nextBatch] = await Promise.all([
    supabase.from("settings")
      .select(`${PUBLIC_SETTINGS_COLUMNS},boutique_nav:pages->shop->boutiqueNav,cta_boxes:pages->ctaBoxes`)
      .eq("id", 1)
      .maybeSingle(),
    supabase.from("courses").select("is_addon").eq("published", true),
    getNextBatch(),
  ]);
  if (settingsResult.error) throw settingsResult.error;
  if (coursesResult.error) throw coursesResult.error;

  const courseRows = coursesResult.data || [];
  const coursesCount = courseRows.filter((course) => !course.is_addon).length || courseRows.length;
  const data = settingsResult.data;
  const normalized = normalizeSettings(data ? {
    ...data,
    pages: {
      shop: { boutiqueNav: data.boutique_nav },
      ctaBoxes: data.cta_boxes,
    },
  } : null, { mergePages: false });
  if (!normalized) {
    return buildSITE({ ...seed.SITE, pages: mergePageDefaults() }, { coursesCount });
  }
  return buildSITE({
    ...seed.SITE,
    ...normalized,
    nextBatchDate: nextBatch?.start_date ?? normalized.next_batch_date ?? normalized.nextBatchDate,
    nextBatchSeats: nextBatch?.seats_left ?? normalized.next_batch_seats ?? normalized.nextBatchSeats,
    socials: {
      ...seed.SITE.socials,
      ...(normalized.socials || {}),
      facebook: normalized.socials?.facebook?.trim() || seed.SITE.socials.facebook,
    },
  }, { coursesCount });
}, ["site-chrome-v1"], { tags: [SITE_CONTENT_TAG], revalidate: PUBLIC_REVALIDATE });

const getSiteChromeForRequest = cache(() => getSiteChromeCached());

export async function getSiteChromeSettings() {
  try {
    return await getSiteChromeForRequest();
  } catch {
    // Preserve the prior public rendering if a projection is temporarily unavailable.
    return getSiteSettings();
  }
}

const getPageFragmentsCached = unstable_cache(async (keyString) => {
  if (!isSupabaseConfigured()) return {};
  const keys = keyString.split(",").filter(Boolean);
  if (!keys.length) return {};
  const select = keys.map((key, index) => `page${index}:pages->${key}`).join(",");
  const supabase = createPublicClient();
  if (!supabase) throw new Error("Public Supabase client is unavailable");
  const { data, error } = await supabase.from("settings").select(select).eq("id", 1).maybeSingle();
  if (error) throw error;
  return Object.fromEntries(keys.map((key, index) => [key, data?.[`page${index}`]]));
}, ["site-page-fragments-v1"], { tags: [SITE_CONTENT_TAG], revalidate: PUBLIC_REVALIDATE });

const getSiteForPagesForRequest = cache(async (keyString) => {
  const site = await getSiteChromeSettings();
  if (!keyString) return site;
  try {
    const fragments = await getPageFragmentsCached(keyString);
    const keys = keyString.split(",").filter(Boolean);
    return { ...site, pages: { ...site.pages, ...mergePageDefaultsForKeys(fragments, keys) } };
  } catch {
    // A failing JSON projection must not remove CMS content from public pages.
    return getSiteSettings();
  }
});

/** Fetch only the public CMS sections used by this page; admin data is never cached here. */
export function getSiteSettingsForPages(...pageKeys) {
  const keys = [...new Set(pageKeys.flat())]
    .filter((key) => typeof key === "string" && Object.hasOwn(PAGE_DEFAULTS, key))
    .sort();
  return getSiteForPagesForRequest(keys.join(","));
}

const getPublishedProductsCached = unstable_cache(
  async () => fetchProducts(false),
  ["products-published"],
  { tags: [SITE_CONTENT_TAG], revalidate: PUBLIC_REVALIDATE }
);

export async function getProducts({ includeUnpublished = false } = {}) {
  if (includeUnpublished) return fetchProducts(true);
  return getPublishedProductsCached();
}

async function fetchProducts(includeUnpublished = false) {
  if (!isSupabaseConfigured()) return seed.PRODUCTS.map(normalizeProduct);
  try {
    const supabase = createPublicClient();
    let q = supabase.from("products").select("*").order("created_at", { ascending: false });
    if (!includeUnpublished) q = q.eq("published", true);
    const { data } = await q;
    const rows = data?.length ? data : seed.PRODUCTS;
    return rows.map(normalizeProduct);
  } catch {
    return seed.PRODUCTS.map(normalizeProduct);
  }
}

async function fetchProductBySlug(slug) {
  if (!isSupabaseConfigured()) {
    return normalizeProduct(seed.PRODUCTS.find((p) => p.slug === slug) || null);
  }
  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from("products").select("*").eq("slug", slug).single();
    return normalizeProduct(data || seed.PRODUCTS.find((p) => p.slug === slug) || null);
  } catch {
    return normalizeProduct(seed.PRODUCTS.find((p) => p.slug === slug) || null);
  }
}

const getPublishedCoursesCached = unstable_cache(
  async () => fetchCourses(false),
  // v2: do not permanently cache silent seed fallbacks from transient DB errors
  ["courses-published-v2"],
  { tags: [SITE_CONTENT_TAG], revalidate: PUBLIC_REVALIDATE }
);

const getPublishedCoursesForRequest = cache(() => getPublishedCoursesCached());

export async function getCourses({ includeUnpublished = false } = {}) {
  if (includeUnpublished) return fetchCourses(includeUnpublished);
  return getPublishedCoursesForRequest();
}

async function fetchCourses(includeUnpublished = false) {
  const seedList = publishedSeedCourses(includeUnpublished);
  if (!isSupabaseConfigured()) return seedList;
  const supabase = createPublicClient();
  if (!supabase) return seedList;
  const publicCourseColumns = "id,created_at,title,slug,category,price,duration,language,description,image,preview_video,published,meta_title,meta_description,og_image,image_alt,focus_keyword,title_hi,compare_price,description_hi,includes,includes_hi,course_pdf,is_addon,badge,coming_soon,updated_at";
  let q = supabase.from("courses").select(includeUnpublished ? "*" : publicCourseColumns).order("created_at", { ascending: false });
  if (!includeUnpublished) q = q.eq("published", true);
  const { data, error } = await q;
  // Throw on failure so unstable_cache does not store seed placeholders as "fresh" catalog data.
  if (error) throw error;
  // Only courses present in admin/Supabase — never append seed-only extras.
  return coursesFromDbRows(data);
}

async function fetchCourseBySlug(slug) {
  const seedCourse = seed.COURSES.find((c) => c.slug === slug) || null;
  if (!isSupabaseConfigured()) return seedCourse ? normalizeCourse(seedCourse) : null;

  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from("courses").select("*").eq("slug", slug).maybeSingle();
    // DB miss: restore seed content for known seed slugs (footer destinations).
    // Never invent a course that is not in seed or Supabase.
    if (!data) return seedCourse ? normalizeCourse(seedCourse) : null;
    return enrichCourseFromSeed(normalizeCourse(data));
  } catch {
    return seedCourse ? normalizeCourse(seedCourse) : null;
  }
}

const getPortfolioCached = unstable_cache(async () => {
  if (!isSupabaseConfigured()) return seed.PORTFOLIO.map(normalizePortfolioItem);
  const supabase = createPublicClient();
  const { data, error } = await supabase.from("portfolio")
    .select("id,title,caption,category,image,slug,image_alt,featured")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data?.length ? data : seed.PORTFOLIO).map(normalizePortfolioItem);
}, ["portfolio-public-v1"], { tags: [SITE_CONTENT_TAG], revalidate: PUBLIC_REVALIDATE });

export async function getPortfolio() {
  try {
    return await getPortfolioCached();
  } catch {
    return seed.PORTFOLIO.map(normalizePortfolioItem);
  }
}

async function fetchPortfolioBySlug(slug) {
  const fromSeed = () =>
    normalizePortfolioItem(
      seed.PORTFOLIO.find((item) => (item.slug || slugifyTitle(item.title)) === slug) || null
    );

  if (!isSupabaseConfigured()) return fromSeed();
  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from("portfolio").select("*").eq("slug", slug).maybeSingle();
    if (data) return normalizePortfolioItem(data);
    return fromSeed();
  } catch {
    return fromSeed();
  }
}

async function fetchTestimonials() {
  if (!isSupabaseConfigured()) return seed.TESTIMONIALS;
  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from("testimonials").select("*").order("created_at", { ascending: false });
    return data?.length ? data : seed.TESTIMONIALS;
  } catch {
    return seed.TESTIMONIALS;
  }
}

async function fetchTrustStats() {
  // Prefer DB trust wall; else derive from SITE defaults (same numbers as site-config).
  const fallback = buildTrustFromSite(seed.SITE);

  if (!isSupabaseConfigured()) return fallback;
  try {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("trust_stats")
      .select("label,label_hi,value")
      .eq("published", true)
      .order("sort_order", { ascending: true });
    if (!data?.length) return fallback;
    return data.map((r) => ({
      label: r.label,
      labelHi: r.label_hi,
      value: r.value,
      valueHi: r.value_hi,
    }));
  } catch {
    return fallback;
  }
}

async function fetchFaqs() {
  if (!isSupabaseConfigured()) return seed.FAQS;
  try {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("faqs")
      .select("question,question_hi,answer,answer_hi")
      .eq("published", true)
      .order("sort_order", { ascending: true });
    if (!data?.length) return seed.FAQS;
    return data.map((r) => ({
      q: r.question,
      qHi: r.question_hi,
      a: r.answer,
      aHi: r.answer_hi,
    }));
  } catch {
    return seed.FAQS;
  }
}

async function fetchPolicyPage(slug) {
  if (!isSupabaseConfigured()) return seed.POLICIES[slug] || null;
  try {
    const supabase = createPublicClient();
    const { data } = await supabase.from("policy_pages").select("slug,title,title_hi,body,body_hi").eq("slug", slug).single();
    if (!data) return seed.POLICIES[slug] || null;
    return {
      slug: data.slug,
      title: data.title,
      titleHi: data.title_hi,
      body: data.body,
      bodyHi: data.body_hi,
    };
  } catch {
    return seed.POLICIES[slug] || null;
  }
}

async function fetchLookbookPosts() {
  if (!isSupabaseConfigured()) return seed.LOOKBOOK;
  try {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("lookbook_posts")
      .select("id,created_at,title,slug,excerpt,image,published,title_hi,excerpt_hi,image_alt,focus_keyword,meta_title,meta_description,og_image")
      .eq("published", true)
      .order("created_at", { ascending: false });
    if (data?.length) return data;
    return seed.LOOKBOOK;
  } catch {
    return seed.LOOKBOOK;
  }
}

async function fetchLookbookPostBySlug(slug) {
  const fromSeed = () => seed.LOOKBOOK.find((post) => post.slug === slug) || null;

  if (!isSupabaseConfigured()) return fromSeed();
  try {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("lookbook_posts")
      .select("*")
      .eq("slug", slug)
      .eq("published", true)
      .maybeSingle();
    if (data) return data;
    return fromSeed();
  } catch {
    return fromSeed();
  }
}

async function fetchNextBatch() {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("batches")
      .select("start_date, seats_left, seats_total, course_id")
      .eq("is_active", true)
      .gte("start_date", new Date().toISOString().slice(0, 10))
      .order("start_date", { ascending: true })
      .limit(1)
      .maybeSingle();
    return data;
  } catch {
    return null;
  }
}

export async function getAdminCounts() {
  if (!isSupabaseConfigured()) {
    return {
      products: seed.PRODUCTS.length,
      courses: seed.COURSES.length,
      portfolio: seed.PORTFOLIO.length,
      testimonials: seed.TESTIMONIALS.length,
      trust: seed.TRUST.length,
      faqs: seed.FAQS.length,
      lookbook: seed.LOOKBOOK.length,
      inquiries: 0,
      unreadEnquiries: 0,
      registrations: 0,
    };
  }
  try {
    const supabase = await createClient();
    const [products, courses, portfolio, testimonials, trust, faqs, lookbook, inquiries, unread, registrations] =
      await Promise.all([
      supabase.from("products").select("id", { count: "exact", head: true }),
      supabase.from("courses").select("id", { count: "exact", head: true }),
      supabase.from("portfolio").select("id", { count: "exact", head: true }),
      supabase.from("testimonials").select("id", { count: "exact", head: true }),
      supabase.from("trust_stats").select("id", { count: "exact", head: true }),
      supabase.from("faqs").select("id", { count: "exact", head: true }),
      supabase.from("lookbook_posts").select("id", { count: "exact", head: true }),
      supabase.from("contact_inquiries").select("id", { count: "exact", head: true }),
      supabase.from("contact_inquiries").select("id", { count: "exact", head: true }).eq("is_read", false),
      supabase.from("student_registrations").select("id", { count: "exact", head: true }),
    ]);
    return {
      products: products.count ?? 0,
      courses: courses.count ?? 0,
      portfolio: portfolio.count ?? 0,
      testimonials: testimonials.count ?? 0,
      trust: trust.count ?? 0,
      faqs: faqs.count ?? 0,
      lookbook: lookbook.count ?? 0,
      inquiries: inquiries.count ?? 0,
      unreadEnquiries: unread.count ?? 0,
      registrations: registrations.count ?? 0,
    };
  } catch {
    return {
      products: seed.PRODUCTS.length,
      courses: seed.COURSES.length,
      portfolio: seed.PORTFOLIO.length,
      testimonials: seed.TESTIMONIALS.length,
      trust: seed.TRUST.length,
      faqs: seed.FAQS.length,
      lookbook: 0,
      inquiries: 0,
      unreadEnquiries: 0,
      registrations: 0,
    };
  }
}


/*
 * These readers contain only published, anonymous content. Keep private/admin,
 * admissions, checkout and authenticated student queries outside this cache.
 * R2 incremental cache persists these entries across Cloudflare Worker isolates.
 */
const publicDataCacheOptions = { tags: [SITE_CONTENT_TAG], revalidate: PUBLIC_REVALIDATE };
const productBySlugCached = unstable_cache(fetchProductBySlug, ["product-by-slug-v1"], publicDataCacheOptions);
const courseBySlugCached = unstable_cache(fetchCourseBySlug, ["course-by-slug-v1"], publicDataCacheOptions);
const portfolioBySlugCached = unstable_cache(fetchPortfolioBySlug, ["portfolio-by-slug-v1"], publicDataCacheOptions);
const testimonialsCached = unstable_cache(fetchTestimonials, ["testimonials-public-v1"], publicDataCacheOptions);
const trustStatsCached = unstable_cache(fetchTrustStats, ["trust-stats-public-v1"], publicDataCacheOptions);
const faqsCached = unstable_cache(fetchFaqs, ["faqs-public-v1"], publicDataCacheOptions);
const policyPageCached = unstable_cache(fetchPolicyPage, ["policy-page-public-v1"], publicDataCacheOptions);
const lookbookPostsCached = unstable_cache(fetchLookbookPosts, ["lookbook-posts-public-v1"], publicDataCacheOptions);
const lookbookPostBySlugCached = unstable_cache(fetchLookbookPostBySlug, ["lookbook-post-by-slug-v1"], publicDataCacheOptions);
const nextBatchCached = unstable_cache(fetchNextBatch, ["next-batch-public-v1"], publicDataCacheOptions);

export const getProductBySlug = cache((slug) => productBySlugCached(slug));
export const getCourseBySlug = cache((slug) => courseBySlugCached(slug));
export const getPortfolioBySlug = cache((slug) => portfolioBySlugCached(slug));
export const getTestimonials = cache(() => testimonialsCached());
export const getTrustStats = cache(() => trustStatsCached());
export const getFaqs = cache(() => faqsCached());
export const getPolicyPage = cache((slug) => policyPageCached(slug));
export const getLookbookPosts = cache(() => lookbookPostsCached());
export const getLookbookPostBySlug = cache((slug) => lookbookPostBySlugCached(slug));
export const getNextBatch = cache(() => nextBatchCached());

export { seed };
