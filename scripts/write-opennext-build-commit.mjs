import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";

function currentCommit() {
  if (process.env.WORKERS_CI_COMMIT_SHA) return process.env.WORKERS_CI_COMMIT_SHA.trim();
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

await writeFile(".open-next/build-commit.txt", currentCommit() + "\n");
