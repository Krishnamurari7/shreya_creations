const site = "https://shreyacreation.com";
const agent = "Mozilla/5.0 (compatible; ShreyaCreationSequentialVerification/1.0)";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
for (const path of ["/register", "/courses/boutique-master-commando-2027"]) {
  const response = await fetch(site + path, {
    headers: { "User-Agent": agent, Accept: "text/html" },
    signal: AbortSignal.timeout(25000),
  });
  await response.arrayBuffer();
  console.log(JSON.stringify({ probe: path, status: response.status, cfRay: response.headers.get("cf-ray"), cacheControl: response.headers.get("cache-control"), vary: response.headers.get("vary"), setCookie: Boolean(response.headers.get("set-cookie")), contentType: response.headers.get("content-type"), serverTiming: response.headers.get("server-timing") }));
  await sleep(350);
}
const sitemapResponse = await fetch(site + "/sitemap.xml", {
  headers: { "User-Agent": agent },
  signal: AbortSignal.timeout(20000),
});
if (!sitemapResponse.ok) throw new Error("Sitemap HTTP " + sitemapResponse.status);
const xml = await sitemapResponse.text();
const urls = [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => match[1].replaceAll("&amp;", "&"))
  .filter((url) => url.startsWith(site + "/")))];
if (urls.length < 50) throw new Error("Sitemap unexpectedly small: " + urls.length);

let checked = 0;
const failures = [];
for (const url of urls) {
  const attempts = [];
  for (let i = 0; i < 2; i++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": agent },
        signal: AbortSignal.timeout(25000),
      });
      const body = await response.text();
      attempts.push({
        status: response.status,
        cfRay: response.headers.get("cf-ray"),
        bytes: Buffer.byteLength(body),
        excerpt: response.status >= 500 ? body.replace(/\s+/g, " ").slice(0, 4600) : undefined,
      });
      if (response.ok) break;
    } catch (error) {
      attempts.push({ error: String(error) });
    }
    await sleep(2000);
  }
  checked++;
  if (!attempts.at(-1)?.status || attempts.at(-1).status >= 400) {
    failures.push({ url, attempts });
    console.log(JSON.stringify({ failure: failures.at(-1) }));
  }
  if (checked % 25 === 0) console.log(JSON.stringify({ checked, total: urls.length, failures: failures.length }));
  if (failures.length >= 1) break;
  await sleep(350);
}
console.log(JSON.stringify({ result: "sequential-sitemap", checked, total: urls.length, failures }));
if (failures.length) process.exitCode = 1;
