import {
  anonymousPublicRequest,
  isAdminRevalidationSuccess,
  isPublicHtmlRequest,
  publicCacheKey,
} from "./public-html-cache-policy.mjs";

const LEGACY_PROBE_PATH = /^\/wp-[^/]*(?:\/|$)|\.(?:php|asp|aspx)$/i;

export function isLegacyProbeRequest(request) {
  return LEGACY_PROBE_PATH.test(new URL(request.url).pathname);
}

/** Route only anonymous known public HTML through the named cache. */
export async function gatewayFetch(request, env, ctx, handler) {
  // The site has no PHP/WordPress routes. Reject automated legacy probes before
  // Next.js rendering, which is costly and has produced application 500s.
  if (isLegacyProbeRequest(request)) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
    });
  }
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
