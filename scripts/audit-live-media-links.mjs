import { setTimeout as sleep } from "node:timers/promises";
const site = "https://shreyacreation.com";
const storagePrefix = "https://mvnllmfidxslxfqexkxs.supabase.co/storage/v1/object/public/media/";
const headers = { "User-Agent": "ShreyaCreation-ReadOnly-MediaAudit/1.0", Accept: "text/html" };
const sitemapResponse = await fetch(site + "/sitemap.xml", { headers, signal: AbortSignal.timeout(30000) });
if (!sitemapResponse.ok) throw new Error("sitemap HTTP " + sitemapResponse.status);
const sitemap = await sitemapResponse.text();
const paths = [...new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => match[1].replaceAll("&amp;", "&"))
  .filter((url) => url.startsWith(site + "/"))
  .map((url) => new URL(url).pathname))];
const directByPage = [];
const failures = [];
let r2Attributes = 0;
for (const path of paths) {
  try {
    const response = await fetch(site + path, { headers, signal: AbortSignal.timeout(30000) });
    if (response.status !== 200) {
      failures.push({ path, status: response.status, ray: response.headers.get("cf-ray") });
    } else {
      const html = await response.text();
      const withoutScripts = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
      const direct = new Set();
      for (const match of withoutScripts.matchAll(/\b(?:src|srcset|href|poster|content)=["']([^"']+)["']/gi)) {
        let value = match[1].replaceAll("&amp;", "&");
        try { value = decodeURIComponent(value); } catch {}
        if (value.includes(storagePrefix)) {
          for (const url of value.match(/https:\/\/mvnllmfidxslxfqexkxs\.supabase\.co\/storage\/v1\/object\/public\/media\/[^\s,;"'<>]+/g) || []) direct.add(url);
        }
        if (value.includes("/r2-media/")) r2Attributes++;
      }
      if (direct.size) directByPage.push({ path, urls: [...direct] });
    }
  } catch (error) {
    failures.push({ path, error: String(error) });
  }
  await sleep(800);
}
const urls = [...new Set(directByPage.flatMap((item) => item.urls))];
console.log(JSON.stringify({ pages: paths.length, failedPages: failures, pagesWithDirectSupabaseMedia: directByPage.length, uniqueDirectSupabaseMediaUrls: urls.length, r2Attributes, directByPage: directByPage.slice(0, 60), allDirectUrls: urls.slice(0, 100) }));
