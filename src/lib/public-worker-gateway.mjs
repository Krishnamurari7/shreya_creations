import {
  anonymousPublicRequest,
  isAdminRevalidationSuccess,
  isPublicHtmlRequest,
  publicCacheKey,
} from "./public-html-cache-policy.mjs";

/** Route only anonymous known public HTML through the named cache. */
export async function gatewayFetch(request, env, ctx, handler) {
  if (isPublicHtmlRequest(request)) {
    return ctx.exports.PublicPageCache.fetch(anonymousPublicRequest(request), {
      cf: { cacheKey: publicCacheKey(request) },
    });
  }

  const response = await handler.fetch(request, env, ctx);
  // /api/admin/revalidate calls requireAdmin() before its 200 response.
  if (isAdminRevalidationSuccess(request, response)) {
    try {
      await ctx.exports.PublicPageCache.purgeSiteContent();
    } catch {
      return Response.json(
        { ok: false, error: "Public page cache could not refresh; retry revalidation." },
        { status: 503, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  }
  return response;
}
