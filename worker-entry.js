import { WorkerEntrypoint } from "cloudflare:workers";
import handler from "./.open-next/worker.js";
import { publicHtmlCacheResponse } from "./src/lib/public-html-cache-policy.mjs";
import { gatewayFetch } from "./src/lib/public-worker-gateway.mjs";
import { purgePublicPageCache } from "./src/lib/public-page-cache-purge.mjs";

// Admin, API and authenticated requests pass through without shared caching.
export default {
  fetch(request, env, ctx) {
    return gatewayFetch(request, env, ctx, handler);
  },
};

export class PublicPageCache extends WorkerEntrypoint {
  async fetch(request) {
    const response = await handler.fetch(request, this.env, this.ctx);
    return publicHtmlCacheResponse(response);
  }

  async purgeSiteContent() {
    return purgePublicPageCache(this.ctx.cache);
  }
}
