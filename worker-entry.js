import { WorkerEntrypoint } from "cloudflare:workers";
import handler from "./.open-next/worker.js";
import {
  anonymousPublicRequest,
  isCacheableHtmlResponse,
  isPublicHtmlRequest,
  publicCacheKey,
} from "./src/lib/public-html-cache-policy.mjs";

// The default entrypoint never caches: admin, APIs, auth, and private pages pass
// through the existing OpenNext handler without any response changes.
export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (isPublicHtmlRequest(request)) {
      return ctx.exports.PublicPageCache.fetch(anonymousPublicRequest(request), {
        cf: { cacheKey: publicCacheKey(request) },
      });
    }

    const response = await handler.fetch(request, env, ctx);
    // This route performs requireAdmin() before returning 200. Only a verified
    // admin revalidation may purge shared public HTML across all data centers.
    if (path === "/api/admin/revalidate" && request.method === "POST" && response.ok) {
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
  },
};

export class PublicPageCache extends WorkerEntrypoint {
  async fetch(request) {
    const response = await handler.fetch(request, this.env, this.ctx);
    if (!isCacheableHtmlResponse(response)) return response;

    const headers = new Headers(response.headers);
    // Browser revalidates; only Cloudflare's shared cache holds public HTML.
    headers.set("Cache-Control", "public, max-age=0, s-maxage=300");
    headers.append("Cache-Tag", "site-content");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  async purgeSiteContent() {
    return this.ctx.cache.purge({ tags: ["site-content"] });
  }
}

// OpenNext persistent R2 cache Durable Objects are exported by the generated worker.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
