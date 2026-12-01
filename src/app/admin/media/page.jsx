"use client";

import { GLASS, BTN_PRIMARY, BTN_SECONDARY } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import AdminModal from "@/components/admin/AdminModal";
import { ADMIN_INPUT, ADMIN_LABEL } from "@/lib/admin/formClasses";
import { revalidateSiteContent } from "@/lib/admin/revalidate";
import { listStorageGalleryImages } from "@/lib/supabase/storage-gallery";
import { uploadAdminImage } from "@/lib/supabase/upload-admin-image";
import MediaDeleteDialog from "@/components/admin/MediaDeleteDialog";
import OptimizedImage from "@/components/OptimizedImage";
import { mediaVariantUrl } from "@/lib/supabase/client-image-variants";

const PAGE_SIZE = 24;

export default function MediaAdmin() {
  const configured = isSupabaseConfigured();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [storageFallback, setStorageFallback] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const load = useCallback(async () => {
    if (!configured) return setLoading(false);
    setLoading(true);
    const supabase = createClient();
    const [library, storage] = await Promise.all([
      supabase.from("media_library").select("id,created_at,file_path,public_url,alt_text_en,alt_text_hi,width,height").order("created_at", { ascending: false }),
      listStorageGalleryImages(supabase)
        .then((data) => ({ data, error: null }))
        .catch((error) => ({ data: [], error })),
    ]);
    const combined = [...(library.data || [])];
    const registered = new Set(combined.map((row) => row.file_path || row.public_url));
    for (const row of storage.data) {
      if (!registered.has(row.file_path) && !registered.has(row.public_url)) combined.push(row);
    }
    setRows(combined);
    setStorageFallback(Boolean(library.error));
    if (storage.error && !combined.length) setError(storage.error.message);
    setLoading(false);
  }, [configured]);

  useEffect(() => {
    load();
  }, [load]);

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const result = await uploadAdminImage(file);
      await load();
      if (result.warning) setError(result.warning);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const saveAlt = async () => {
    if (!editing || editing.storage_only) return;
    const supabase = createClient();
    const { error: err } = await supabase
      .from("media_library")
      .update({
        alt_text_en: editing.alt_text_en || null,
        alt_text_hi: editing.alt_text_hi || null,
      })
      .eq("id", editing.id);
    if (err) setError(err.message);
    else {
      setEditing(null);
      await load();
      await revalidateSiteContent([]);
    }
  };

  if (!configured) {
    return (
      <div>
        <AdminPageHeader title="Media library" />
        <div className={cn(GLASS, "rounded-2xl", "p-5", "text-marigold", "border", "border-marigold/30", "text-sm")}>
          Connect Supabase to manage media.
        </div>
      </div>
    );
  }

  return (
    <div>
      <AdminPageHeader
        title="Media library"
        subtitle="Images are saved to Supabase Storage and listed in the Media Library."
        action={
          <label className={cn(BTN_PRIMARY, "cursor-pointer")}>
            {uploading ? "Uploading…" : "+ Upload"}
            <input type="file" accept="image/*" className="sr-only" disabled={uploading} onChange={upload} />
          </label>
        }
      />

      {error && <p className="text-rose text-sm mb-4">{error}</p>}
      {storageFallback && <p className="admin-muted text-sm mb-4">Images are loaded from Supabase Storage. Image metadata editing needs the Media Library database table.</p>}

      {loading ? (
        <p className="admin-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="admin-muted">No media yet. Upload your first image.</p>
      ) : (
        <>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {rows.slice(0, visibleCount).map((r) => (
            <div key={r.id} className={cn(GLASS, "rounded-xl", "overflow-hidden")}>
              <div className="relative w-full aspect-square">
                <OptimizedImage src={mediaVariantUrl(r.public_url)} alt={r.alt_text_en || ""} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="object-cover" />
              </div>
              <div className="p-2 space-y-2">
                <p className="text-[10px] admin-muted truncate">{r.file_path}</p>
                <div className="flex gap-2">
                  {r.storage_only ? <span className="admin-muted text-xs">Storage image</span> : (
                    <button type="button" className={BTN_SECONDARY} onClick={() => setEditing({ ...r })}>
                      Alt text
                    </button>
                  )}
                  <button type="button" className="admin-btn-danger text-xs px-2" disabled={!r.file_path} onClick={() => setDeleteCandidate({ filePath: r.file_path, image: r.public_url, title: r.alt_text_en || r.file_path })}>
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {visibleCount < rows.length && (
          <button type="button" className={cn(BTN_SECONDARY, "mt-5")} onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
            Load more images ({rows.length - visibleCount} remaining)
          </button>
        )}
        </>
      )}

      {deleteCandidate && (
        <MediaDeleteDialog
          asset={deleteCandidate}
          onClose={() => setDeleteCandidate(null)}
          onDeleted={(path) => setRows((current) => current.filter((item) => item.file_path !== path))}
        />
      )}

      <AdminModal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Edit alt text"
        footer={
          <div className="admin-form-actions">
            <button type="button" onClick={saveAlt} className={BTN_PRIMARY}>
              Save
            </button>
            <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>
              Cancel
            </button>
          </div>
        }
      >
        {editing && (
          <div className="space-y-4">
            <div>
              <label className={ADMIN_LABEL}>Alt text (English)</label>
              <input
                className={ADMIN_INPUT}
                value={editing.alt_text_en || ""}
                onChange={(e) => setEditing({ ...editing, alt_text_en: e.target.value })}
              />
            </div>
            <div>
              <label className={ADMIN_LABEL}>Alt text (Hindi)</label>
              <input
                className={ADMIN_INPUT}
                value={editing.alt_text_hi || ""}
                onChange={(e) => setEditing({ ...editing, alt_text_hi: e.target.value })}
              />
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}
