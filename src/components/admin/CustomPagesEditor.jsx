"use client";

import ImageUploader from "@/components/admin/ImageUploader";
import { ADMIN_INPUT, ADMIN_LABEL } from "@/lib/admin/formClasses";
import { CUSTOM_PAGE_SLUG_PATTERN } from "@/lib/custom-pages";

function TextField({ label, value, onChange, multiline = false, hint = "" }) {
  return (
    <div>
      <label className={ADMIN_LABEL}>{label}</label>
      {hint && <p className="admin-muted mb-1 text-xs">{hint}</p>}
      {multiline ? (
        <textarea className={ADMIN_INPUT} rows={4} value={value || ""} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input className={ADMIN_INPUT} value={value || ""} onChange={(event) => onChange(event.target.value)} />
      )}
    </div>
  );
}

const newPage = () => ({
  slug: "",
  status: "draft",
  kind: "offer",
  show_on_home: false,
  title: "",
  title_hi: "",
  summary: "",
  summary_hi: "",
  body: "",
  body_hi: "",
  banner_desktop: "",
  banner_mobile: "",
  banner_alt: "",
  banner_alt_hi: "",
  valid_until: "",
  sections: [],
  cta_label: "Contact us",
  cta_label_hi: "संपर्क करें",
  cta_href: "/contact",
  meta_title: "",
  meta_title_hi: "",
  meta_description: "",
  meta_description_hi: "",
});

export default function CustomPagesEditor({ page, onChange, onUploadBusyChange }) {
  const entries = Array.isArray(page?.entries) ? page.entries : [];
  const update = (index, key, value) => onChange("entries", (current) =>
    (Array.isArray(current) ? current : []).map((item, i) => i === index ? { ...item, [key]: value } : item)
  );
  const updateSection = (pageIndex, sectionIndex, key, value) => onChange("entries", (current) =>
    (Array.isArray(current) ? current : []).map((item, i) => i === pageIndex ? {
      ...item,
      sections: (Array.isArray(item.sections) ? item.sections : []).map((section, j) => j === sectionIndex ? { ...section, [key]: value } : section),
    } : item)
  );
  const addSection = (index) => update(index, "sections", [
    ...(Array.isArray(entries[index].sections) ? entries[index].sections : []),
    { heading: "", heading_hi: "", body: "", body_hi: "", image: "", image_alt: "", image_alt_hi: "" },
  ]);
  const removeSection = (pageIndex, sectionIndex) => update(
    pageIndex,
    "sections",
    (Array.isArray(entries[pageIndex].sections) ? entries[pageIndex].sections : []).filter((_, i) => i !== sectionIndex)
  );

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gold">Custom pages and offer banners</h2>
        <p className="admin-muted text-sm">Create a draft, add its content and banner, then publish. A published page has its own English and Hindi URL. Turn on the homepage banner to link visitors to its detail page. Save all pages to make changes live.</p>
      </div>

      {entries.map((item, index) => {
        const slugValid = CUSTOM_PAGE_SLUG_PATTERN.test(item.slug || "");
        return (
          <div key={index} className="space-y-5 rounded-2xl border border-gold/20 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-gold">{item.title || `New page ${index + 1}`}</h3>
                <p className="admin-muted text-xs">{slugValid ? `/pages/${item.slug}` : "Add a slug to create the page URL"}</p>
              </div>
              <div className="flex gap-4 text-sm">
                {slugValid && item.status === "published" && (
                  <a href={`/pages/${item.slug}`} target="_blank" rel="noreferrer" className="text-gold hover:underline">View after save ↗</a>
                )}
                <button type="button" className="text-marigold hover:underline" onClick={() => {
                  if (window.confirm("Remove this page and its banner from the website? Uploaded images will remain in Media Library.")) {
                    onChange("entries", (current) => (Array.isArray(current) ? current : []).filter((_, i) => i !== index));
                  }
                }}>Remove page</button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="URL slug" value={item.slug} onChange={(value) => update(index, "slug", value)} hint="Example: festive-offer. URL: /pages/festive-offer" />
              <div>
                <label className={ADMIN_LABEL}>Status</label>
                <select className={ADMIN_INPUT} value={item.status || "draft"} onChange={(event) => update(index, "status", event.target.value)}>
                  <option value="draft">Draft — hidden from visitors</option>
                  <option value="published">Published</option>
                </select>
              </div>
              <div>
                <label className={ADMIN_LABEL}>Page type</label>
                <select className={ADMIN_INPUT} value={item.kind || "offer"} onChange={(event) => update(index, "kind", event.target.value)}>
                  <option value="offer">Offer</option>
                  <option value="page">General page</option>
                </select>
              </div>
              <label className="flex items-center gap-3 pt-6 text-sm text-gold">
                <input type="checkbox" checked={item.show_on_home === true} onChange={(event) => update(index, "show_on_home", event.target.checked)} />
                Show banner on homepage
              </label>
              <TextField label="Title (English)" value={item.title} onChange={(value) => update(index, "title", value)} />
              <TextField label="Title (Hindi)" value={item.title_hi} onChange={(value) => update(index, "title_hi", value)} />
              <TextField label="Summary (English)" value={item.summary} onChange={(value) => update(index, "summary", value)} multiline />
              <TextField label="Summary (Hindi)" value={item.summary_hi} onChange={(value) => update(index, "summary_hi", value)} multiline />
              <ImageUploader label="Desktop banner" hero multiple={false} value={item.banner_desktop || ""} onChange={(url) => update(index, "banner_desktop", url)} onBusyChange={onUploadBusyChange} />
              <ImageUploader label="Mobile banner" hero multiple={false} value={item.banner_mobile || ""} onChange={(url) => update(index, "banner_mobile", url)} onBusyChange={onUploadBusyChange} />
              <TextField label="Banner alt text (English)" value={item.banner_alt} onChange={(value) => update(index, "banner_alt", value)} />
              <TextField label="Banner alt text (Hindi)" value={item.banner_alt_hi} onChange={(value) => update(index, "banner_alt_hi", value)} />
              <TextField label="Full details (English)" value={item.body} onChange={(value) => update(index, "body", value)} multiline hint="Separate paragraphs with a blank line." />
              <TextField label="Full details (Hindi)" value={item.body_hi} onChange={(value) => update(index, "body_hi", value)} multiline />
              {item.kind === "offer" && (
                <div>
                  <label className={ADMIN_LABEL}>Offer valid until (optional)</label>
                  <input type="date" className={ADMIN_INPUT} value={item.valid_until || ""} onChange={(event) => update(index, "valid_until", event.target.value)} />
                </div>
              )}
            </div>

            <div className="space-y-4">
              <h4 className="font-semibold text-gold">Extra sections</h4>
              {(Array.isArray(item.sections) ? item.sections : []).map((section, sectionIndex) => (
                <div key={sectionIndex} className="space-y-4 rounded-xl border border-gold/15 p-4">
                  <div className="flex justify-between gap-3">
                    <span className="text-sm font-semibold text-gold">Section {sectionIndex + 1}</span>
                    <button type="button" className="text-sm text-marigold hover:underline" onClick={() => removeSection(index, sectionIndex)}>Remove section</button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label="Heading (English)" value={section.heading} onChange={(value) => updateSection(index, sectionIndex, "heading", value)} />
                    <TextField label="Heading (Hindi)" value={section.heading_hi} onChange={(value) => updateSection(index, sectionIndex, "heading_hi", value)} />
                    <TextField label="Details (English)" value={section.body} onChange={(value) => updateSection(index, sectionIndex, "body", value)} multiline />
                    <TextField label="Details (Hindi)" value={section.body_hi} onChange={(value) => updateSection(index, sectionIndex, "body_hi", value)} multiline />
                    <ImageUploader label="Section image" multiple={false} value={section.image || ""} onChange={(url) => updateSection(index, sectionIndex, "image", url)} onBusyChange={onUploadBusyChange} />
                    <TextField label="Image alt text (English)" value={section.image_alt} onChange={(value) => updateSection(index, sectionIndex, "image_alt", value)} />
                    <TextField label="Image alt text (Hindi)" value={section.image_alt_hi} onChange={(value) => updateSection(index, sectionIndex, "image_alt_hi", value)} />
                  </div>
                </div>
              ))}
              <button type="button" className="rounded-full border border-gold/30 px-4 py-2 text-sm font-semibold text-gold hover:bg-gold/10" onClick={() => addSection(index)}>+ Add section</button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Button text (English)" value={item.cta_label} onChange={(value) => update(index, "cta_label", value)} />
              <TextField label="Button text (Hindi)" value={item.cta_label_hi} onChange={(value) => update(index, "cta_label_hi", value)} />
              <TextField label="Button link" value={item.cta_href} onChange={(value) => update(index, "cta_href", value)} hint="Internal path such as /contact, or https:// link." />
              <TextField label="SEO title (English)" value={item.meta_title} onChange={(value) => update(index, "meta_title", value)} />
              <TextField label="SEO title (Hindi)" value={item.meta_title_hi} onChange={(value) => update(index, "meta_title_hi", value)} />
              <TextField label="SEO description (English)" value={item.meta_description} onChange={(value) => update(index, "meta_description", value)} multiline />
              <TextField label="SEO description (Hindi)" value={item.meta_description_hi} onChange={(value) => update(index, "meta_description_hi", value)} multiline />
            </div>
          </div>
        );
      })}

      <button type="button" className="rounded-full border border-gold/30 px-5 py-2 text-sm font-semibold text-gold hover:bg-gold/10" onClick={() => onChange("entries", (current) => [...(Array.isArray(current) ? current : []), newPage()])}>
        + Create new page
      </button>
    </section>
  );
}
