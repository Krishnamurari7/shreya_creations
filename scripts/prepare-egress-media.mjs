/**
 * Prepare public media on the existing website host without touching Supabase originals.
 * Run on a temporary branch; every replacement is validated before its URL is mapped.
 */
import { readFile, writeFile, mkdir, mkdtemp, stat, unlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import sharp from "sharp";

const ROOT = process.cwd();
const BASE = "https://mvnllmfidxslxfqexkxs.supabase.co/storage/v1/object/public/media";
const OUT = path.join(ROOT, "public", "optimized-media");
const SOURCE_FILE = path.join(ROOT, "scripts", "egress-media-sources.json");
const MAP_FILE = path.join(ROOT, "src", "lib", "static-media-map.json");
const REPORT_FILE = path.join(ROOT, "reports", "egress-media-generated.json");
const source = JSON.parse(await readFile(SOURCE_FILE, "utf8"));
const map = JSON.parse(await readFile(MAP_FILE, "utf8"));
const results = [];
const temporary = await mkdtemp(path.join(tmpdir(), "shreya-egress-"));
await mkdir(OUT, { recursive: true });

function sha(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function safeName(value) {
  return path.basename(value).replace(/\.[^.]+$/, "").replace(/[^a-z0-9-]/gi, "-").slice(0, 48).replace(/-+$/, "");
}

function remoteUrl(objectPath) {
  if (!objectPath || objectPath.includes("..") || objectPath.startsWith("/")) throw new Error("Unsafe media path");
  return BASE + "/" + objectPath.split("/").map(encodeURIComponent).join("/");
}

async function download(item) {
  const response = await fetch(remoteUrl(item.path));
  if (!response.ok) throw new Error("Download failed: " + item.path + " (" + response.status + ")");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length !== item.bytes) throw new Error("Source size changed: " + item.path);
  return bytes;
}

async function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-5000); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout) : reject(new Error(command + " failed: " + stderr)));
  });
}

async function existing(key) {
  const local = map[key];
  if (!local?.startsWith("/optimized-media/")) return null;
  try {
    const file = path.join(ROOT, "public", local.slice(1));
    return { path: local, bytes: (await stat(file)).size };
  } catch {
    return null;
  }
}

async function addImage(item, { poster = false } = {}) {
  const key = remoteUrl(item.path);
  const previous = await existing(key);
  if (previous) {
    results.push({ kind: poster ? "poster" : "image", source: item.path, beforeBytes: item.bytes, afterBytes: previous.bytes, output: previous.path, reused: true });
    return;
  }

  const bytes = await download(item);
  const input = sharp(bytes, { failOn: "error" });
  const info = await input.metadata();
  if (!["jpeg", "png", "webp"].includes(info.format)) throw new Error("Unsupported image: " + item.path);

  const isBanner = poster || /banner|hero/i.test(item.path);
  const width = poster ? 1200 : isBanner ? 1920 : 1600;
  const target = poster ? 100000 : isBanner ? 250000 : 150000;
  let converted;
  let quality;
  for (quality of [82, 78, 74, 70]) {
    converted = await sharp(bytes, { failOn: "error" })
      .rotate()
      .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 6 })
      .toBuffer();
    if (converted.length <= target) break;
  }
  const verified = await sharp(converted).metadata();
  if (verified.format !== "webp" || !verified.width || !verified.height) throw new Error("Invalid WebP: " + item.path);
  if (info.hasAlpha && !verified.hasAlpha) throw new Error("Transparency lost: " + item.path);
  if (converted.length >= bytes.length) {
    results.push({ kind: poster ? "poster" : "image", source: item.path, beforeBytes: bytes.length, afterBytes: bytes.length, skipped: "no size saving" });
    return;
  }

  const name = sha(bytes).slice(0, 12) + "-" + safeName(item.path) + ".webp";
  const local = "/optimized-media/" + name;
  await writeFile(path.join(OUT, name), converted);
  map[key] = local;
  results.push({
    kind: poster ? "poster" : "image", source: item.path, beforeBytes: bytes.length,
    afterBytes: converted.length, output: local, sourceWidth: info.width, sourceHeight: info.height,
    width: verified.width, height: verified.height, quality, targetBytes: target,
    sourceSha256: sha(bytes), outputSha256: sha(converted),
  });
}

async function addVideo(item, remote = true) {
  const key = remote ? remoteUrl(item.path) : "/" + item.path;
  const previous = await existing(key);
  if (previous) {
    results.push({ kind: "video", source: item.path, beforeBytes: item.bytes, afterBytes: previous.bytes, output: previous.path, reused: true });
    return;
  }
  const bytes = remote ? await download(item) : await readFile(path.join(ROOT, "public", item.path));
  if (bytes.length !== item.bytes) throw new Error("Video source size changed: " + item.path);
  const name = sha(bytes).slice(0, 12) + "-" + safeName(item.path) + ".mp4";
  const input = path.join(temporary, "source.mp4");
  const output = path.join(OUT, name);
  await writeFile(input, bytes);
  await run("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y", "-i", input,
    "-map", "0:v:0", "-map", "0:a?", "-vf", "scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2",
    "-c:v", "libx264", "-preset", "medium", "-crf", "30", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart", output,
  ]);
  const originalSeconds = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", input])).trim());
  const outputSeconds = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", output])).trim());
  if (!Number.isFinite(originalSeconds) || Math.abs(originalSeconds - outputSeconds) > 1) throw new Error("Video duration changed");
  const outputBytes = (await stat(output)).size;
  if (outputBytes >= bytes.length) {
    results.push({ kind: "video", source: item.path, beforeBytes: bytes.length, afterBytes: bytes.length, skipped: "no size saving" });
    return;
  }
  const local = "/optimized-media/" + name;
  map[key] = local;
  results.push({ kind: "video", source: item.path, beforeBytes: bytes.length, afterBytes: outputBytes, output: local, durationSeconds: outputSeconds, sourceSha256: sha(bytes) });
}

async function addPdf(item, remote) {
  const key = remote ? remoteUrl(item.path) : "/" + item.path;
  const previous = await existing(key);
  if (previous) {
    results.push({ kind: "pdf", source: item.path, beforeBytes: item.bytes, afterBytes: previous.bytes, output: previous.path, reused: true });
    return;
  }
  const bytes = remote ? await download(item) : await readFile(path.join(ROOT, "public", item.path));
  if (bytes.length !== item.bytes) throw new Error("PDF source size changed: " + item.path);
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid PDF: " + item.path);
  const name = sha(bytes).slice(0, 12) + "-" + safeName(item.path) + ".pdf";
  const input = path.join(temporary, "source-" + sha(bytes).slice(0, 12) + ".pdf");
  const output = path.join(OUT, name);
  await writeFile(input, bytes);
  await run("gs", [
    "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.6", "-dPDFSETTINGS=/ebook",
    "-dDetectDuplicateImages=true", "-dCompressFonts=true", "-dPreserveAnnots=true",
    "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sOutputFile=" + output, input,
  ]);
  const originalPages = (await run("pdfinfo", [input])).match(/^Pages:\s+(\d+)/m)?.[1];
  const outputPages = (await run("pdfinfo", [output])).match(/^Pages:\s+(\d+)/m)?.[1];
  if (!originalPages || originalPages !== outputPages) throw new Error("PDF page count changed: " + item.path);
  const originalText = (await run("pdftotext", [input, "-"])).replace(/\s+/g, " ").trim();
  const outputText = (await run("pdftotext", [output, "-"])).replace(/\s+/g, " ").trim();
  if (originalText !== outputText) throw new Error("PDF text changed: " + item.path);
  const originalLinks = await run("pdfinfo", ["-url", input]);
  const outputLinks = await run("pdfinfo", ["-url", output]);
  if (originalLinks !== outputLinks) throw new Error("PDF links changed: " + item.path);
  const outputBytes = (await stat(output)).size;
  if (outputBytes >= bytes.length * 0.95) {
    if (remote) {
      // Already compressed: serve a byte-identical verified copy from the existing website host.
      // This removes future Supabase egress without changing brochure content or deleting the original.
      await writeFile(output, bytes);
      const local = "/optimized-media/" + name;
      map[key] = local;
      results.push({ kind: "pdf", source: item.path, beforeBytes: bytes.length, afterBytes: bytes.length, output: local, pages: Number(outputPages), preservedOriginal: true, sourceSha256: sha(bytes) });
    } else {
      await unlink(output);
      results.push({ kind: "pdf", source: item.path, beforeBytes: bytes.length, afterBytes: bytes.length, skipped: "less than 5% saved" });
    }
    return;
  }
  const local = "/optimized-media/" + name;
  map[key] = local;
  results.push({ kind: "pdf", source: item.path, beforeBytes: bytes.length, afterBytes: outputBytes, output: local, pages: Number(outputPages), sourceSha256: sha(bytes) });
}

for (const item of source.images) await addImage(item);
await addImage(source.poster, { poster: true });
await addVideo(source.video);
for (const item of source.localVideos || []) await addVideo(item, false);
for (const item of source.remotePdfs) await addPdf(item, true);
for (const item of source.localPdfs) await addPdf(item, false);

const before = results.reduce((sum, item) => sum + item.beforeBytes, 0);
const after = results.reduce((sum, item) => sum + item.afterBytes, 0);
await writeFile(MAP_FILE, JSON.stringify(map, null, 2) + "\n");
await writeFile(REPORT_FILE, JSON.stringify({
  generatedAt: new Date().toISOString(), beforeBytes: before, afterBytes: after,
  reductionPercent: Number(((before - after) / before * 100).toFixed(2)), results,
}, null, 2) + "\n");
console.log(JSON.stringify({ files: results.length, beforeBytes: before, afterBytes: after, reductionPercent: (before - after) / before * 100 }));
