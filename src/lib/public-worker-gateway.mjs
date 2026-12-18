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

/**
 * Wrangler's loopback preview does not exercise the named Workers HTML cache.
 * Both the flag and loopback hostname are required; production always purges.
 */
export function isIsolatedLocalPreview(request, env) {
  const host = new URL(request.url).hostname;
  return env?.PR9_LOCAL_PREVIEW === "1" &&
    (host === "127.0.0.1" || host === "localhost" || host === "[::1]");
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
    const anonymousRequest = anonymousPublicRequest(request);
    if (isIsolatedLocalPreview(request, env)) {
      // No named HTML cache in this preview, so no named purge is needed.
      return handler.fetch(anonymousRequest, env, ctx);
    }
    return ctx.exports.PublicPageCache.fetch(anonymousRequest, {
      cf: { cacheKey: publicCacheKey(request) },
    });
  }

  const response = await handler.fetch(request, env, ctx);
  // /api/admin/revalidate calls requireAdmin() before its 200 response.
  if (isAdminRevalidationSuccess(request, response) &&
      !isIsolatedLocalPreview(request, env)) {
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
