/** Read-only HTTP smoke check for all URLs in the generated sitemap. */
const base = process.argv[2] || "http://localhost:3100";
const root = new URL(base);
const sitemapResponse = await fetch(new URL("/sitemap.xml", root));
if (!sitemapResponse.ok) throw new Error(`Sitemap returned ${sitemapResponse.status}`);
const sitemap = await sitemapResponse.text();
const routes = [...new Set([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1].replaceAll("&amp;", "&")).pathname))];
const failures = [];
let next = 0;
async function worker() {
  while (next < routes.length) {
    const route = routes[next++];
    try {
      const response = await fetch(new URL(route, root), { signal: AbortSignal.timeout(20_000), redirect: "manual" });
      if (response.status < 200 || response.status >= 400) failures.push({ route, status: response.status });
    } catch (error) {
      failures.push({ route, error: error.message });
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));

const login = await fetch(new URL("/admin/login", root), { redirect: "manual" });
const admin = await fetch(new URL("/admin/media", root), { redirect: "manual" });
const upload = await fetch(new URL("/api/admin/upload", root), { method: "POST", body: new FormData(), redirect: "manual" });
const storeUpload = await fetch(new URL("/api/admin/student-store/images", root), { method: "POST", body: new FormData(), redirect: "manual" });
if (login.status !== 200) failures.push({ route: "/admin/login", status: login.status });
if (![302, 303, 307, 308, 401, 403].includes(admin.status)) failures.push({ route: "/admin/media (anonymous)", status: admin.status });
if (![401, 403].includes(upload.status)) failures.push({ route: "/api/admin/upload (anonymous)", status: upload.status });
if (![401, 403].includes(storeUpload.status)) failures.push({ route: "/api/admin/student-store/images (anonymous)", status: storeUpload.status });

console.log(JSON.stringify({ publicRoutes: routes.length, adminLogin: login.status, adminMediaAnonymous: admin.status, uploadAnonymous: upload.status, storeUploadAnonymous: storeUpload.status, failures }, null, 2));
if (failures.length) process.exitCode = 1;
