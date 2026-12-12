import { chromium } from "playwright";

const origin = process.env.PREVIEW_ORIGIN || "http://127.0.0.1:8787";
for (let attempt = 0; attempt < 45; attempt++) {
  try {
    const response = await fetch(origin + "/", { signal: AbortSignal.timeout(3000) });
    if (response.status < 500) break;
  } catch {}
  if (attempt === 44) throw new Error("Local Worker preview did not become ready");
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
for (const [path, type] of [
  ["/r2-media/1783527114529-jmf764.jpeg", "image/jpeg"],
  ["/r2-media/1792463238360-6wog4f.jpeg", "image/jpeg"],
  ["/r2-media/uploads/1796191547570-f141ee60-60e9-449f-80f2-2614f16759bb-thumb.webp", "image/webp"],
  ["/r2-media/uploads/1796191547570-f141ee60-60e9-449f-80f2-2614f16759bb-medium.webp", "image/webp"],
  ["/r2-media/uploads/1796191547570-f141ee60-60e9-449f-80f2-2614f16759bb-full.webp", "image/webp"],
]) {
  const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(30000) });
  const bytes = (await response.arrayBuffer()).byteLength;
  console.log("PREVIEW_R2_OBJECT", JSON.stringify({ path, status: response.status, bytes, type: response.headers.get("content-type"), redirected: !!response.headers.get("location") }));
  if (response.status !== 200 || response.headers.get("location") || !response.headers.get("content-type")?.includes(type) || bytes < 1000) {
    throw new Error("Worker R2 object unavailable: " + path);
  }
}
const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
try {
  for (const test of [
    { path: "/courses", mode: "mobile", viewport: { width: 390, height: 844 } },
    { path: "/register", mode: "mobile", viewport: { width: 390, height: 844 } },
    { path: "/shop", mode: "desktop", viewport: { width: 1365, height: 768 } },
    { path: "/portfolio", mode: "desktop", viewport: { width: 1365, height: 768 } },
  ]) {
    const context = await browser.newContext({ viewport: test.viewport, deviceScaleFactor: test.mode === "mobile" ? 2 : 1 });
    const page = await context.newPage();
    const errors = [];
    page.on("response", (response) => {
      if (response.request().resourceType() === "image" && response.status() >= 400) {
        errors.push({ status: response.status(), path: new URL(response.url()).pathname });
      }
    });
    const started = Date.now();
    const response = await page.goto(origin + test.path, { waitUntil: "domcontentloaded", timeout: 35000 });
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
    });
    const images = await page.evaluate(() => [...document.images].filter((img) => {
      const box = img.getBoundingClientRect();
      return box.width > 1 && box.height > 1;
    }).map((img) => ({ src: img.currentSrc || img.src, ready: img.complete && img.naturalWidth > 0 })));
    const r2 = images.filter((img) => img.src.includes("/r2-media/"));
    const brokenR2 = r2.filter((img) => !img.ready);
    const optimizerR2 = images.filter((img) => img.src.includes("/_next/image?url=%2Fr2-media"));
    const row = { mode: test.mode, path: test.path, status: response?.status(), elapsedMs: Date.now() - started, images: images.length, r2Images: r2.length, loadedR2Images: r2.length - brokenR2.length, brokenR2: brokenR2.length, optimizerR2: optimizerR2.length, imageErrors: errors };
    console.log("PREVIEW_BROWSER", JSON.stringify(row));
    if (row.status !== 200 || row.brokenR2 || row.optimizerR2 || errors.length || (test.path !== "/register" && r2.length === 0)) {
      throw new Error("Worker preview browser failed: " + test.path);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
