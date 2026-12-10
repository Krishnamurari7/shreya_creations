import { writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const base = "https://shreyacreation.com";
const marker = "r2-private-cutover-2026-12-10";
const failures = [];
const checked = { pages: 0, image: 0, video: 0, pdf: 0, fallback: 0, forms: 0, adminGates: 0 };
const statuses = [];
async function request(path, init = {}) {
  return fetch(base + path, {
    ...init,
    redirect: "manual",
    headers: { "User-Agent": "ShreyaCreation-R2-Live-Verification/1.0", ...(init.headers || {}) },
    signal: AbortSignal.timeout(30000),
  });
}
let deployed = false;
for (let i = 0; i < 45; i++) {
  try {
    const response = await request("/r2-cutover-2026-12-10.txt");
    if (response.ok && (await response.text()).trim() === marker) { deployed = true; break; }
  } catch {}
  await sleep(20000);
}
if (!deployed) throw new Error("R2 Worker marker did not reach production within 15 minutes");
async function check(path, init, expected, kind) {
  try {
    let response = await request(path, init);
    if (response.status >= 500) {
      await sleep(2000);
      response = await request(path, init);
    }
    if (!expected(response)) throw new Error("HTTP " + response.status);
    statuses.push({ path, status: response.status, cache: response.headers.get("cf-cache-status") });
    checked[kind]++;
    return response;
  } catch (error) {
    failures.push({ path, error: String(error) });
    return null;
  }
}
const image = await check("/r2-media/site-defaults/institute.webp", { method: "HEAD" },
  (r) => r.status === 200 && r.headers.get("content-type")?.includes("image/webp"), "image");
if (image && !image.headers.get("cache-control")?.includes("max-age=")) {
  failures.push({ path: "R2 image", error: "Missing cache header" });
}
await check("/r2-media/home-hero/1796029772060-59ctqn.mp4", { headers: { Range: "bytes=0-99" } },
  (r) => r.status === 206 && r.headers.get("content-type")?.includes("video/mp4"), "video");
await check("/r2-media/pdfs/1788539423171-9esnlq-Lehnga-Design-Booklet-By-Shreya-Creation-New-2026-1.pdf",
  { method: "HEAD" }, (r) => r.status === 200 && r.headers.get("content-type")?.includes("application/pdf"), "pdf");
const missingPath = "/r2-media/__r2_probe__/missing-" + Date.now() + ".webp";
await check(missingPath, {}, (r) => r.status === 307 &&
  r.headers.get("cache-control") === "private, no-store" &&
  r.headers.get("location")?.endsWith(missingPath.slice("/r2-media/".length)), "fallback");
const register = await check("/register", { headers: { Accept: "text/html" } },
  (r) => r.status === 200 && r.headers.get("content-type")?.includes("text/html"), "forms");
if (register) {
  const html = await register.text();
  if (!html.includes('data-form-version="student-seven-fields-2027"') ||
      html.includes('id="reg-course"') || html.includes('id="reg-address"')) {
    failures.push({ path: "/register", error: "Seven-field admission form mismatch" });
  }
}
await check("/api/registrations", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
  (r) => r.status >= 400 && r.status < 500, "forms");
await check("/admin/employer-staff-requests", {}, (r) => [301,302,303,307,308,401,403].includes(r.status), "adminGates");
await check("/api/admin/revalidate", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
  (r) => [301,302,303,307,308,401,403].includes(r.status), "adminGates");
await check("/api/admin/mirror-media", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
  (r) => [301,302,303,307,308,401,403].includes(r.status), "adminGates");

const sitemap = await check("/sitemap.xml", {}, (r) => r.status === 200, "pages");
let pagePaths = ["/", "/courses", "/portfolio", "/blog", "/shop", "/contact"];
if (sitemap) {
  const xml = await sitemap.text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replaceAll("&amp;", "&"));
  pagePaths = [...new Set(urls.filter((url) => url.startsWith(base + "/")).map((url) => new URL(url).pathname))];
  if (pagePaths.length < 50) failures.push({ path: "/sitemap.xml", error: "Fewer than 50 public pages" });
}
for (const path of pagePaths) {
  await check(path, { headers: { Accept: "text/html" } }, (r) => r.status === 200, "pages");
  await sleep(650);
}
const output = { checked, sitemapPages: pagePaths.length, failures, statuses };
await writeFile("reports/r2-live-verification.json", JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({ checked, sitemapPages: pagePaths.length, failures, http5xx: statuses.filter((s) => s.status >= 500).length }));
if (failures.length) process.exitCode = 1;
