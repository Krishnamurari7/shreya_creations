import test from "node:test";
import assert from "node:assert/strict";
import { r2VariantLoader } from "../src/lib/r2-image-loader.mjs";

test("existing three-file R2 upload serves the right responsive URL", () => {
  const source = "/r2-media/uploads/1796191547570-f141ee60-60e9-449f-80f2-2614f16759bb-full.webp";
  assert.equal(r2VariantLoader({ src: source, width: 360 }), source.replace("-full.webp", "-thumb.webp"));
  assert.equal(r2VariantLoader({ src: source, width: 640 }), source.replace("-full.webp", "-medium.webp"));
  assert.equal(r2VariantLoader({ src: source, width: 1080 }), source);
  assert.equal(r2VariantLoader({ src: source, width: 400 }), source.replace("-full.webp", "-thumb.webp"));
  assert.equal(r2VariantLoader({ src: source, width: 800 }), source.replace("-full.webp", "-medium.webp"));
});
