import { readFile, writeFile } from "node:fs/promises";

const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
// Keep the runtime and R2 API real while using isolated local sample objects.
config.name = "shreyacreations-r2-local-preview";
config.services = [];
await writeFile(".wrangler-r2-preview.jsonc", JSON.stringify(config, null, 2));
