import { spawn } from "node:child_process";

const port = 3177;
const origin = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, PORT: String(port) },
});
let serverOutput = "";
for (const stream of [server.stdout, server.stderr]) {
  stream.on("data", (chunk) => { serverOutput += chunk.toString().slice(-2000); });
}
async function ready() {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode != null) throw new Error("Next server exited: " + serverOutput);
    try {
      const response = await fetch(origin + "/", { signal: AbortSignal.timeout(2000) });
      if (response.status < 500) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Next server did not start: " + serverOutput);
}
try {
  await ready();
  let r2Images = 0;
  for (const path of ["/", "/courses", "/courses/basic-boutique-course", "/shop", "/portfolio", "/register"]) {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(30000) });
    const html = await response.text();
    if (response.status !== 200) throw new Error(path + " returned HTTP " + response.status);
    if (/_next\/image\?url=%2F(?:r2-media|optimized-media)%2F/i.test(html)) {
      throw new Error(path + " still emits broken Next optimizer URLs for prepared media");
    }
    const imageTags = [...html.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
    const directR2 = imageTags.filter((tag) => tag.includes("/r2-media/"));
    r2Images += directR2.length;
    const directWebp = imageTags.filter((tag) => tag.includes("/optimized-media/"));
    console.log("LOCAL_RENDER", JSON.stringify({
      path, status: response.status, imageTags: imageTags.length,
      directR2Images: directR2.length, directPreparedWebp: directWebp.length,
      responsiveR2: directR2.filter((tag) => /(?:srcSet|srcset)=/.test(tag)).length,
    }));
  }
  if (r2Images < 1) throw new Error("No R2 image rendered in local seed pages");
  console.log("LOCAL_RENDER_PASS", JSON.stringify({ r2Images }));
} finally {
  server.kill("SIGTERM");
}
