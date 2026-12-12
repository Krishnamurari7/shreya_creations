import test from "node:test";
import assert from "node:assert/strict";
import { PUBLIC_DATA_CACHE_DATA_PREFIX, PUBLIC_SETTINGS_CHROME_SELECT } from "../src/lib/supabase/public-response-cache-policy.mjs";
import {
  fetchCachedPublicResponse,
  invalidateCachedPublicResponses,
} from "../src/lib/supabase/public-response-cache-core.mjs";

const origin = "https://example.supabase.co";
const anonKey = "sb_publishable_test";
const url = origin + "/rest/v1/settings?select=" + encodeURIComponent(PUBLIC_SETTINGS_CHROME_SELECT) + "&id=eq.1";
const headers = { apikey: anonKey, Authorization: "Bearer " + anonKey };

function fakeBucket() {
  const objects = new Map();
  const deleted = [];
  return {
    objects, deleted,
    async delete(key) {
      assert.equal(key.startsWith(PUBLIC_DATA_CACHE_DATA_PREFIX), true);
      deleted.push(key);
      objects.delete(key);
    },
    async get(key) {
      const value = objects.get(key);
      return value === undefined ? null : { text: async () => value };
    },
    async put(key, value) {
      objects.set(key, value);
    },
    async list({ prefix }) {
      return { objects: [...objects.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })), truncated: false };
    },
  };
}

test("anonymous public response is reused, expires, and refreshes after admin invalidation", async () => {
  const bucket = fakeBucket();
  bucket.objects.set("media/original.webp", "preserve");
  let clock = 10_000;
  let calls = 0;
  const options = {
    bucket, origin, anonKey, now: () => clock,
    fetchImpl: async () => new Response(JSON.stringify({ value: ++calls }), {
      headers: { "Content-Type": "application/json", "Content-Range": "0-0/1" },
    }),
  };
  const first = await fetchCachedPublicResponse(url, { headers }, options);
  const second = await fetchCachedPublicResponse(url, { headers }, options);
  assert.deepEqual(await first.json(), { value: 1 });
  assert.deepEqual(await second.json(), { value: 1 });
  assert.equal(second.headers.get("content-range"), "0-0/1");
  assert.equal(calls, 1);
  assert.equal(await invalidateCachedPublicResponses(bucket), true);
  assert.equal(bucket.objects.get("media/original.webp"), "preserve");
  assert.equal(bucket.deleted.length, 1);
  const afterSave = await fetchCachedPublicResponse(url, { headers }, options);
  assert.deepEqual(await afterSave.json(), { value: 2 });
  clock += 10 * 60 * 1000 + 1;
  const afterExpiry = await fetchCachedPublicResponse(url, { headers }, options);
  assert.deepEqual(await afterExpiry.json(), { value: 3 });
  assert.equal(calls, 3);
  assert.equal(bucket.deleted.length, 2);
});

test("private sessions and no-store responses are never read from or written to R2", async () => {
  const bucket = fakeBucket();
  let calls = 0;
  const options = {
    bucket, origin, anonKey,
    fetchImpl: async () => new Response(JSON.stringify({ value: ++calls }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
    }),
  };
  await fetchCachedPublicResponse(url, { headers }, options);
  await fetchCachedPublicResponse(url, { headers }, options);
  assert.equal(calls, 2);
  assert.equal(bucket.objects.size, 0);

  const sessionOptions = {
    ...options,
    fetchImpl: async () => new Response(JSON.stringify({ value: ++calls }), {
      headers: { "Content-Type": "application/json" },
    }),
  };
  await fetchCachedPublicResponse(url, {
    headers: { ...headers, Authorization: "Bearer signed-in-user-token" },
  }, sessionOptions);
  assert.equal(bucket.objects.size, 0);
  assert.equal(calls, 3);
});

test("R2 errors bypass optimization without blocking origin, and failed invalidation is reported", async () => {
  const bucket = {
    get: async () => { throw new Error("R2 unavailable"); },
    put: async () => { throw new Error("R2 unavailable"); },
  };
  let calls = 0;
  const result = await fetchCachedPublicResponse(url, { headers }, {
    bucket, origin, anonKey,
    fetchImpl: async () => {
      calls += 1;
      return new Response("[]", { headers: { "Content-Type": "application/json" } });
    },
  });
  assert.equal(result.status, 200);
  assert.equal(calls, 1);
  assert.equal(await invalidateCachedPublicResponses(bucket), false);
});

test("concurrent public misses share one origin read and independent response bodies", async () => {
  const bucket = fakeBucket();
  let calls = 0;
  const options = {
    bucket, origin, anonKey,
    fetchImpl: async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      return new Response(JSON.stringify({ value: 42 }), {
        headers: { "Content-Type": "application/json" },
      });
    },
  };
  const responses = await Promise.all(Array.from({ length: 8 }, () =>
    fetchCachedPublicResponse(url, { headers }, options)));
  assert.equal(calls, 1);
  assert.deepEqual(await Promise.all(responses.map((response) => response.json())),
    Array.from({ length: 8 }, () => ({ value: 42 })));
});
