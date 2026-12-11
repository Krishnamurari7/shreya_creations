import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";

const port = 3179;
const origin = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
  stdio: "ignore", env: { ...process.env, PORT: String(port) },
});
let browser;
const results = [];
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(origin + "/", { signal: AbortSignal.timeout(1500) });
      if (response.status < 500) break;
    } catch {}
    if (attempt === 59) throw new Error("Local Next server failed to start");
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
  const cases = [
    { mode: "mobile", path: "/courses/basic-boutique-course", viewport: { width: 390, height: 844 } },
    { mode: "mobile", path: "/courses", viewport: { width: 390, height: 844 } },
    { mode: "desktop", path: "/shop", viewport: { width: 1365, height: 768 } },
    { mode: "desktop", path: "/portfolio", viewport: { width: 1365, height: 768 } },
  ];
  await fs.mkdir("audit-artifacts/local-hotfix", { recursive: true });
  for (const item of cases) {
    const context = await browser.newContext({ viewport: item.viewport, deviceScaleFactor: item.mode === "mobile" ? 2 : 1 });
    const page = await context.newPage();
    const imageErrors = [];
    const rscRequests = [];
    page.on("response", (response) => {
      if (response.url().includes("_rsc=") || response.request().headers()["rsc"] === "1") {
        rscRequests.push({ path: new URL(response.url()).pathname, status: response.status() });
      }
      if (response.request().resourceType() === "image" && response.status() >= 400) {
        imageErrors.push({ status: response.status(), path: new URL(response.url()).pathname });
      }
    });
    const started = Date.now();
    const response = await page.goto(origin + item.path, { waitUntil: "domcontentloaded", timeout: 35000 });
    await page.waitForTimeout(400);
    await page.evaluate(async () => {
      const images = [...document.images].filter((img) => {
        const box = img.getBoundingClientRect();
        return box.width > 1 && box.height > 1;
      });
      for (const img of images) {
        img.scrollIntoView({ block: "center" });
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
      await Promise.race([
        Promise.allSettled(images.map((img) => img.decode())),
        new Promise((resolve) => setTimeout(resolve, 10000)),
      ]);
      window.scrollTo(0, 0);
    });
    const images = await page.evaluate(() => [...document.images].filter((img) => {
      const box = img.getBoundingClientRect();
      return box.width > 1 && box.height > 1;
    }).map((img) => ({
      src: img.currentSrc || img.src,
      naturalWidth: img.naturalWidth,
      complete: img.complete,
    })));
    const r2 = images.filter((img) => img.src.includes("/r2-media/"));
    const brokenR2 = r2.filter((img) => img.naturalWidth === 0 || !img.complete);
    const optimizerR2 = images.filter((img) => img.src.includes("/_next/image?url=%2Fr2-media"));
    const optimizedWebp = images.filter((img) => img.src.includes("/optimized-media/"));
    const optimizerWebp = images.filter((img) => img.src.includes("/_next/image?url=%2Foptimized-media"));
    const row = {
      mode: item.mode, path: item.path, status: response?.status(),
      elapsedMs: Date.now() - started, visibleImages: images.length,
      r2Images: r2.length, loadedR2Images: r2.length - brokenR2.length,
      brokenR2, optimizerR2: optimizerR2.length,
      optimizedWebp: optimizedWebp.length,
      loadedOptimizedWebp: optimizedWebp.filter((img) => img.complete && img.naturalWidth > 0).length,
      optimizerWebp: optimizerWebp.length, imageErrors,
      rscCount: rscRequests.length, rscPaths: rscRequests.slice(0, 30),
    };
    results.push(row);
    await page.screenshot({ path: "audit-artifacts/local-hotfix/" + item.mode + "-" + item.path.replaceAll("/", "-") + ".png" });
    console.log("LOCAL_PLAYWRIGHT", JSON.stringify(row));
    await context.close();
    if (row.status !== 200 || row.r2Images < 1 || row.brokenR2.length || row.optimizerR2 || row.optimizerWebp) {
      throw new Error("Local R2 browser validation failed for " + item.path);
    }
  }
  await fs.writeFile("audit-artifacts/local-hotfix/results.json", JSON.stringify(results, null, 2));
  console.log("LOCAL_PLAYWRIGHT_PASS", JSON.stringify({
    cases: results.length, r2Images: results.reduce((sum, row) => sum + row.r2Images, 0),
    loadedR2Images: results.reduce((sum, row) => sum + row.loadedR2Images, 0),
  }));
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
