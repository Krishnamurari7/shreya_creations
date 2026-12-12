import {
  PUBLIC_DATA_CACHE_DATA_PREFIX,
  PUBLIC_DATA_CACHE_MAX_BYTES,
  PUBLIC_DATA_CACHE_TTL_MS,
  PUBLIC_DATA_CACHE_VERSION_KEY,
  isPublicDataCacheRequest,
  isPublicDataCacheResponse,
} from "./public-response-cache-policy.mjs";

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
  return PUBLIC_DATA_CACHE_DATA_PREFIX + generation + "/" + hash;
}

function responseFromCachedObject(value, now) {
  if (!value || value.status !== 200 || typeof value.body !== "string" ||
      !Number.isFinite(value.expiresAt) || value.expiresAt <= now() ||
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
 * The bucket is private. Only explicitly allowed anonymous public PostgREST
 * responses enter it; authenticated and user-specific requests bypass it.
 */
const inFlightPublicReads = new Map();

export async function fetchCachedPublicResponse(input, init, {
  bucket, origin, anonKey, fetchImpl = fetch, now = Date.now,
}) {
  const request = new Request(input, init);
  if (!bucket || !origin || !anonKey || !isPublicDataCacheRequest(request, origin, anonKey)) {
    return fetchImpl(input, init);
  }

  let key;
  try {
    key = await cacheObjectKey(request, await currentGeneration(bucket));
  } catch {
    return fetchImpl(input, init);
  }

  let pending = inFlightPublicReads.get(key);
  if (!pending) {
    pending = (async () => {
      try {
        const cached = await bucket.get(key);
        if (cached) {
          const response = responseFromCachedObject(JSON.parse(await cached.text()), now);
          if (response) return response;
          // Delete only this expired item under the dedicated public-data prefix.
          await bucket.delete(key);
        }
      } catch {
        // Cache reads are optional; preserve the public origin response.
      }

      const response = await fetchImpl(input, init);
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
            expiresAt: now() + PUBLIC_DATA_CACHE_TTL_MS,
          }), { httpMetadata: { contentType: "application/json" } });
        }
      } catch {
        // Do not fail public rendering when cache writes fail.
      }
      return response;
    })();
    inFlightPublicReads.set(key, pending);
  }
  try {
    // Every caller receives an independent body, including concurrent misses.
    return (await pending).clone();
  } finally {
    if (inFlightPublicReads.get(key) === pending) inFlightPublicReads.delete(key);
  }
}

async function cleanupPreviousCacheGenerations(bucket, current) {
  if (typeof bucket.list !== "function" || typeof bucket.delete !== "function") return;
  let cursor;
  let pages = 0;
  do {
    const page = await bucket.list({
      prefix: PUBLIC_DATA_CACHE_DATA_PREFIX,
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    const oldKeys = (page.objects || []).map((object) => object.key)
      .filter((key) => key.startsWith(PUBLIC_DATA_CACHE_DATA_PREFIX) &&
        !key.startsWith(PUBLIC_DATA_CACHE_DATA_PREFIX + current + "/"));
    await Promise.all(oldKeys.map((key) => bucket.delete(key)));
    cursor = page.truncated ? page.cursor : null;
    pages += 1;
  } while (cursor && pages < 8);
}

export async function invalidateCachedPublicResponses(bucket) {
  if (!bucket) return true;
  try {
    const generation = crypto.randomUUID();
    await bucket.put(PUBLIC_DATA_CACHE_VERSION_KEY, generation, {
      httpMetadata: { contentType: "text/plain" },
    });
    try {
      // Bound cleanup work for the Workers Free internal subrequest allowance.
      // Only the private response-cache prefix is listed or deleted; media/
      // and the generation marker remain untouched.
      await cleanupPreviousCacheGenerations(bucket, generation);
    } catch {
      // Fresh content is already guaranteed by the new generation marker.
      // Cleanup can be retried on the next admin update.
    }
    return true;
  } catch {
    return false;
  }
}
