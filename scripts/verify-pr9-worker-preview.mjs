/** Read-only branch verification against local Wrangler Worker and local R2. */
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

const origin = process.env.PREVIEW_ORIGIN || "http://127.0.0.1:8787";
const results = [];
async function check(path, expected, init = {}) {
  const started = Date.now();
  const response = await fetch(origin + path, {
    redirect: "manual", signal: AbortSignal.timeout(30000), ...init,
  });
  const bytes = await response.arrayBuffer();
  results.push({ category: path.split("?")[0], status: response.status,
    elapsedMs: Date.now() - started, bytes: bytes.byteLength });
  if (response.status !== expected) throw new Error("Unexpected local Worker response for " + path + ": HTTP " + response.status + " (expected " + expected + ")");
  return { response, bytes };
}

let ready = false;
for (let attempt = 0; attempt < 60; attempt++) {
  try {
    const response = await fetch(origin + "/", { signal: AbortSignal.timeout(1500) });
    if (response.status < 500) { ready = true; break; }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
if (!ready) throw new Error("Local Worker preview did not become ready");

for (const path of ["/", "/register", "/courses", "/blog", "/student-store", "/student-store/products", "/student-store/categories"]) await check(path, 200);
const sitemap = await check("/sitemap.xml", 200);
const blogPaths = [...new TextDecoder().decode(sitemap.bytes).matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => new URL(match[1].replaceAll("&amp;", "&")).pathname)
  .filter((path) => path.startsWith("/blog/")).slice(0, 2);
if (!blogPaths.length) throw new Error("Preview sitemap did not include blog detail pages");
for (const path of blogPaths) await check(path, 200);
await check("/hi/blog", 200);
await check("/hi" + blogPaths[0], 200);
const portfolioPath = [...new TextDecoder().decode(sitemap.bytes).matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => new URL(match[1].replaceAll("&amp;", "&")).pathname)
  .find((path) => path.startsWith("/portfolio/"));
if (!portfolioPath) throw new Error("Preview sitemap did not include portfolio detail pages");
await check(portfolioPath, 200);
await check("/hi" + portfolioPath, 200);
await check("/wp-login.php", 404);
await check("/index.php", 404);

const fixturePath = "/r2-media/pr9-preview-icon-32.png";
const fixture = await check(fixturePath, 200);
const original = await readFile("public/icon-32.png");
if (!Buffer.from(fixture.bytes).equals(original)) throw new Error("Local R2 fixture bytes differ");
if (!fixture.response.headers.get("content-type")?.includes("image/png")) {
  throw new Error("Local R2 fixture content type differs");
}
const head = await check(fixturePath, 200, { method: "HEAD" });
if (head.response.headers.get("content-length") !== String(original.byteLength)) {
  throw new Error("Local R2 HEAD length differs");
}
const missing = await check("/r2-media/pr9-preview-missing.png", 307);
if (!/private|no-store/i.test(missing.response.headers.get("cache-control") || "")) {
  throw new Error("Missing R2 fallback is cacheable");
}
const denied = await check("/api/admin/revalidate", 401, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ paths: ["/"] }),
});
if (!/private|no-store/i.test(denied.response.headers.get("cache-control") || "")) {
  throw new Error("Unauthenticated admin response is cacheable");
}

const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
try {
  for (const [mode, viewport] of [
    ["desktop", { width: 1365, height: 768 }],
    ["mobile", { width: 390, height: 844 }],
  ]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on("response", (response) => {
      if (new URL(response.url()).origin === origin && response.status() >= 500) {
        errors.push(response.status());
      }
    });
    const started = Date.now();
    const response = await page.goto(origin + "/register", {
      waitUntil: "domcontentloaded", timeout: 35000,
    });
    const inputs = await page.locator("input:visible").count();
    const row = { mode, status: response?.status(), elapsedMs: Date.now() - started,
      visibleInputs: inputs, firstParty5xx: errors.length };
    console.log("LOCAL_WORKER_BROWSER", JSON.stringify(row));
    if (row.status !== 200 || row.visibleInputs < 5 || errors.length) {
      throw new Error("Registration page failed in local Worker preview");
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log("LOCAL_WORKER_PREVIEW_PASS", JSON.stringify({
  checks: results, blogDetails: blogPaths.length, localR2Bytes: original.byteLength,
  unauthenticatedAdminStatus: denied.response.status,
}));
