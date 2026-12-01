/** Build JPEG social previews from already prepared, versioned local WebP assets. */
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const sourceMap = JSON.parse(await readFile("src/lib/static-media-map.json", "utf8"));
const socialMap = {};
let totalBytes = 0;

for (const [originalUrl, webpPath] of Object.entries(sourceMap)) {
  const source = await readFile(`public${webpPath}`);
  let jpeg;
  for (const edge of [1600, 1200, 900]) {
    for (const quality of [82, 72, 62, 52, 42]) {
      jpeg = await sharp(source)
        .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality, mozjpeg: true })
        .toBuffer();
      if (jpeg.length <= 250_000) break;
    }
    if (jpeg.length <= 250_000) break;
  }
  const socialPath = webpPath.replace(/\.webp$/, "-social.jpg");
  await writeFile(`public${socialPath}`, jpeg);
  socialMap[originalUrl] = socialPath;
  totalBytes += jpeg.length;
}

await writeFile("src/lib/static-social-media-map.json", `${JSON.stringify(socialMap, null, 2)}\n`);
console.log(`Prepared ${Object.keys(socialMap).length} social JPEGs (${totalBytes} bytes).`);
