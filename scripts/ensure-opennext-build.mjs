import { execFileSync, spawnSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";

// The connected Cloudflare project still runs legacy preview-branch builds with
// "wrangler deploy". Never let a non-main push replace the production Worker.
if (process.env.WORKERS_CI === "1" && process.env.WORKERS_CI_BRANCH && process.env.WORKERS_CI_BRANCH !== "main") {
  console.error("Refusing production Worker deployment from branch: " + process.env.WORKERS_CI_BRANCH);
  process.exit(1);
}

function currentCommit() {
  if (process.env.WORKERS_CI_COMMIT_SHA) return process.env.WORKERS_CI_COMMIT_SHA.trim();
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

const commit = currentCommit();
const marker = await readFile(".open-next/build-commit.txt", "utf8").catch(() => "");
const worker = await stat(".open-next/worker.js").catch(() => null);

if (commit && marker.trim() === commit && worker?.isFile()) {
  console.log("OpenNext output matches this commit; using the verified build.");
} else {
  console.log("OpenNext output is missing or stale; rebuilding before Wrangler deploy.");
  const command = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(command, ["run", "build:opennext"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
