import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/config";
import {
  PUBLIC_DATA_CACHE_MAX_BYTES,
  PUBLIC_DATA_CACHE_TTL_MS,
  PUBLIC_DATA_CACHE_VERSION_KEY,
  isPublicDataCacheRequest,
  isPublicDataCacheResponse,
} from "@/lib/supabase/public-response-cache-policy.mjs";

const DATA_PREFIX = "site-public-data-cache/v1/data/";

function publicCacheBucket() {
  try {
    return getCloudflareContext().env.NEXT_INC_CACHE_R2_BUCKET || null;
  } catch {
    return null;
  }
}

async function currentGeneration(bucket) {
  const object = await bucket.get(PUBLIC_DATA_CACHE_VERSION_KEY);
  if (!object) return "initial";
  const value = (await object.text()).trim();
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(value)) throw new Error("Invalid public data cache generation");
  return value;
}

async function cacheObjectKey(request, generation) {
  const fingerprint = [
    request.url,
    request.headers.get("accept") || "",
    request.headers.get("accept-profile") || "",
    request.headers.get("prefer") || "",
  ].join("\n");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fingerprint));
  const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return DATA_PREFIX + generation + "/" + hash;
}

function responseFromCachedObject(value) {
  if (!value || value.status !== 200 || typeof value.body !== "string" ||
      !Number.isFinite(value.expiresAt) || value.expiresAt <= Date.now() ||
      typeof value.contentType !== "string") return null;
  const headers = new Headers({ "Content-Type": value.contentType });
  if (typeof value.contentRange === "string" && value.contentRange) {
    headers.set("Content-Range", value.contentRange);
  }
  if (typeof value.contentProfile === "string" && value.contentProfile) {
    headers.set("Content-Profile", value.contentProfile);
  }
  return new Response(value.body, { status: 200, headers });
}

/**
 * Cache only known anonymous public PostgREST GETs in the existing private R2
 * bucket. Authenticated, admin, write and user-specific requests bypass this.
 */
export async function fetchPublicSupabase(input, init) {
  const request = new Request(input, init);
  const origin = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!origin || !anonKey || !isPublicDataCacheRequest(request, origin, anonKey)) {
    return fetch(input, init);
  }
  const bucket = publicCacheBucket();
  if (!bucket) return fetch(input, init);

  let key;
  try {
    key = await cacheObjectKey(request, await currentGeneration(bucket));
    const cached = await bucket.get(key);
    if (cached) {
      const response = responseFromCachedObject(JSON.parse(await cached.text()));
      if (response) return response;
    }
  } catch {
    // R2 is an optimization; public Supabase reads remain available.
    return fetch(input, init);
  }

  const response = await fetch(input, init);
  if (!isPublicDataCacheResponse(response)) return response;
  try {
    const body = await response.clone().text();
    if (new TextEncoder().encode(body).byteLength <= PUBLIC_DATA_CACHE_MAX_BYTES) {
      await bucket.put(key, JSON.stringify({
        status: 200,
        body,
        contentType: response.headers.get("content-type"),
        contentRange: response.headers.get("content-range"),
        contentProfile: response.headers.get("content-profile"),
        expiresAt: Date.now() + PUBLIC_DATA_CACHE_TTL_MS,
      }), { httpMetadata: { contentType: "application/json" } });
    }
  } catch {
    // Do not fail public rendering when cache writes fail.
  }
  return response;
}

/** Bump the cache generation before purging HTML after a successful admin save. */
export async function invalidatePublicSupabaseCache() {
  const bucket = publicCacheBucket();
  if (!bucket) return true;
  try {
    await bucket.put(PUBLIC_DATA_CACHE_VERSION_KEY, crypto.randomUUID(), {
      httpMetadata: { contentType: "text/plain" },
    });
    return true;
  } catch {
    return false;
  }
}
