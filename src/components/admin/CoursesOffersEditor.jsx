"use client";

import Link from "next/link";
import { ADMIN_INPUT, ADMIN_LABEL } from "@/lib/admin/formClasses";
import { OFFER_SLUG_PATTERN } from "@/lib/course-offers";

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

export default function CoursesOffersEditor({ page, onChange }) {
  const offers = Array.isArray(page.offers) ? page.offers : [];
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
        <h2 className="text-lg font-semibold text-gold">Offer detail pages</h2>
        <p className="admin-muted text-sm">
          Create an offer detail page, publish it, then select it as the hero banner&apos;s destination. The three hero images above can be published independently.
        </p>
      </div>

      <div>
        <label className={ADMIN_LABEL}>Banner click destination (optional)</label>
        <select
          value={page.hero_offer_slug || ""}
          onChange={(event) => onChange("hero_offer_slug", event.target.value)}
          className={ADMIN_INPUT}
        >
          <option value="">Show banner without an offer link</option>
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
              <button type="button" onClick={() => removeOffer(index)} className="text-marigold hover:underline">Remove</button>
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
        </div>
      ))}
      <button type="button" onClick={addOffer} className="rounded-full border border-gold/30 px-5 py-2 text-sm font-semibold text-gold hover:bg-gold/10">
        + Add new offer
      </button>
    </section>
  );
}
