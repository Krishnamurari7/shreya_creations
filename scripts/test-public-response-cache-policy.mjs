import test from "node:test";
import assert from "node:assert/strict";
import {
  isPublicDataCacheRequest,
  isPublicDataCacheResponse,
} from "../src/lib/supabase/public-response-cache-policy.mjs";

const origin = "https://example.supabase.co";
const anonKey = "sb_publishable_test";
const headers = { apikey: anonKey, Authorization: "Bearer " + anonKey };

function request(path, options = {}) {
  return new Request(origin + path, { headers, ...options });
}

test("only selected anonymous public queries can use the R2 data cache", () => {
  assert.equal(isPublicDataCacheRequest(request("/rest/v1/settings?select=id%2Cbrand&id=eq.1"), origin, anonKey), true);
  assert.equal(isPublicDataCacheRequest(request("/rest/v1/settings?select=page0%3Apages-%3Ehome&id=eq.1"), origin, anonKey), true);
  assert.equal(isPublicDataCacheRequest(request("/rest/v1/courses?select=is_addon&published=eq.true"), origin, anonKey), true);
  assert.equal(isPublicDataCacheRequest(request("/rest/v1/batches?select=start_date%2Cseats_left%2Cseats_total%2Ccourse_id&is_active=eq.true"), origin, anonKey), true);
});

test("admin, personalized, write and broad queries bypass the R2 data cache", () => {
  for (const path of [
    "/rest/v1/settings?select=*&id=eq.1",
    "/rest/v1/settings?select=pages&id=eq.1",
    "/rest/v1/settings?select=id%2Cbrand",
    "/rest/v1/courses?select=*",
    "/rest/v1/courses?select=id%2Ctitle&published=eq.false",
    "/rest/v1/batches?select=*&is_active=eq.true",
    "/rest/v1/student_registrations?select=id",
    "/auth/v1/user",
  ]) {
    assert.equal(isPublicDataCacheRequest(request(path), origin, anonKey), false, path);
  }
  assert.equal(isPublicDataCacheRequest(request("/rest/v1/settings?select=id&id=eq.1", {
    headers: { Authorization: "Bearer " + anonKey },
  }), origin, anonKey), false);
  assert.equal(isPublicDataCacheRequest(request("/rest/v1/settings?select=id&id=eq.1", {
    headers: { ...headers, cookie: "sb-access-token=user-session" },
  }), origin, anonKey), false);
  assert.equal(isPublicDataCacheRequest(request("/rest/v1/settings?select=id&id=eq.1", {
    headers: { ...headers, Authorization: "Bearer user-jwt" },
  }), origin, anonKey), false);
  assert.equal(isPublicDataCacheRequest(request("/rest/v1/settings?select=id&id=eq.1", {
    method: "POST", headers,
  }), origin, anonKey), false);
  assert.equal(isPublicDataCacheRequest(new Request("https://other.example/rest/v1/settings?select=id&id=eq.1"), origin, anonKey), false);
});

test("private, no-store, cookie and error responses are never cached", () => {
  assert.equal(isPublicDataCacheResponse(new Response("[]", {
    status: 200, headers: { "Content-Type": "application/json" },
  })), true);
  for (const cacheControl of ["private", "no-store", "no-cache", "public, max-age=0, no-store"]) {
    assert.equal(isPublicDataCacheResponse(new Response("[]", {
      status: 200, headers: { "Content-Type": "application/json", "Cache-Control": cacheControl },
    })), false, cacheControl);
  }
  assert.equal(isPublicDataCacheResponse(new Response("[]", {
    status: 200, headers: { "Content-Type": "application/json", "Set-Cookie": "session=1" },
  })), false);
  assert.equal(isPublicDataCacheResponse(new Response("failure", {
    status: 503, headers: { "Content-Type": "application/json" },
  })), false);
});
