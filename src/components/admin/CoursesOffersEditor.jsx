"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ADMIN_INPUT, ADMIN_LABEL } from "@/lib/admin/formClasses";
import { OFFER_SLUG_PATTERN } from "@/lib/course-offers";

const BANNER_SIZES = {
  desktop: { label: "Laptop / desktop banner", width: 1920, height: 650 },
  tablet: { label: "Tablet banner", width: 1200, height: 700 },
  mobile: { label: "Mobile banner", width: 750, height: 900 },
};

function BannerUpload({ value, onChange, device, onBusyChange }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const size = BANNER_SIZES[device];

  async function upload(file) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
      setMessage("JPG, PNG, WebP or AVIF image चुनें.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setMessage("Image 15 MB से छोटी रखें.");
      return;
    }
    setBusy(true);
    onBusyChange(1);
    setMessage("");
    try {
      let dimensions = "";
      let smallerThanRecommended = false;
      if (typeof createImageBitmap === "function") {
        try {
          const bitmap = await createImageBitmap(file);
          dimensions = `${bitmap.width} × ${bitmap.height} px`;
          smallerThanRecommended = bitmap.width < size.width || bitmap.height < size.height;
          bitmap.close();
        } catch {
          // The server will still validate and store supported image formats.
        }
      }
      const form = new FormData();
      form.append("file", file);
      form.append("alt_en", `Institute offer ${device} banner`);
      const response = await fetch("/api/admin/upload", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || "Upload failed.");
      onChange(result.url);
      setMessage(dimensions
        ? `Uploaded: ${dimensions}${smallerThanRecommended ? " · Smaller than recommended; it may look soft on this device." : ""}`
        : "Uploaded.");
    } catch (error) {
      setMessage(error.message || "Upload failed.");
    } finally {
      setBusy(false);
      onBusyChange(-1);
    }
  }

  return (
    <div className="rounded-xl border border-gold/20 p-3">
      <label className={ADMIN_LABEL}>{size.label}</label>
      <p className="admin-muted mb-2 text-xs">
        Recommended {size.width} × {size.height} px · JPG, PNG, WebP or AVIF · max 15 MB
      </p>
      {value ? (
        <div className="mb-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={`${device} banner preview`} className="max-h-44 w-full rounded-lg bg-black/10 object-contain" />
        </div>
      ) : null}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        disabled={busy}
        onChange={(event) => {
          upload(event.target.files?.[0]);
          event.target.value = "";
        }}
        className="block w-full text-xs admin-muted file:mr-3 file:rounded-full file:border-0 file:bg-gold/20 file:px-3 file:py-2 file:text-gold"
      />
      {value ? (
        <button type="button" onClick={() => onChange("")} className="mt-2 text-xs text-marigold hover:underline">
          Remove banner
        </button>
      ) : null}
      {busy ? <p className="mt-2 text-xs text-gold">Uploading…</p> : null}
      {message ? <p className="mt-2 text-xs admin-muted" role="status">{message}</p> : null}
    </div>
  );
}

function OfferField({ label, value, onChange, type = "text", rows = 4, hint }) {
  return (
    <div>
      <label className={ADMIN_LABEL}>{label}</label>
      {hint ? <p className="admin-muted mb-1 text-xs">{hint}</p> : null}
      {type === "textarea" ? (
        <textarea rows={rows} value={value || ""} onChange={(event) => onChange(event.target.value)} className={ADMIN_INPUT} />
      ) : (
        <input type={type} value={value || ""} onChange={(event) => onChange(event.target.value)} className={ADMIN_INPUT} />
      )}
    </div>
  );
}

export default function CoursesOffersEditor({ page, onChange, onBannerBusyChange }) {
  const offers = Array.isArray(page.offers) ? page.offers : [];
  const [uploadingCount, setUploadingCount] = useState(0);

  useEffect(() => {
    onBannerBusyChange?.(uploadingCount > 0);
    return () => onBannerBusyChange?.(false);
  }, [uploadingCount, onBannerBusyChange]);

  const changeBusyCount = (delta) => setUploadingCount((count) => Math.max(0, count + delta));
  const update = (index, key, value) =>
    onChange("offers", (current) =>
      (Array.isArray(current) ? current : []).map((offer, i) =>
        i === index ? { ...offer, [key]: value } : offer
      )
    );

  const addOffer = () => {
    onChange("offers", (current) => [
      ...(Array.isArray(current) ? current : []),
      {
        slug: "",
        status: "draft",
        title: "",
        title_hi: "",
        summary: "",
        summary_hi: "",
        body: "",
        body_hi: "",
        benefits: "",
        benefits_hi: "",
        terms: "",
        terms_hi: "",
        valid_until: "",
        cta_label: "Enquire about this offer",
        cta_label_hi: "इस ऑफ़र के बारे में पूछें",
        cta_href: "/contact",
        banner_desktop: "",
        banner_tablet: "",
        banner_mobile: "",
      },
    ]);
  };

  const removeOffer = (index) => {
    const removed = offers[index];
    onChange("offers", (current) => (Array.isArray(current) ? current : []).filter((_, i) => i !== index));
    if (page.hero_offer_slug === removed.slug) onChange("hero_offer_slug", "");
  };

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gold">Institute hero banner &amp; offer pages</h2>
        <p className="admin-muted text-sm">
          Create an offer, upload its three device banners, publish it, then select it for the institute hero. Clicking the banner opens that offer&apos;s detail page.
        </p>
      </div>

      <div>
        <label className={ADMIN_LABEL}>Offer shown in institute hero</label>
        <select
          value={page.hero_offer_slug || ""}
          onChange={(event) => onChange("hero_offer_slug", event.target.value)}
          className={ADMIN_INPUT}
        >
          <option value="">No offer banner</option>
          {offers.filter((offer) => offer.status === "published" && OFFER_SLUG_PATTERN.test(offer.slug || "")).map((offer) => (
            <option key={offer.slug} value={offer.slug}>{offer.title || offer.slug}</option>
          ))}
        </select>
      </div>

      {offers.map((offer, index) => (
        <div key={index} className="rounded-2xl border border-gold/20 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold text-gold">Offer #{index + 1}{offer.title ? ` · ${offer.title}` : ""}</h3>
            <div className="flex gap-4 text-sm">
              {OFFER_SLUG_PATTERN.test(offer.slug || "") && offer.status === "published" ? (
                <Link href={`/courses/offers/${offer.slug}`} target="_blank" className="text-gold hover:underline">View page ↗</Link>
              ) : null}
              <button type="button" disabled={uploadingCount > 0} onClick={() => removeOffer(index)} className="text-marigold hover:underline disabled:opacity-40">Remove</button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <OfferField label="URL slug" value={offer.slug} onChange={(value) => update(index, "slug", value)} hint="lowercase letters, numbers and hyphens (example: festive-admission-offer)" />
            <div>
              <label className={ADMIN_LABEL}>Status</label>
              <select value={offer.status || "draft"} onChange={(event) => update(index, "status", event.target.value)} className={ADMIN_INPUT}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </div>
            <OfferField label="Offer title (English)" value={offer.title} onChange={(value) => update(index, "title", value)} />
            <OfferField label="Offer title (Hindi)" value={offer.title_hi} onChange={(value) => update(index, "title_hi", value)} />
            <OfferField label="Short summary (English)" type="textarea" rows={2} value={offer.summary} onChange={(value) => update(index, "summary", value)} />
            <OfferField label="Short summary (Hindi)" type="textarea" rows={2} value={offer.summary_hi} onChange={(value) => update(index, "summary_hi", value)} />
            <OfferField label="Full details (English)" type="textarea" value={offer.body} onChange={(value) => update(index, "body", value)} hint="Use blank lines to separate paragraphs." />
            <OfferField label="Full details (Hindi)" type="textarea" value={offer.body_hi} onChange={(value) => update(index, "body_hi", value)} />
            <OfferField label="Benefits (English)" type="textarea" value={offer.benefits} onChange={(value) => update(index, "benefits", value)} hint="One benefit per line." />
            <OfferField label="Benefits (Hindi)" type="textarea" value={offer.benefits_hi} onChange={(value) => update(index, "benefits_hi", value)} />
            <OfferField label="Terms (English)" type="textarea" value={offer.terms} onChange={(value) => update(index, "terms", value)} hint="One condition per line." />
            <OfferField label="Terms (Hindi)" type="textarea" value={offer.terms_hi} onChange={(value) => update(index, "terms_hi", value)} />
            <OfferField label="Valid until" type="date" value={offer.valid_until} onChange={(value) => update(index, "valid_until", value)} />
            <OfferField label="Button link" value={offer.cta_href} onChange={(value) => update(index, "cta_href", value)} hint="Internal path such as /contact, or https:// link." />
            <OfferField label="Button text (English)" value={offer.cta_label} onChange={(value) => update(index, "cta_label", value)} />
            <OfferField label="Button text (Hindi)" value={offer.cta_label_hi} onChange={(value) => update(index, "cta_label_hi", value)} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {Object.keys(BANNER_SIZES).map((device) => (
              <BannerUpload
                key={device}
                device={device}
                value={offer[`banner_${device}`] || ""}
                onChange={(url) => update(index, `banner_${device}`, url)}
                onBusyChange={changeBusyCount}
              />
            ))}
          </div>
        </div>
      ))}
      <button type="button" onClick={addOffer} className="rounded-full border border-gold/30 px-5 py-2 text-sm font-semibold text-gold hover:bg-gold/10">
        + Add new offer
      </button>
    </section>
  );
}
