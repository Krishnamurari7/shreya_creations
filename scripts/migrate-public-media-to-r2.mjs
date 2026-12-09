#!/usr/bin/env node
/**
 * Copy public Supabase media to a private R2 bucket without deleting originals.
 * Run --dry-run first, --phase=test for WebP/video/PDF, then --phase=all.
 * --phase=all repeats and verifies the test set before copying other objects.
 * Requires CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and R2_BUCKET.
 * The token must be supplied as a secret, never committed to this repository.
 */
import { readFile, writeFile, mkdtemp, stat, rm } from "node:fs/promises";
import { createReadStream, createWriteStream } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { execFile } from "node:child_process";

const execFileAsync = promisify(execFile);
const manifest = JSON.parse(await readFile(new URL("./r2-public-media-manifest.json", import.meta.url), "utf8"));
const objects = manifest.objects;
const phaseArg = process.argv.find((arg) => arg.startsWith("--phase=")) || "--phase=test";
const phase = phaseArg.slice("--phase=".length);
const dryRun = process.argv.includes("--dry-run");
if (!["test", "all"].includes(phase)) throw new Error("Use --phase=test or --phase=all");
if (!Array.isArray(objects) || !objects.length) throw new Error("Media manifest is empty");
const names = new Set();
for (const item of objects) {
  if (!item.name || item.name.startsWith("/") || item.name.includes("..") ||
      /[\\\\\x00-\x1f]/.test(item.name) || names.has(item.name) ||
      !Number.isSafeInteger(item.bytes) || item.bytes <= 0 ||
      !/^(image\/(?:jpeg|png|webp)|video\/mp4|application\/pdf)$/.test(item.contentType)) {
    throw new Error("Invalid or duplicate manifest entry");
  }
  names.add(item.name);
}
const testObjects = ["image/webp", "video/mp4", "application/pdf"].map((type) => {
  const matching = objects.filter((item) => item.contentType === type).sort((a, b) => a.bytes - b.bytes);
  return matching[Math.floor(matching.length / 2)];
});
if (testObjects.some((item) => !item)) throw new Error("Manifest needs WebP, video and PDF test objects");
const ordered = phase === "test" ? testObjects : [
  ...testObjects,
  ...objects.filter((item) => !testObjects.some((sample) => sample.name === item.name)),
];
const totalBytes = ordered.reduce((sum, item) => sum + item.bytes, 0);
console.log(JSON.stringify({ phase, dryRun, objects: ordered.length, bytes: totalBytes, testNames: testObjects.map((item) => item.name) }));
if (dryRun) process.exit(0);

const bucket = process.env.R2_BUCKET;
if (!bucket || !/^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket)) throw new Error("Set a valid R2_BUCKET");
if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID) {
  throw new Error("Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID as secrets");
}
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const sourceBase = "https://mvnllmfidxslxfqexkxs.supabase.co/storage/v1/object/public/media/";
const tempDir = await mkdtemp(join(tmpdir(), "shreya-r2-copy-"));
const receipts = [];

async function digest(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}
async function wrangler(args) {
  await execFileAsync(npx, ["--no-install", "wrangler", "r2", "object", ...args, "--remote"], {
    env: process.env,
    maxBuffer: 4 * 1024 * 1024,
    timeout: 180000,
  });
}
async function copyAndVerify(item, index) {
  const url = sourceBase + item.name.split("/").map(encodeURIComponent).join("/");
  const source = join(tempDir, `${index}-source`);
  const target = join(tempDir, `${index}-r2`);
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Supabase GET failed (${response.status}) for ${item.name}`);
  await pipeline(response.body, createWriteStream(source));
  const sourceBytes = (await stat(source)).size;
  if (sourceBytes !== item.bytes) throw new Error(`Source size changed for ${item.name}: ${sourceBytes} != ${item.bytes}`);
  const sourceHash = await digest(source);
  const objectPath = `${bucket}/media/${item.name}`;
  await wrangler(["put", objectPath, "--file", source, "--content-type", item.contentType]);
  await wrangler(["get", objectPath, "--file", target]);
  const targetBytes = (await stat(target)).size;
  const targetHash = await digest(target);
  if (targetBytes !== sourceBytes || targetHash !== sourceHash) throw new Error(`R2 checksum mismatch for ${item.name}`);
  receipts.push({ name: item.name, bytes: sourceBytes, sha256: sourceHash });
  if (receipts.length === testObjects.length || receipts.length % 25 === 0 || receipts.length === ordered.length) {
    console.log(JSON.stringify({ verified: receipts.length, total: ordered.length, bytes: receipts.reduce((sum, r) => sum + r.bytes, 0) }));
  }
}
try {
  for (let i = 0; i < ordered.length; i++) await copyAndVerify(ordered[i], i);
  const receipt = { result: "verified", phase, bucket, verifiedAt: new Date().toISOString(), objects: receipts.length, bytes: receipts.reduce((sum, r) => sum + r.bytes, 0), files: receipts };
  await writeFile("reports/r2-migration-receipt.json", JSON.stringify(receipt, null, 2) + "\n");
  console.log(JSON.stringify({ result: receipt.result, phase, bucket, objects: receipt.objects, bytes: receipt.bytes }));
} finally {
  const root = resolve(tmpdir()) + sep;
  if (resolve(tempDir).startsWith(root)) await rm(tempDir, { recursive: true, force: true });
}
