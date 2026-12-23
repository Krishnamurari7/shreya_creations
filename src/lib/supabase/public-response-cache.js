import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/config";
import {
  fetchCachedPublicResponse,
  invalidateCachedPublicResponses,
} from "@/lib/supabase/public-response-cache-core.mjs";

function publicCacheBucket() {
  try {
    return getCloudflareContext().env.NEXT_INC_CACHE_R2_BUCKET || null;
  } catch {
    return null;
  }
}

/** Public anonymous Supabase reads only. Admin and user sessions bypass R2. */
export function fetchPublicSupabase(input, init) {
  return fetchCachedPublicResponse(input, init, {
    bucket: publicCacheBucket(),
    origin: getSupabaseUrl(),
    anonKey: getSupabaseAnonKey(),
  });
}

/** Bump the generation before purging HTML after a successful admin save. */
export function invalidatePublicSupabaseCache() {
  return invalidateCachedPublicResponses(publicCacheBucket());
}
