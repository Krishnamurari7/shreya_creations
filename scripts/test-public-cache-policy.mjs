import assert from "node:assert/strict";
import { test } from "node:test";
import {
  anonymousPublicRequest, isCacheableHtmlResponse, isPublicHtmlRequest,
  isAdminRevalidationSuccess, publicCacheKey, publicHtmlCacheResponse,
} from "../src/lib/public-html-cache-policy.mjs";

const req = (path, headers = {}, method = "GET") =>
  new Request("https://shreyacreation.com" + path, {
    method, headers: { Accept: "text/html", ...headers },
  });

test("only known public HTML pages qualify", () => {
  for (const path of ["/", "/hi", "/register", "/hi/register",
    "/courses/boutique-master-commando-2027", "/hi/pages/boutique-special-offer-2027",
    "/courses/offers/winter-batch"]) {
    assert.equal(isPublicHtmlRequest(req(path)), true, path);
  }
  for (const path of ["/admin", "/api/registrations", "/student-store/checkout",
    "/student-store/my-orders", "/login", "/r2-media/file.webp", "/unlisted"]) {
    assert.equal(isPublicHtmlRequest(req(path)), false, path);
  }
});

test("private requests, mutations, and RSC never qualify", () => {
  assert.equal(isPublicHtmlRequest(req("/register", { Cookie: "sb-abc-auth-token=secret" })), false);
  assert.equal(isPublicHtmlRequest(req("/register", { Authorization: "Bearer secret" })), false);
  assert.equal(isPublicHtmlRequest(req("/register", { RSC: "1" })), false);
  assert.equal(isPublicHtmlRequest(req("/register", { "Next-Router-State-Tree": "[]" })), false);
  assert.equal(isPublicHtmlRequest(req("/register", { Accept: "application/json" })), false);
  assert.equal(isPublicHtmlRequest(req("/register", {}, "POST")), false);
  assert.equal(isPublicHtmlRequest(req("/register?course=custom")), false);
});

test("ad tracking shares a key without forwarding analytics cookies", () => {
  const request = req("/register?gclid=one&utm_source=google", {
    Cookie: "_ga=123; _fbp=456",
  });
  assert.equal(isPublicHtmlRequest(request), true);
  assert.equal(publicCacheKey(request), "/register");
  assert.equal(anonymousPublicRequest(request).headers.has("cookie"), false);
  assert.equal(isPublicHtmlRequest(req("/register", { Cookie: "_ga=123; custom=private" })), false);
});

test("only successful HTML without auth headers may be stored", () => {
  assert.equal(isCacheableHtmlResponse(new Response("ok", { headers: { "Content-Type": "text/html" } })), true);
  assert.equal(isCacheableHtmlResponse(new Response("no", { status: 503, headers: { "Content-Type": "text/html" } })), false);
  assert.equal(isCacheableHtmlResponse(new Response("ok", { headers: { "Content-Type": "text/html", "Set-Cookie": "session=x" } })), false);
  assert.equal(isCacheableHtmlResponse(new Response("{}", { headers: { "Content-Type": "application/json" } })), false);
});

test("private, no-store and sensitive variants never enter shared cache", () => {
  const html = { "Content-Type": "text/html" };
  for (const [name, value] of [
    ["Cache-Control", "private, no-store, max-age=0"],
    ["Cache-Control", "public, s-maxage=300, no-store"],
    ["Cache-Control", "PRIVATE"],
    ["Cache-Control", "no-cache"],
    ["CDN-Cache-Control", "no-store"],
    ["Cloudflare-CDN-Cache-Control", "private"],
    ["Surrogate-Control", "no-store"],
    ["Pragma", "no-cache"],
    ["Vary", "Cookie"],
    ["Vary", "Authorization"],
    ["Vary", "*"],
  ]) {
    assert.equal(isCacheableHtmlResponse(new Response("ok", {
      headers: { ...html, [name]: value },
    })), false, name + ": " + value);
  }
  assert.equal(isCacheableHtmlResponse(new Response("ok", {
    headers: { ...html, "Cache-Control": "public, max-age=0, s-maxage=300" },
  })), true);
});

test("admin cache purge requires successful revalidation route", () => {
  const request = req("/api/admin/revalidate", {}, "POST");
  assert.equal(isAdminRevalidationSuccess(request, new Response("ok")), true);
  for (const status of [401, 403, 404, 500]) {
    assert.equal(isAdminRevalidationSuccess(request, new Response("no", { status })), false);
  }
  assert.equal(isAdminRevalidationSuccess(req("/api/admin/revalidate"), new Response("ok")), false);
  assert.equal(isAdminRevalidationSuccess(req("/api/admin/upload", {}, "POST"), new Response("ok")), false);
});

test("private origin response is returned unchanged, public HTML gets shared cache header", () => {
  const privateResponse = new Response("secret", {
    headers: { "Content-Type": "text/html", "Cache-Control": "private, no-store" },
  });
  assert.equal(publicHtmlCacheResponse(privateResponse), privateResponse);
  assert.equal(privateResponse.headers.get("cache-tag"), null);

  const publicResponse = new Response("public", {
    headers: { "Content-Type": "text/html", "Cache-Control": "public, max-age=0" },
  });
  const cached = publicHtmlCacheResponse(publicResponse);
  assert.notEqual(cached, publicResponse);
  assert.equal(cached.headers.get("cache-control"), "public, max-age=0, s-maxage=300");
  assert.equal(cached.headers.get("cache-tag"), "site-content");
});
