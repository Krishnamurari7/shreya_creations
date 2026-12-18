import { readFile } from "node:fs/promises";
import { PUBLIC_SETTINGS_CHROME_SELECT, PUBLIC_COURSE_LIST_SELECT } from "../src/lib/supabase/public-response-cache-policy.mjs";

const config = await readFile("src/lib/supabase/config.ts", "utf8");
const key = config.match(/PROJECT_PUBLISHABLE_KEY\s*=\s*"(sb_publishable_[^"]+)"/)?.[1];
if (!key) throw new Error("Repository publishable key not found");
const origin = "https://mvnllmfidxslxfqexkxs.supabase.co";
for (const [name, path, accept] of [
  ["settings-chrome", "/rest/v1/settings?select=" + encodeURIComponent(PUBLIC_SETTINGS_CHROME_SELECT) + "&id=eq.1", "application/vnd.pgrst.object+json"],
  ["course-count", "/rest/v1/courses?select=is_addon&published=eq.true", "application/json"],
  ["course-list", "/rest/v1/courses?select=" + encodeURIComponent(PUBLIC_COURSE_LIST_SELECT) + "&order=created_at.desc&published=eq.true", "application/json"],
  ["batch-seat", "/rest/v1/batches?select=start_date%2Cseats_left%2Cseats_total%2Ccourse_id&is_active=eq.true&order=start_date.asc&limit=1", "application/json"],
]) {
  const response = await fetch(origin + path, {
    headers: { apikey: key, Authorization: "Bearer " + key, Accept: accept },
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.arrayBuffer();
  const result = { name, status: response.status, bodyBytes: body.byteLength,
    cacheControl: response.headers.get("cache-control"), cdnCacheControl: response.headers.get("cdn-cache-control"),
    vary: response.headers.get("vary"), contentType: response.headers.get("content-type") };
  console.log("PUBLIC_ORIGIN_PROBE", JSON.stringify(result));
  if (response.status !== 200) throw new Error(name + " projection returned HTTP " + response.status);
}
