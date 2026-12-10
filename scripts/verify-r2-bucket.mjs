#!/usr/bin/env node
// Fail closed before any R2 copy if credentials or privacy settings are wrong.
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
const bucket = process.env.R2_BUCKET;
if (!/^[a-f0-9]{32}$/i.test(account || "") || !token ||
    !/^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket || "")) {
  throw new Error("Cloudflare account, API token, or R2 bucket secret/configuration is missing");
}
const base = `https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${bucket}`;
async function get(path) {
  const response = await fetch(base + path, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.success !== true) {
    const codes = (json?.errors || []).map((error) => error.code).join(",");
    throw new Error(`Cloudflare R2 read check failed (${response.status}, codes: ${codes || "none"})`);
  }
  return json.result;
}
const bucketInfo = await get("");
if (bucketInfo?.name !== bucket) throw new Error("R2 bucket name/account mismatch");
const managed = await get("/domains/managed");
if (managed?.enabled !== false) throw new Error("R2 managed r2.dev public access must be disabled");
const custom = await get("/domains/custom");
if (!Array.isArray(custom?.domains) ||
    custom.domains.some((domain) => domain.enabled !== false)) {
  throw new Error("R2 custom domain public access must be disabled");
}
console.log(JSON.stringify({
  result: "verified-private-bucket",
  bucket,
  managedPublicAccess: false,
  enabledCustomDomains: 0,
}));
