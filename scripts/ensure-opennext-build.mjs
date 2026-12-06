import { execFileSync, spawnSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";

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
