import assert from "node:assert/strict";
import { test } from "node:test";
import { gatewayFetch, isIsolatedLocalPreview } from "../src/lib/public-worker-gateway.mjs";
import { purgePublicPageCache } from "../src/lib/public-page-cache-purge.mjs";

const request = (path, method = "GET", headers = {}) =>
  new Request("https://shreyacreation.com" + path, {
    method, headers: { Accept: "text/html", ...headers },
  });

test("anonymous HTML uses named cache; authenticated, admin and form requests bypass it", async () => {
  let originCalls = 0;
  let cacheCalls = 0;
  const handler = { fetch: async () => { originCalls++; return new Response("origin"); } };
  const ctx = { exports: { PublicPageCache: {
    fetch: async (req, options) => {
      cacheCalls++;
      assert.equal(req.headers.has("cookie"), false);
      assert.equal(options.cf.cacheKey, "/register");
      return new Response("cache");
    },
    purgeSiteContent: async () => {},
  } } };
  await gatewayFetch(request("/register?gclid=x", "GET", { Cookie: "_ga=1" }), {}, ctx, handler);
  assert.equal(cacheCalls, 1);
  assert.equal(originCalls, 0);
  for (const req of [
    request("/register", "GET", { Cookie: "sb-test-auth-token=secret" }),
    request("/register", "GET", { Authorization: "Bearer secret" }),
    request("/admin/employer-staff-requests"),
    request("/api/registrations", "POST"),
  ]) {
    await gatewayFetch(req, {}, ctx, handler);
  }
  assert.equal(cacheCalls, 1);
  assert.equal(originCalls, 4);
});

test("legacy PHP and WordPress probes receive a cheap 404 without touching Next", async () => {
  let originCalls = 0;
  const handler = { fetch: async () => { originCalls++; return new Response("origin"); } };
  const ctx = { exports: { PublicPageCache: {
    fetch: async () => { throw new Error("legacy probe reached cache"); },
  } } };
  for (const path of ["/wp-login.php", "/wp-admin/", "/wp-content/plugin.php", "/index.php", "/old-page.asp", "/legacy.aspx?x=1"]) {
    const response = await gatewayFetch(request(path), {}, ctx, handler);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  }
  assert.equal(originCalls, 0);
  const normal = await gatewayFetch(request("/contact", "GET", { Accept: "application/json" }), {}, ctx, handler);
  assert.equal(normal.status, 200);
  assert.equal(originCalls, 1);
});

test("only successful admin revalidation purges cache", async () => {
  let purges = 0;
  let status = 401;
  const handler = { fetch: async () => new Response("admin", {
    status, headers: { "Cache-Control": "private, no-store" },
  }) };
  const ctx = { exports: { PublicPageCache: {
    fetch: async () => { throw new Error("must bypass cache"); },
    purgeSiteContent: async () => { purges++; },
  } } };
  const req = request("/api/admin/revalidate", "POST");
  await gatewayFetch(req, {}, ctx, handler);
  assert.equal(purges, 0);
  status = 403;
  await gatewayFetch(req, {}, ctx, handler);
  assert.equal(purges, 0);
  status = 200;
  const response = await gatewayFetch(req, {}, ctx, handler);
  assert.equal(purges, 1);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

test("failed purge returns private retryable error", async () => {
  const handler = { fetch: async () => new Response("ok", { status: 200 }) };
  const ctx = { exports: { PublicPageCache: {
    purgeSiteContent: async () => { throw new Error("purge failed"); },
  } } };
  const response = await gatewayFetch(request("/api/admin/revalidate", "POST"), {}, ctx, handler);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

test("isolated loopback preview bypasses only its unavailable named HTML cache", async () => {
  const local = (path, method = "GET") =>
    new Request("http://127.0.0.1:8787" + path, {
      method, headers: { Accept: "text/html" },
    });
  let originCalls = 0;
  const handler = { fetch: async () => {
    originCalls++;
    return new Response("local", { status: 200,
      headers: { "Cache-Control": "private, no-store" } });
  } };
  const ctx = { exports: { PublicPageCache: {
    fetch: async () => { throw new Error("local cache must be bypassed"); },
    purgeSiteContent: async () => { throw new Error("local purge must be bypassed"); },
  } } };
  const env = { PR9_LOCAL_PREVIEW: "1" };
  assert.equal(isIsolatedLocalPreview(local("/register"), env), true);
  const html = await gatewayFetch(local("/register"), env, ctx, handler);
  assert.equal(html.status, 200);
  assert.equal(html.headers.get("cache-control"), "private, no-store");
  const refreshed = await gatewayFetch(local("/api/admin/revalidate", "POST"), env, ctx, handler);
  assert.equal(refreshed.status, 200);
  assert.equal(refreshed.headers.get("cache-control"), "private, no-store");
  assert.equal(originCalls, 2);
  assert.equal(isIsolatedLocalPreview(request("/register"), env), false);
});

test("production purge requires a confirmed success result", async () => {
  let calls = 0;
  const cache = { purge: async (options) => {
    calls++;
    assert.deepEqual(options, { tags: ["site-content"] });
    return { success: true, errors: [] };
  } };
  assert.equal((await purgePublicPageCache(cache)).success, true);
  assert.equal(calls, 1);
  await assert.rejects(() => purgePublicPageCache(undefined), /unavailable/);
  await assert.rejects(() => purgePublicPageCache({ purge: async () => ({ success: false }) }), /not accepted/);
  await assert.rejects(() => purgePublicPageCache({ purge: async () => { throw new Error("edge error"); } }), /edge error/);
});

test("loopback flag cannot disable production-origin cache purge", async () => {
  let purges = 0;
  const handler = { fetch: async () => new Response("ok", { status: 200 }) };
  const ctx = { exports: { PublicPageCache: {
    purgeSiteContent: async () => { purges++; },
  } } };
  const response = await gatewayFetch(request("/api/admin/revalidate", "POST"),
    { PR9_LOCAL_PREVIEW: "1" }, ctx, handler);
  assert.equal(response.status, 200);
  assert.equal(purges, 1);
});
