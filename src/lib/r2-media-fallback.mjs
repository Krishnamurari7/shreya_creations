const SOURCE = "https://mvnllmfidxslxfqexkxs.supabase.co/storage/v1/object/public/media/";

/** Preserve public media availability when an R2 object has not been mirrored yet. */
export function missingR2ObjectResponse(parts) {
  const location = SOURCE + parts.map(encodeURIComponent).join("/");
  return new Response(null, {
    status: 307,
    headers: {
      Location: location,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
