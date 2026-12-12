import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";

const ORIGIN = "https://shreyacreation.com";
const OUT = "audit-artifacts/playwright";
await fs.mkdir(path.join(OUT, "screenshots"), { recursive: true });

const sitemapResponse = await fetch(ORIGIN + "/sitemap.xml", { signal: AbortSignal.timeout(30000) });
if (!sitemapResponse.ok) throw new Error("Sitemap HTTP " + sitemapResponse.status);
const sitemap = await sitemapResponse.text();
const paths = [...new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => match[1].replaceAll("&amp;", "&"))
  .filter((url) => url.startsWith(ORIGIN + "/"))
  .map((url) => new URL(url).pathname))];
console.log("Sitemap pages:", paths.length);

const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
const contexts = {
  mobile: await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: "ShreyaCreation-Playwright-Audit/1.0 Mobile",
  }),
  desktop: await browser.newContext({
    viewport: { width: 1365, height: 768 },
    deviceScaleFactor: 1,
    userAgent: "ShreyaCreation-Playwright-Audit/1.0 Desktop",
  }),
};
const results = [];
for (const context of Object.values(contexts)) {
  await context.addInitScript(() => {
    window.__auditLcpMs = null;
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__auditLcpMs = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {}
  });
}

async function inspect(context, pagePath, mode, takeScreenshot = false) {
  const page = await context.newPage();
  const networkFailures = [];
  const staticFailures = [];
  const rsc = [];
  page.on("response", (response) => {
    const url = response.url();
    const status = response.status();
    if (url.includes("_rsc=") || response.request().headers()["rsc"] === "1") {
      rsc.push({ status, url: new URL(url).pathname });
    }
    if (status >= 400 && /\/_next\/static\//.test(url)) staticFailures.push({ status, url });
    if (status >= 400 && (response.request().resourceType() === "image" ||
        /\/(?:_next\/image|r2-media|optimized-media)\//.test(url))) {
      networkFailures.push({ status, url });
    }
  });
  page.on("requestfailed", (request) => {
    if (request.resourceType() === "image" ||
        /\/(?:_next\/image|r2-media|optimized-media)\//.test(request.url())) {
      networkFailures.push({ status: "network-failed", url: request.url(), error: request.failure()?.errorText });
    }
  });
  let navigationError = null;
  let status = null;
  let navStart = Date.now();
  try {
    const response = await page.goto(ORIGIN + pagePath, { waitUntil: "domcontentloaded", timeout: 35000 });
    status = response?.status() ?? null;
    await page.waitForTimeout(300);
    await page.evaluate(async () => {
      const visible = [...document.images].filter((img) => {
        const box = img.getBoundingClientRect();
        return box.width > 1 && box.height > 1;
      });
      for (const img of visible) {
        img.scrollIntoView({ block: "center" });
        await new Promise((resolve) => setTimeout(resolve, 90));
      }
      window.scrollTo(0, 0);
    });
    // Lazy images may still be decoding after scrolling. Wait for a real pixel
    // decode (or a bounded timeout) before treating naturalWidth=0 as broken.
    await page.evaluate(async () => {
      const images = [...document.images].filter((img) => {
        const box = img.getBoundingClientRect();
        return box.width > 1 && box.height > 1;
      });
      await Promise.race([
        Promise.allSettled(images.map((img) => img.decode())),
        new Promise((resolve) => setTimeout(resolve, 6000)),
      ]);
    });
    await page.waitForTimeout(200);
  } catch (error) {
    navigationError = String(error);
  }
  const elapsedMs = Date.now() - navStart;
  const rendered = await page.evaluate(() => {
    const images = [...document.images].filter((img) => {
      const box = img.getBoundingClientRect();
      return box.width > 1 && box.height > 1;
    });
    const broken = images.filter((img) => !img.complete || img.naturalWidth === 0);
    const nav = performance.getEntriesByType("navigation")[0];
    const media = performance.getEntriesByType("resource")
      .filter((entry) => /\/(?:_next\/image|r2-media|optimized-media)\//.test(entry.name));
    return {
      visibleImages: images.length,
      loadedImages: images.length - broken.length,
      brokenImages: broken.map((img) => ({
        src: img.currentSrc || img.src,
        alt: img.alt,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      })).slice(0, 30),
      navResponseEndMs: nav?.responseEnd ?? null,
      domContentLoadedMs: nav?.domContentLoadedEventEnd ?? null,
      loadMs: nav?.loadEventEnd ?? null,
      mediaTransferBytes: media.reduce((sum, entry) => sum + (entry.transferSize || 0), 0),
      mediaResources: media.length,
      lcpMs: window.__auditLcpMs,
      title: document.title,
      h1: document.querySelector("h1")?.textContent?.trim().slice(0, 120) ?? null,
    };
  }).catch(() => ({ visibleImages: 0, loadedImages: 0, brokenImages: [], title: null, h1: null }));
  const failure = status !== 200 || !!navigationError || rendered.brokenImages.length > 0 || networkFailures.length > 0;
  if (takeScreenshot || (failure && results.filter((row) => row.screenshot).length < 12)) {
    const filename = mode + "-" + pagePath.replace(/[^a-z0-9]+/gi, "-").slice(0, 70) + ".png";
    await page.screenshot({ path: path.join(OUT, "screenshots", filename), fullPage: false }).catch(() => {});
    rendered.screenshot = filename;
  }
  await page.close();
  return {
    mode, path: pagePath, status, elapsedMs, navigationError,
    ...rendered, networkFailures: networkFailures.slice(0, 30), staticFailures: staticFailures.slice(0, 30), rscCount: rsc.length,
  };
}

for (let index = 0; index < paths.length; index++) {
  const row = await inspect(contexts.mobile, paths[index], "mobile", index === 0);
  results.push(row);
  if (row.status !== 200 || row.brokenImages.length || row.networkFailures.length || row.navigationError) {
    console.log("PAGE_ISSUE", JSON.stringify({
      path: row.path, status: row.status, brokenImages: row.brokenImages,
      networkFailures: row.networkFailures, navigationError: row.navigationError,
    }));
  }
  if ((index + 1) % 20 === 0) console.log("Mobile pages checked:", index + 1);
  await new Promise((resolve) => setTimeout(resolve, 250));
}

const selectedDesktopPaths = ["/", "/register", "/courses", "/courses/boutique-master-commando-training",
  "/courses/boutique-master-commando-2027", "/shop", "/portfolio", "/blog", "/contact", "/about"];
const desktopPaths = process.env.AUDIT_ALL_DESKTOP === "1" ? paths : selectedDesktopPaths;
for (const pagePath of desktopPaths) {
  const row = await inspect(contexts.desktop, pagePath, "desktop", true);
  results.push(row);
  console.log("DESKTOP_PAGE", JSON.stringify({
    path: row.path, status: row.status, elapsedMs: row.elapsedMs,
    navResponseEndMs: row.navResponseEndMs, visibleImages: row.visibleImages,
    loadedImages: row.loadedImages, brokenImages: row.brokenImages.length,
    imageNetworkFailures: row.networkFailures.length,
    mediaTransferBytes: row.mediaTransferBytes, rscCount: row.rscCount,
  }));
  await new Promise((resolve) => setTimeout(resolve, 250));
}

const navPage = await contexts.desktop.newPage();
const navigationTransitions = [];
const navRequests = [];
navPage.on("response", (response) => {
  const url = response.url();
  if (url.includes("_rsc=") || response.request().headers()["rsc"] === "1") {
    navRequests.push({ url: new URL(url).pathname, status: response.status() });
  }
});
await navPage.goto(ORIGIN + "/", { waitUntil: "domcontentloaded", timeout: 35000 });
for (const destination of ["/courses", "/shop", "/portfolio", "/register"]) {
  const link = navPage.locator('a[href="' + destination + '"]:visible').first();
  if (await link.count() === 0) {
    navigationTransitions.push({ destination, error: "No link found" });
    continue;
  }
  const before = navRequests.length;
  const started = Date.now();
  try {
    await link.click({ timeout: 15000 });
    await navPage.waitForURL((url) => url.pathname === destination, { timeout: 20000 });
    await navPage.waitForTimeout(350);
    navigationTransitions.push({
      destination, elapsedMs: Date.now() - started,
      rscRequests: navRequests.slice(before),
      title: await navPage.title(),
    });
  } catch (error) {
    navigationTransitions.push({ destination, error: String(error), elapsedMs: Date.now() - started });
  }
}
await navPage.close();
await browser.close();

function percentile(values, fraction) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.round((sorted.length - 1) * fraction))] : null;
}

const summary = {
  sitemapPages: paths.length,
  mobilePages: results.filter((row) => row.mode === "mobile").length,
  desktopPages: results.filter((row) => row.mode === "desktop").length,
  pagesWithBrokenImages: results.filter((row) => row.brokenImages.length > 0).length,
  pagesWithImageNetworkFailures: results.filter((row) => row.networkFailures.length > 0).length,
  pagesWithNavigationErrors: results.filter((row) => row.status !== 200 || row.navigationError).length,
  visibleImages: results.reduce((sum, row) => sum + row.visibleImages, 0),
  loadedImages: results.reduce((sum, row) => sum + row.loadedImages, 0),
  medianPageElapsedMs: percentile(results.map((row) => row.elapsedMs), 0.5),
  p95PageElapsedMs: percentile(results.map((row) => row.elapsedMs), 0.95),
  medianHtmlResponseMs: percentile(results.map((row) => row.navResponseEndMs), 0.5),
  p95HtmlResponseMs: percentile(results.map((row) => row.navResponseEndMs), 0.95),
  measuredMediaTransferBytes: results.reduce((sum, row) => sum + (row.mediaTransferBytes || 0), 0),
  medianLcpMs: percentile(results.map((row) => row.lcpMs), 0.5),
  p95LcpMs: percentile(results.map((row) => row.lcpMs), 0.95),
  pagesWithStaticAssetFailures: results.filter((row) => row.staticFailures?.length).length,
  navigationTransitions,
};
await fs.writeFile(path.join(OUT, "results.json"), JSON.stringify({ summary, results }, null, 2));
console.log("PLAYWRIGHT_SUMMARY", JSON.stringify(summary));
