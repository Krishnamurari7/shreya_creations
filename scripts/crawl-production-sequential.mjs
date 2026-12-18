/** Sequential read-only production health crawl. Logs aggregates, never URLs. */
const origin = "https://shreyacreation.com";
const sitemapResponse = await fetch(origin + "/sitemap.xml", {
  headers: { "User-Agent": "ShreyaCreation-ReleaseAudit/1.0" },
  signal: AbortSignal.timeout(30000),
});
if (!sitemapResponse.ok) throw new Error("Sitemap HTTP " + sitemapResponse.status);
const sitemap = await sitemapResponse.text();
const routes = [...new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => match[1].replaceAll("&amp;", "&"))
  .filter((url) => url.startsWith(origin + "/"))
  .map((url) => new URL(url).pathname))];
const outcomes = new Map();
const failures = [];
const timings = [];
let bytes = 0;
function group(path) {
  if (path.startsWith("/hi/")) path = path.slice(3);
  if (path.startsWith("/blog/")) return "blog-detail";
  if (path.startsWith("/portfolio/")) return "portfolio-detail";
  if (path.startsWith("/courses/")) return "course-detail";
  if (path.startsWith("/shop/")) return "shop-detail";
  if (path.startsWith("/pages/")) return "custom-page";
  return "other-public";
}
for (const path of routes) {
  const start = performance.now();
  let status = "network-error";
  try {
    const response = await fetch(origin + path, {
      headers: { "User-Agent": "ShreyaCreation-ReleaseAudit/1.0", Accept: "text/html" },
      signal: AbortSignal.timeout(30000),
      redirect: "manual",
    });
    status = response.status;
    bytes += (await response.arrayBuffer()).byteLength;
  } catch {
    // Keep network details private; aggregate only.
  }
  timings.push(Math.round(performance.now() - start));
  outcomes.set(status, (outcomes.get(status) || 0) + 1);
  if (status !== 200) failures.push({ category: group(path), status });
  await new Promise((resolve) => setTimeout(resolve, 350));
}
function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.round((sorted.length - 1) * fraction))] : null;
}
const failureGroups = {};
for (const row of failures) {
  const key = row.category + ":" + row.status;
  failureGroups[key] = (failureGroups[key] || 0) + 1;
}
console.log("PRODUCTION_SEQUENTIAL_CRAWL", JSON.stringify({
  routes: routes.length, statuses: Object.fromEntries(outcomes),
  failureGroups, transferredHtmlBytes: bytes,
  medianResponseMs: percentile(timings, .5), p95ResponseMs: percentile(timings, .95),
}));
if (routes.length < 150 || failures.length) process.exitCode = 1;
