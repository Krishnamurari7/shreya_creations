import assert from "node:assert/strict";
import { test } from "node:test";
import { gatewayFetch } from "../src/lib/public-worker-gateway.mjs";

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
