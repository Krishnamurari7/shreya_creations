/**
 * Read-only live smoke test after the versioned media has reached production.
 * It never submits valid admission or admin data.
 */
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const SITE = "https://shreyacreation.com";
const report = JSON.parse(await readFile("reports/egress-media-generated.json", "utf8"));
const outputs = [...new Set(report.results.map((item) => item.output).filter(Boolean))];
const failures = [];
const checked = { pages: 0, images: 0, videos: 0, pdfs: 0, forms: 0 };
const headers = { "User-Agent": "Mozilla/5.0 (compatible; ShreyaCreationEgressVerification/1.0)" };

async function request(url, options = {}) {
  return fetch(url, { headers: { ...headers, ...(options.headers || {}) }, signal: AbortSignal.timeout(30000), ...options });
}

// This static marker appears only after the Worker with observability and the
// lighter public renderer has been deployed. Keep the smoke test off older builds.
let currentBuildLive = false;
for (let attempt = 0; attempt < 45; attempt++) {
  try {
    const response = await request(SITE + "/egress-smoke-v2.txt?probe=" + attempt);
    if (response.ok && (await response.text()).trim() === "observability-and-public-render-2026-12-09") {
      currentBuildLive = true;
      break;
    }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 20000));
}
if (!currentBuildLive) throw new Error("Updated Worker did not reach production within 15 minutes");

const marker = report.results.find((item) => item.kind === "video" && item.output)?.output ||
  report.results.find((item) => item.kind === "image" && item.output)?.output;
if (!marker) throw new Error("No versioned media marker in generated report");

let deployed = false;
for (let attempt = 0; attempt < 45; attempt++) {
  try {
    const response = await request(SITE + marker, { method: "HEAD" });
    if (response.ok) { deployed = true; break; }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 20000));
}
if (!deployed) throw new Error("Versioned media did not reach production within 15 minutes");

for (const item of report.results) {
  if (!item.output) continue;
  try {
    const response = await request(SITE + item.output, { method: "HEAD" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const expected = item.afterBytes;
    const length = Number(response.headers.get("content-length"));
    if (length && expected && length !== expected) throw new Error("Content length mismatch");
    const cache = response.headers.get("cache-control") || "";
    if (!cache.includes("max-age=2592000")) throw new Error("Missing 30-day cache header: " + cache);
    checked[item.kind === "image" || item.kind === "poster" ? "images" : item.kind === "video" ? "videos" : "pdfs"]++;
  } catch (error) {
    failures.push({ url: item.output, error: String(error) });
  }
}

const imageSamples = report.results.filter((item) => item.kind === "image" && item.output && !item.reused).slice(0, 5);
for (const item of imageSamples) {
  try {
    const response = await request(SITE + item.output);
    if (!response.ok) throw new Error("HTTP " + response.status);
    const bytes = Buffer.from(await response.arrayBuffer());
    const metadata = await sharp(bytes).metadata();
    if (metadata.format !== "webp" || bytes.length !== item.afterBytes) throw new Error("Image bytes or format mismatch");
  } catch (error) { failures.push({ url: item.output, error: String(error) }); }
}

for (const item of report.results.filter((entry) => entry.kind === "pdf" && entry.output && entry.source.startsWith("pdfs/"))) {
  try {
    const response = await request(SITE + item.output);
    if (!response.ok) throw new Error("HTTP " + response.status);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.subarray(0, 5).toString() !== "%PDF-" || bytes.length !== item.afterBytes) throw new Error("PDF bytes mismatch");
  } catch (error) { failures.push({ url: item.output, error: String(error) }); }
}

for (const item of report.results.filter((entry) => entry.kind === "video" && entry.output)) {
  try {
    const response = await request(SITE + item.output, { headers: { Range: "bytes=0-1023" } });
    if (![200, 206].includes(response.status)) throw new Error("HTTP " + response.status);
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("video/mp4")) throw new Error("Wrong video content type");
    await response.arrayBuffer();
  } catch (error) { failures.push({ url: item.output, error: String(error) }); }
}

let sitemapUrls = [];
try {
  const response = await request(SITE + "/sitemap.xml");
  if (!response.ok) throw new Error("HTTP " + response.status);
  const xml = await response.text();
  sitemapUrls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].replaceAll("&amp;", "&"));
  sitemapUrls = [...new Set(sitemapUrls)].filter((url) => url.startsWith(SITE + "/"));
  if (sitemapUrls.length < 50) throw new Error("Sitemap unexpectedly small: " + sitemapUrls.length);
} catch (error) { failures.push({ url: "/sitemap.xml", error: String(error) }); }

for (let index = 0; index < sitemapUrls.length; index += 2) {
  await Promise.all(sitemapUrls.slice(index, index + 2).map(async (url) => {
    try {
      let response = await request(url);
      if (response.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        response = await request(url);
      }
      if (!response.ok) throw new Error("HTTP " + response.status);
      await response.arrayBuffer();
      checked.pages++;
    } catch (error) { failures.push({ url, error: String(error) }); }
  }));
}

for (const path of ["/register", "/hi/register"]) {
  try {
    const response = await request(SITE + path);
    const html = await response.text();
    if (!response.ok || !html.includes('data-form-version="student-seven-fields-2027"') ||
        html.includes('id="reg-course"') || html.includes('id="reg-address"')) {
      throw new Error("Seven-field admission form marker/fields incorrect");
    }
    checked.forms++;
  } catch (error) { failures.push({ url: path, error: String(error) }); }
}

try {
  const response = await request(SITE + "/api/registrations", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
  });
  if (response.status < 400) throw new Error("Invalid admission payload was accepted");
  checked.forms++;
} catch (error) { failures.push({ url: "/api/registrations", error: String(error) }); }

for (const path of ["/admin/media", "/api/admin/upload"]) {
  try {
    const response = await request(SITE + path, path.startsWith("/api/") ?
      { method: "POST", redirect: "manual" } : { redirect: "manual" });
    if (![301, 302, 303, 307, 308, 401, 403].includes(response.status)) {
      throw new Error("Anonymous admin access returned HTTP " + response.status);
    }
    checked.forms++;
  } catch (error) { failures.push({ url: path, error: String(error) }); }
}

const output = { checked, sitemapUrls: sitemapUrls.length, versionedAssets: outputs.length, failures };
await writeFile("reports/live-egress-verification.json", JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify(output));
if (failures.length) process.exitCode = 1;
