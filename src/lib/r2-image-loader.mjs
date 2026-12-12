import { mediaVariantUrl } from "./supabase/client-image-variants.js";

/** Map Next's responsive widths to the WebP files uploaded together. */
export function r2VariantLoader({ src, width }) {
  if (width <= 400) return mediaVariantUrl(src, "thumb");
  if (width <= 800) return mediaVariantUrl(src, "medium");
  return src;
}
