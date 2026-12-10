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
    const cached = await bucket.get(key);
    if (cached) {
      const response = responseFromCachedObject(JSON.parse(await cached.text()), now);
      if (response) return response;
      // The generated key is always inside the private response-cache prefix.
      // Remove an expired or malformed entry on access; never touch media keys.
      await bucket.delete(key);
    }
  } catch {
    // R2 is an optimization; public Supabase reads remain available.
    return fetchImpl(input, init);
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
}

export async function invalidateCachedPublicResponses(bucket) {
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
