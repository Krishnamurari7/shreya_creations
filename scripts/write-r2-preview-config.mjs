import { readFile, writeFile } from "node:fs/promises";

const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
// Run the Worker locally; only R2 and the existing Worker service are remote.
config.name = "shreyacreations-r2-local-preview";
config.r2_buckets = config.r2_buckets.map((binding) => ({ ...binding, remote: true }));
config.services = config.services.map((binding) => ({ ...binding, remote: true }));
await writeFile(".wrangler-r2-preview.jsonc", JSON.stringify(config, null, 2));
