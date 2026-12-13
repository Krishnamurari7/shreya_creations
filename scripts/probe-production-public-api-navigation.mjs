/** Read-only public API and browser navigation probe; no credentials or response bodies are logged. */
import { chromium } from "playwright";

const origin = "https://shreyacreation.com";
const apiChecks = [
  ["/api/student-store/catalog", 200],
  ["/api/student-store/cart", 401],
  ["/api/student-store/recommendations", 401],
  ["/api/student-store/quote?method=pickup", 401],
  ["/api/social/youtube", 200],
];
const apiResults = [];
for (const [path, expected] of apiChecks) {
  const response = await fetch(origin + path, {
    headers: { "User-Agent": "ShreyaCreation-ReadOnly-ReleaseAudit/1.0" },
    signal: AbortSignal.timeout(30000),
  });
  await response.arrayBuffer();
  apiResults.push({ category: path.split("?")[0], status: response.status, expected });
  await new Promise((resolve) => setTimeout(resolve, 300));
}
console.log("PRODUCTION_PUBLIC_API_PROBE", JSON.stringify(apiResults));
if (apiResults.some((item) => item.status !== item.expected)) process.exitCode = 1;

const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
try {
  for (const [mode, viewport] of [
    ["desktop", { width: 1365, height: 768 }],
    ["mobile", { width: 390, height: 844 }],
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: mode === "mobile" ? 2 : 1 });
    const page = await context.newPage();
    const serverErrors = [];
    const prefetchMisses = [];
    const supabaseNetwork = { storage: { requests: 0, contentLengthBytes: 0, statuses: {} }, postgrest: { requests: 0, contentLengthBytes: 0, statuses: {} } };
    let speedBrainHeader = false;
    const rsc = [];
    page.on("response", (response) => {
      const url = new URL(response.url());
      const status = response.status();
      const firstParty = url.origin === origin;
      if (url.hostname.endsWith(".supabase.co")) {
        const family = url.pathname.startsWith("/storage/") ? "storage" : url.pathname.startsWith("/rest/v1/") ? "postgrest" : null;
        if (family) {
          const summary = supabaseNetwork[family];
          summary.requests += 1;
          summary.statuses[status] = (summary.statuses[status] || 0) + 1;
          summary.contentLengthBytes += Number(response.headers()["content-length"]) || 0;
        }
      }
      const resourceType = response.request().resourceType();
      const kind = !firstParty ? "third-party" :
        url.pathname.startsWith("/api/") ? "api" :
        url.pathname.startsWith("/r2-media/") ? "r2-media" :
        url.pathname.startsWith("/_next/static/") ? "static" :
        url.searchParams.has("_rsc") || response.request().headers()["rsc"] === "1" ? "rsc" :
        resourceType === "document" ? "html" : "other-" + resourceType;
      if (status >= 500) {
        const request = response.request();
        const headers = request.headers();
        const purposePrefetch = /prefetch/i.test(headers.purpose || headers["sec-purpose"] || "");
        if (firstParty && status === 503 && purposePrefetch && request.method() === "GET" &&
            !request.isNavigationRequest() && !url.search && resourceType === "other") {
          // Cloudflare Speed Brain returns 503 on an edge-cache prefetch miss.
          // Its documented prefetch path does not invoke the Worker.
          prefetchMisses.push({ path: url.pathname, status });
        } else {
          serverErrors.push({ kind, status, firstParty, path: firstParty ? url.pathname : undefined });
        }
      }
      if (firstParty && kind === "rsc") rsc.push(status);
    });
    const journeys = [];
    const paths = mode === "desktop" ? ["/", "/courses", "/shop", "/portfolio", "/register"]
      : ["/", "/register", "/courses"];
    for (const path of paths) {
      const before = rsc.length;
      const started = Date.now();
      let status;
      if (mode === "desktop" && path !== "/") {
        const link = page.locator('a[href="' + path + '"]:visible').first();
        await link.click({ timeout: 15000 });
        await page.waitForURL((url) => url.pathname === path, { timeout: 20000 });
        status = 200;
      } else {
        const response = await page.goto(origin + path, { waitUntil: "domcontentloaded", timeout: 35000 });
        status = response?.status();
        if (response?.headers()["speculation-rules"]) speedBrainHeader = true;
      }
      await page.waitForTimeout(200);
      if (mode === "desktop" && path === "/") {
        const closeOffer = page.getByRole("button", { name: "Close popup" });
        await closeOffer.waitFor({ state: "visible", timeout: 1500 }).catch(() => {});
        if (await closeOffer.isVisible()) await closeOffer.click();
      }
      journeys.push({ route: path, status, elapsedMs: Date.now() - started,
        rscResponses: rsc.slice(before).length });
    }
    console.log("PRODUCTION_BROWSER_NAVIGATION", JSON.stringify({ mode, journeys, speedBrainHeader, prefetchMisses, serverErrors, supabaseNetwork }));
    if (journeys.some((item) => item.status !== 200) || serverErrors.some((item) => item.firstParty)) process.exitCode = 1;
    await context.close();
  }
} finally {
  await browser.close();
}
