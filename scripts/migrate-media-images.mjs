/**
 * Non-destructive Supabase media migration. Originals are never overwritten or removed.
 * Run with local SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables.
 * See reports/supabase-egress-optimization.md before using --stage or --apply.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

const command = process.argv[2] || "--plan";
const approved = process.argv.includes("--approve-production");
const visualReviewed = process.argv.includes("--visual-reviewed");
const baseDir = path.resolve(".media-migration");
const manifestPath = path.join(baseDir, "manifest.json");
const cacheControl = "2592000";
const bucketName = "media";
const imagePattern = /\.(?:jpe?g|png|webp|avif)$/i;
const tableFields = {
  settings: ["pages", "hero_marquee", "services", "about_pillars", "process_steps"],
  portfolio: ["image", "og_image"],
  lookbook_posts: ["image", "og_image", "body", "body_hi"],
  courses: ["image", "og_image"],
  products: ["images", "og_image"],
  testimonials: ["photo"],
  questions: ["image_url", "options"],
  media_library: ["file_path", "public_url"],
};

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!supabaseUrl || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY locally before running this script.");
}
if (["--stage", "--apply", "--rollback"].includes(command) && !approved) {
  throw new Error("Production writes require --approve-production after owner approval.");
}
if (command === "--apply" && !visualReviewed) {
  throw new Error("Review the generated images before applying references; then pass --visual-reviewed.");
}

const supabase = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucket = supabase.storage.from(bucketName);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const save = async (manifest) => writeFile(manifestPath, JSON.stringify(manifest, null, 2));
const readManifest = async () => JSON.parse(await readFile(manifestPath, "utf8"));
const publicUrl = (objectPath) => bucket.getPublicUrl(objectPath).data.publicUrl;

async function listImages() {
  const folders = [""];
  const images = [];
  while (folders.length) {
    const folder = folders.shift();
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await bucket.list(folder, { limit: 100, offset });
      if (error) throw error;
      for (const entry of data || []) {
        const objectPath = folder ? `${folder}/${entry.name}` : entry.name;
        if (!entry.metadata) folders.push(objectPath);
        else if (imagePattern.test(entry.name) && !objectPath.startsWith("optimized-v1/")) {
          images.push({ path: objectPath, bytes: Number(entry.metadata.size || 0) });
        }
      }
      if (!data || data.length < 100) break;
    }
  }
  return images;
}

async function plan() {
  await mkdir(baseDir, { recursive: true });
  const staticPaths = JSON.parse(await readFile("src/lib/admin/static-media-paths.json", "utf8"));
  const images = await listImages();
  const entries = images.map((image) => {
    const staticReferences = staticPaths[image.path] || [];
    const hero = /(?:hero|banner|slider)/i.test(image.path);
    const target = hero ? 250_000 : 150_000;
    return { ...image, hero, staticReferences, eligible: !staticReferences.length && image.bytes > target };
  }).sort((a, b) => b.bytes - a.bytes);
  const manifest = { version: 1, createdAt: new Date().toISOString(), projectUrl: supabaseUrl, entries, appliedUpdates: [] };
  await save(manifest);
  const eligible = entries.filter((entry) => entry.eligible);
  console.log(JSON.stringify({ images: entries.length, eligible: eligible.length, eligibleBytes: eligible.reduce((sum, entry) => sum + entry.bytes, 0), staticSkipped: entries.filter((entry) => entry.staticReferences.length).length, manifest: manifestPath }, null, 2));
}

async function webpWithin(bytes, maxEdge, targetBytes) {
  let smallest = null;
  for (const edge of [maxEdge, Math.round(maxEdge * 0.8), Math.round(maxEdge * 0.65), Math.round(maxEdge * 0.5)]) {
    for (const quality of [82, 70, 58, 46, 34]) {
      const candidate = await sharp(bytes).rotate().resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true }).webp({ quality, effort: 5 }).toBuffer();
      if (!smallest || candidate.length < smallest.length) smallest = candidate;
      if (candidate.length <= targetBytes) return candidate;
    }
  }
  return smallest;
}

async function prepare() {
  const manifest = await readManifest();
  await mkdir(path.join(baseDir, "files"), { recursive: true });
  for (const entry of manifest.entries.filter((item) => item.eligible && !item.variants)) {
    const { data, error } = await bucket.download(entry.path);
    if (error) throw error;
    const original = Buffer.from(await data.arrayBuffer());
    const originalMetadata = await sharp(original).metadata();
    const key = `${digest(entry.path).slice(0, 12)}-${digest(original).slice(0, 12)}`;
    const variants = {};
    for (const [name, maxEdge, targetBytes] of [["full", entry.hero ? 1920 : 1600, entry.hero ? 250_000 : 150_000], ["medium", 800, 100_000], ["thumb", 400, 45_000]]) {
      const bytes = await webpWithin(original, maxEdge, targetBytes);
      const objectPath = `optimized-v1/${key}-${name}.webp`;
      const localPath = path.join(baseDir, "files", `${key}-${name}.webp`);
      await writeFile(localPath, bytes);
      const metadata = await sharp(bytes).metadata();
      variants[name] = { path: objectPath, localPath, url: publicUrl(objectPath), bytes: bytes.length, sha256: digest(bytes), width: metadata.width, height: metadata.height };
    }
    entry.originalSha256 = digest(original);
    entry.originalWidth = originalMetadata.width;
    entry.originalHeight = originalMetadata.height;
    entry.originalUrl = publicUrl(entry.path);
    entry.variants = variants;
    await save(manifest);
    console.log(`${entry.path}: ${entry.bytes} -> ${variants.full.bytes} bytes`);
  }
}

async function prepareStatic() {
  const manifest = await readManifest();
  const publicDir = path.resolve("public/optimized-media");
  await mkdir(publicDir, { recursive: true });
  const mapping = {};
  for (const entry of manifest.entries.filter((item) => item.staticReferences.length && item.bytes > 250_000)) {
    const { data, error } = await bucket.download(entry.path);
    if (error) throw error;
    const original = Buffer.from(await data.arrayBuffer());
    const webp = await webpWithin(original, 1920, 250_000);
    if (webp.length >= original.length) continue;
    const fileName = `${digest(entry.path).slice(0, 12)}-${digest(original).slice(0, 12)}.webp`;
    await writeFile(path.join(publicDir, fileName), webp);
    const sourceUrl = publicUrl(entry.path);
    mapping[sourceUrl] = `/optimized-media/${fileName}`;
    entry.staticOptimized = { path: mapping[sourceUrl], bytes: webp.length, sha256: digest(webp) };
    await save(manifest);
    console.log(`${entry.path}: ${original.length} -> ${webp.length} bytes`);
  }
  await writeFile("src/lib/static-media-map.json", JSON.stringify(mapping, null, 2));
  console.log(`Prepared ${Object.keys(mapping).length} local WebP assets; review them before deploying.`);
}

async function verifyObject(variant) {
  const { data, error } = await bucket.download(variant.path);
  if (error) throw error;
  const bytes = Buffer.from(await data.arrayBuffer());
  if (digest(bytes) !== variant.sha256) throw new Error(`Hash mismatch: ${variant.path}`);
  const metadata = await sharp(bytes).metadata();
  if (metadata.format !== "webp" || metadata.width !== variant.width || metadata.height !== variant.height) {
    throw new Error(`Format or dimensions mismatch: ${variant.path}`);
  }
}

async function stage() {
  const manifest = await readManifest();
  for (const entry of manifest.entries.filter((item) => item.variants)) {
    for (const variant of Object.values(entry.variants)) {
      const bytes = await readFile(variant.localPath);
      if (digest(bytes) !== variant.sha256) throw new Error(`Local file changed: ${variant.localPath}`);
      const { error } = await bucket.upload(variant.path, bytes, { contentType: "image/webp", cacheControl, upsert: false });
      if (error && !/already exists|duplicate/i.test(error.message)) throw error;
      await verifyObject(variant);
    }
    entry.staged = true;
    await save(manifest);
  }
}

async function verify() {
  const manifest = await readManifest();
  for (const entry of manifest.entries.filter((item) => item.variants)) {
    if (!entry.staged) throw new Error(`Not staged: ${entry.path}`);
    for (const variant of Object.values(entry.variants)) await verifyObject(variant);
    entry.verifiedAt = new Date().toISOString();
    await save(manifest);
  }
  console.log(`Verified ${manifest.entries.filter((entry) => entry.verifiedAt).length} images; review local files before --apply.`);
}

function replaceReferences(value, entries) {
  if (typeof value === "string") {
    let next = value;
    for (const entry of entries) {
      next = next.replaceAll(entry.originalUrl, entry.variants.full.url);
      if (next === entry.path) next = entry.variants.full.path;
    }
    return next;
  }
  if (Array.isArray(value)) return value.map((item) => replaceReferences(item, entries));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceReferences(item, entries)]));
  return value;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}
const same = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));

async function rowsFor(table, fields) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from(table).select(["id", ...fields].join(",")).order("id").range(offset, offset + 499);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

async function apply() {
  const manifest = await readManifest();
  const entries = manifest.entries.filter((entry) => entry.verifiedAt && entry.variants && !entry.staticReferences.length);
  if (entries.length !== manifest.entries.filter((entry) => entry.eligible).length) throw new Error("Every eligible image must be staged and verified first.");
  for (const entry of entries) for (const variant of Object.values(entry.variants)) await verifyObject(variant);
  for (const [table, fields] of Object.entries(tableFields)) {
    for (const row of await rowsFor(table, fields)) {
      const before = Object.fromEntries(fields.map((field) => [field, row[field]]));
      let journal = manifest.appliedUpdates.find((item) => item.table === table && item.id === row.id);
      if (journal) {
        if (journal.status === "rolled_back") throw new Error("Create a new plan before reapplying a rolled-back migration.");
        if (same(before, journal.after)) {
          journal.status = "done";
          await save(manifest);
          continue;
        }
        if (!same(before, journal.before)) throw new Error(`Reference changed since review: ${table}/${row.id}`);
      } else {
        const after = replaceReferences(before, entries);
        if (same(before, after)) continue;
        journal = { table, id: row.id, before, after, status: "pending" };
        manifest.appliedUpdates.push(journal);
        await save(manifest);
      }
      const { error } = await supabase.from(table).update(journal.after).eq("id", row.id);
      if (error) throw error;
      journal.status = "done";
      await save(manifest);
    }
  }
  console.log(`Updated ${manifest.appliedUpdates.filter((item) => item.status === "done").length} rows. Originals remain intact.`);
}

async function rollback() {
  const manifest = await readManifest();
  for (const journal of [...manifest.appliedUpdates].reverse()) {
    if (journal.status !== "done") continue;
    const { data, error: readError } = await supabase.from(journal.table).select(["id", ...Object.keys(journal.after)].join(",")).eq("id", journal.id).single();
    if (readError) throw readError;
    const current = Object.fromEntries(Object.keys(journal.after).map((field) => [field, data[field]]));
    if (!same(current, journal.after)) throw new Error(`Cannot safely roll back changed row ${journal.table}/${journal.id}`);
    const { error } = await supabase.from(journal.table).update(journal.before).eq("id", journal.id);
    if (error) throw error;
    journal.status = "rolled_back";
    await save(manifest);
  }
  console.log("Database references restored. All Storage objects remain intact.");
}

switch (command) {
  case "--plan": await plan(); break;
  case "--prepare": await prepare(); break;
  case "--prepare-static": await prepareStatic(); break;
  case "--stage": await stage(); break;
  case "--verify": await verify(); break;
  case "--apply": await apply(); break;
  case "--rollback": await rollback(); break;
  default: throw new Error("Use --plan, --prepare, --prepare-static, --stage, --verify, --apply, or --rollback.");
}
