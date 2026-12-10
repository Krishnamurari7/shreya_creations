import assert from "node:assert/strict";
import { test } from "node:test";
import { missingR2ObjectResponse } from "../src/lib/r2-media-fallback.mjs";

test("missing private R2 object redirects safely to retained Supabase original", () => {
  const response = missingR2ObjectResponse(["uploads", "new image.webp"]);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"),
    "https://mvnllmfidxslxfqexkxs.supabase.co/storage/v1/object/public/media/uploads/new%20image.webp");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.body, null);
});
