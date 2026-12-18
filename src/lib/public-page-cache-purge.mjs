/** Fail closed when the production named HTML cache cannot be purged. */
export async function purgePublicPageCache(cache) {
  if (!cache || typeof cache.purge !== "function") {
    throw new Error("Public page cache purge is unavailable");
  }
  const result = await cache.purge({ tags: ["site-content"] });
  if (result?.success !== true) {
    throw new Error("Public page cache purge was not accepted");
  }
  return result;
}
