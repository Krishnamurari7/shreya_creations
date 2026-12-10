import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const base = "http://127.0.0.1:8787";
const source = "https://mvnllmfidxslxfqexkxs.supabase.co/storage/v1/object/public/media/site-defaults/institute.webp";
const media = `${base}/r2-media/site-defaults/institute.webp`;

let ready = false;
for (let i = 0; i < 45; i++) {
  try {
    const response = await fetch(base + "/egress-smoke-v2.txt", { signal: AbortSignal.timeout(5000) });
    if (response.ok) { ready = true; break; }
  } catch {}
  await sleep(2000);
}
if (!ready) throw new Error("Cloudflare remote preview did not become ready");

function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
async function checkedFetch(url, init) {
  const response = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Preview request failed: ${new URL(url).pathname} HTTP ${response.status}`);
  return response;
}
const [originResponse, r2Response] = await Promise.all([checkedFetch(source), checkedFetch(media)]);
const origin = new Uint8Array(await originResponse.arrayBuffer());
const copy = new Uint8Array(await r2Response.arrayBuffer());
if (origin.length !== copy.length || sha256(origin) !== sha256(copy)) {
  throw new Error("R2 Worker media response SHA-256 mismatch");
}
if (!r2Response.headers.get("content-type")?.includes("image/webp")) {
  throw new Error("R2 Worker image content type missing");
}
const range = await checkedFetch(media, { headers: { Range: "bytes=0-99" } });
if (range.status !== 206 || (await range.arrayBuffer()).byteLength !== 100) {
  throw new Error("R2 Worker byte-range response incorrect");
}
const pdf = await checkedFetch(`${base}/r2-media/pdfs/1788539423171-9esnlq-Lehnga-Design-Booklet-By-Shreya-Creation-New-2026-1.pdf`, { method: "HEAD" });
if (!pdf.headers.get("content-type")?.includes("application/pdf")) {
  throw new Error("R2 Worker PDF content type missing");
}
const register = await checkedFetch(base + "/register", { headers: { Accept: "text/html" } });
const registerHtml = await register.text();
if (!registerHtml.includes("Student Name") || !registerHtml.includes("WhatsApp Number")) {
  throw new Error("Register page seven-field form content missing");
}
console.log(JSON.stringify({ result: "verified", r2ImageBytes: copy.length, r2ImageSha256: sha256(copy), rangeStatus: range.status, pdfStatus: pdf.status, registerStatus: register.status }));
