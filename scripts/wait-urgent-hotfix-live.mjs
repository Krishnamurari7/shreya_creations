import fs from "node:fs/promises";

const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
const previous = "5791dacf-5235-4abb-9847-a8c649f10509";
if (!account || !token) throw new Error("Cloudflare read credentials unavailable");
const url = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/shreyacreations/deployments`;
let active = previous;
for (let attempt = 0; attempt < 60; attempt++) {
  const response = await fetch(url, { headers: { Authorization: "Bearer " + token }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Cloudflare deployment metadata HTTP " + response.status);
  const body = await response.json();
  active = body.result?.deployments?.[0]?.versions?.[0]?.version_id || previous;
  if (active !== previous) {
    const course = await fetch(`https://shreyacreation.com/courses?hotfix_audit=${Date.now()}`, {
      headers: { "Cache-Control": "no-cache", "User-Agent": "ShreyaCreation-Hotfix-Verify/1.0" },
      signal: AbortSignal.timeout(30000),
    });
    const html = await course.text();
    const direct = html.includes("/r2-media/");
    const oldOptimizer = html.toLowerCase().includes("_next/image?url=%2fr2-media%2f");
    if (course.status === 200 && direct && !oldOptimizer) {
      const result = { activeVersion: active, rollbackVersion: previous, verifiedAt: new Date().toISOString(), courseStatus: course.status, directR2InHtml: direct, oldR2OptimizerInHtml: oldOptimizer };
      await fs.mkdir("audit-artifacts/post-deploy", { recursive: true });
      await fs.writeFile("audit-artifacts/post-deploy/deployment.json", JSON.stringify(result, null, 2));
      console.log("HOTFIX_LIVE", JSON.stringify(result));
      process.exit(0);
    }
    console.log("Deployment changed but HTML still settling", JSON.stringify({ attempt, courseStatus: course.status, direct, oldOptimizer }));
  } else {
    console.log("Waiting for production Worker deployment", attempt);
  }
  await new Promise((resolve) => setTimeout(resolve, 20000));
}
throw new Error("Production hotfix version and HTML were not verified within 20 minutes");
