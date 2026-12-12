import test from "node:test";
import assert from "node:assert/strict";
import {
  PUBLIC_SETTINGS_CHROME_SELECT,
  PUBLIC_COURSE_LIST_SELECT,
  isPublicDataCacheRequest,
  isPublicDataCacheResponse,
} from "../src/lib/supabase/public-response-cache-policy.mjs";

const origin = "https://example.supabase.co";
const anonKey = "sb_publishable_test";
const headers = { apikey: anonKey, Authorization: "Bearer " + anonKey };
const settingsPath = "/rest/v1/settings?select=" + encodeURIComponent(PUBLIC_SETTINGS_CHROME_SELECT) + "&id=eq.1";

function request(path, options = {}) {
  return new Request(origin + path, { headers, ...options });
}

test("only exact anonymous public projections enter the R2 response cache", () => {
  for (const path of [
    settingsPath,
    "/rest/v1/settings?select=page0%3Apages-%3Ehome&id=eq.1",
    "/rest/v1/settings?select=page0%3Apages-%3Ehome%2Cpage1%3Apages-%3Efaq&id=eq.1",
    "/rest/v1/courses?select=is_addon&published=eq.true",
    "/rest/v1/courses?select=" + encodeURIComponent(PUBLIC_COURSE_LIST_SELECT) + "&published=eq.true",
    "/rest/v1/courses?select=" + encodeURIComponent(PUBLIC_COURSE_LIST_SELECT) + "&order=created_at.desc&published=eq.true",
  ]) assert.equal(isPublicDataCacheRequest(request(path), origin, anonKey), true, path);
});

test("unapproved fields, drafts, seats, sessions and writes bypass the cache", () => {
  for (const path of [
    "/rest/v1/settings?select=*&id=eq.1",
    "/rest/v1/settings?select=pages&id=eq.1",
    settingsPath + "&limit=1",
    "/rest/v1/settings?select=id%2Cbrand&id=eq.1",
    "/rest/v1/settings?select=page0%3Apages-%3EcustomPages&id=eq.1",
    "/rest/v1/settings?select=page0%3Apages-%3Ehome%2Cpage2%3Apages-%3Efaq&id=eq.1",
    "/rest/v1/settings?select=page0%3Apages-%3Ehome&id=eq.1&id=eq.2",
    "/rest/v1/courses?select=*",
    "/rest/v1/courses?select=id%2Ctitle&published=eq.true",
    "/rest/v1/courses?select=is_addon&published=eq.false",
    "/rest/v1/courses?select=is_addon&published=eq.true&limit=1",
    "/rest/v1/courses?select=is_addon&published=eq.true&order=title.asc",
    "/rest/v1/courses?select=is_addon&published=eq.true&published=eq.false",
    "/rest/v1/batches?select=start_date%2Cseats_left%2Cseats_total%2Ccourse_id&is_active=eq.true",
    "/rest/v1/student_registrations?select=id",
    "/auth/v1/user",
  ]) assert.equal(isPublicDataCacheRequest(request(path), origin, anonKey), false, path);

  for (const options of [
    { headers: { Authorization: "Bearer " + anonKey } },
    { headers: { ...headers, cookie: "sb-access-token=user-session" } },
    { headers: { ...headers, Authorization: "Bearer user-jwt" } },
    { method: "POST", headers },
  ]) assert.equal(isPublicDataCacheRequest(request(settingsPath, options), origin, anonKey), false);

  assert.equal(isPublicDataCacheRequest(new Request("https://other.example" + settingsPath, {
    headers,
  }), origin, anonKey), false);
});

test("private, no-store, cookie and error responses are never cached", () => {
  assert.equal(isPublicDataCacheResponse(new Response("[]", {
    status: 200, headers: { "Content-Type": "application/json" },
  })), true);
  for (const cacheControl of ["private", "no-store", "no-cache", "max-age=0", "s-maxage=0", "public, max-age=0, no-store", "max-age=0; private"]) {
    assert.equal(isPublicDataCacheResponse(new Response("[]", {
      status: 200, headers: { "Content-Type": "application/json", "Cache-Control": cacheControl },
    })), false, cacheControl);
  }
  assert.equal(isPublicDataCacheResponse(new Response("[]", {
    status: 200, headers: { "Content-Type": "application/json", "Set-Cookie": "session=1" },
  })), false);
  assert.equal(isPublicDataCacheResponse(new Response("[]", {
    status: 200, headers: { "Content-Type": "application/json", Vary: "Accept-Encoding" },
  })), true);
  for (const vary of ["Cookie", "Accept-Encoding, Authorization", "*", "X-User-Id", "Origin"]) {
    assert.equal(isPublicDataCacheResponse(new Response("[]", {
      status: 200, headers: { "Content-Type": "application/json", Vary: vary },
    })), false);
  }
  assert.equal(isPublicDataCacheResponse(new Response("[]", {
    status: 200, headers: { "Content-Type": "application/json", Pragma: "no-cache" },
  })), false);
  assert.equal(isPublicDataCacheResponse(new Response("failure", {
    status: 503, headers: { "Content-Type": "application/json" },
  })), false);
});
