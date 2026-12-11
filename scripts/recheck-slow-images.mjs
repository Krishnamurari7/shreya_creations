import { chromium } from "playwright";
import fs from "node:fs/promises";

const origin = "https://shreyacreation.com";
const prior = JSON.parse(await fs.readFile("audit-after/playwright/results.json", "utf8"));
const cases = prior.results.filter((row) => row.visibleImages > row.loadedImages);
const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
const contexts = {
  mobile: await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }),
  desktop: await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 }),
};
const results = [];
await fs.mkdir("audit-artifacts/slow-image-recheck", { recursive: true });
try {
  for (const item of cases) {
    const page = await contexts[item.mode].newPage();
    const failures = [];
    page.on("response", (response) => {
      if (response.request().resourceType() === "image" && response.status() >= 400) {
        failures.push({ status: response.status(), url: response.url() });
      }
    });
    page.on("requestfailed", (request) => {
      if (request.resourceType() === "image") failures.push({ error: request.failure()?.errorText, url: request.url() });
    });
    const response = await page.goto(origin + item.path, { waitUntil: "domcontentloaded", timeout: 35000 });
    await page.evaluate(async () => {
      const images = [...document.images].filter((img) => {
        const box = img.getBoundingClientRect();
        return box.width > 1 && box.height > 1;
      });
      for (const img of images) {
        img.scrollIntoView({ block: "center" });
        await new Promise((resolve) => setTimeout(resolve, 250));
        if (!img.complete) {
          await Promise.race([
            new Promise((resolve) => {
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            }),
            new Promise((resolve) => setTimeout(resolve, 2500)),
          ]);
        }
      }
      await Promise.race([
        Promise.allSettled(images.map((img) => img.decode())),
        new Promise((resolve) => setTimeout(resolve, 15000)),
      ]);
    });
    const images = await page.evaluate(() => [...document.images].filter((img) => {
      const box = img.getBoundingClientRect();
      return box.width > 1 && box.height > 1;
    }).map((img) => ({ src: img.currentSrc || img.src, ready: img.complete && img.naturalWidth > 0 })));
    const undecoded = images.filter((img) => !img.ready).map((img) => img.src);
    const row = { mode: item.mode, path: item.path, status: response?.status(), visible: images.length, decoded: images.length - undecoded.length, undecoded, failures };
    results.push(row);
    console.log("SLOW_IMAGE_RECHECK", JSON.stringify({ mode: row.mode, path: row.path, status: row.status, visible: row.visible, decoded: row.decoded, undecoded: row.undecoded.length, failures: row.failures.length }));
    if (undecoded.length || failures.length || row.status !== 200) {
      console.log("SLOW_IMAGE_DETAILS", JSON.stringify(row));
      await page.screenshot({ path: "audit-artifacts/slow-image-recheck/" + item.mode + "-" + item.path.replace(/[^a-z0-9]+/gi, "-") + ".png" });
    }
    await page.close();
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
} finally {
  await Promise.all(Object.values(contexts).map((context) => context.close()));
  await browser.close();
}
const summary = { checked: results.length, pages_with_undecoded: results.filter((row) => row.undecoded.length).length, pages_with_image_network_failure: results.filter((row) => row.failures.length).length, visible_images: results.reduce((sum, row) => sum + row.visible, 0), decoded_images: results.reduce((sum, row) => sum + row.decoded, 0) };
await fs.writeFile("audit-artifacts/slow-image-recheck/results.json", JSON.stringify({ summary, results }, null, 2));
console.log("SLOW_IMAGE_SUMMARY", JSON.stringify(summary));
