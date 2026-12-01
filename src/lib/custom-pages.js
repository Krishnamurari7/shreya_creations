export const CUSTOM_PAGE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function publishedCustomPages(config) {
  const entries = Array.isArray(config?.entries) ? config.entries : [];
  return entries.filter((page) =>
    page?.status === "published" &&
    CUSTOM_PAGE_SLUG_PATTERN.test(page.slug || "") &&
    String(page.title || "").trim()
  );
}

export function customPageBySlug(config, slug) {
  if (!CUSTOM_PAGE_SLUG_PATTERN.test(slug || "")) return null;
  return publishedCustomPages(config).find((page) => page.slug === slug) || null;
}
