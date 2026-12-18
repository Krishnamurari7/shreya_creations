"use client";

import { BTN_PRIMARY, GLASS } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import RepeaterField from "@/components/admin/RepeaterField";
import ImageUploader from "@/components/admin/ImageUploader";
import CoursesOffersEditor from "@/components/admin/CoursesOffersEditor";
import CustomPagesEditor from "@/components/admin/CustomPagesEditor";
import BoutiqueHeroBannerEditor from "@/components/admin/BoutiqueHeroBannerEditor";
import { OFFER_SLUG_PATTERN } from "@/lib/course-offers";
import { CUSTOM_PAGE_SLUG_PATTERN } from "@/lib/custom-pages";
import { boutiqueNavForEditor } from "@/components/admin/BoutiqueNavEditor";
import {
  BilingualField,
  BilingualTextarea,
  SectionHeading,
  HeaderWithHighlight,
  HeaderSimple,
  CtaEditor,
  HomeTab,
  BoutiquePageEditor,
  NriPageEditor,
} from "@/components/admin/PageEditorForm";
import {
  PAGE_DEFAULTS,
  DEFAULT_PILLARS,
  PAGE_EDITOR_KEYS,
} from "@/lib/cms/defaults";
import {
  mergeJourneyCardsForEditor,
  mergeHeroServiceCardsForEditor,
  mergeAboutJourneyForEditor,
  categoryCardsForEditor,
  categoryCardsFromEditor,
} from "@/lib/cms";
import { ABOUT_JOURNEY_FIELDS } from "@/lib/cms/home-blocks";
import { ADMIN_INPUT, ADMIN_LABEL } from "@/lib/admin/formClasses";
import { BOUTIQUE_SERVICES } from "@/lib/boutique-services";

const TABS = [
  { id: "home", label: "Home" },
  { id: "about", label: "About" },
  { id: "contact", label: "Contact" },
  { id: "shop", label: "Boutique (All)" },
  ...BOUTIQUE_SERVICES.map((s) => ({
    id: s.cmsKey,
    label: s.navLabel,
    path: s.href,
  })),
  { id: "courses", label: "Courses" },
  { id: "customPages", label: "Custom Pages" },
  { id: "portfolio", label: "Portfolio" },
  { id: "lookbook", label: "Blog" },
  { id: "nri", label: "NRI Clients" },
  { id: "faq", label: "FAQ" },
  { id: "ladiesTailor", label: "Ladies Tailor" },
  { id: "boutiqueBoringRoad", label: "Boutique Boring Road" },
];

const COURSE_HERO_BANNERS = [
  { key: "hero_banner_mobile", label: "Mobile", width: 750, height: 900, screens: "up to 639px" },
  { key: "hero_banner_tablet", label: "Tablet", width: 1280, height: 720, screens: "640–1023px" },
  { key: "hero_banner_desktop", label: "Laptop / desktop", width: 1920, height: 900, screens: "1024px and wider" },
];

function emptyPages() {
  const pages = {};
  for (const key of PAGE_EDITOR_KEYS) {
    pages[key] = structuredClone(PAGE_DEFAULTS[key]);
  }
  pages.home.hero_service_cards = mergeHeroServiceCardsForEditor(pages.home.hero_service_cards);
  pages.home.category_cards = categoryCardsForEditor(pages.home.category_cards);
  pages.about.journey_steps = mergeAboutJourneyForEditor(pages.about.journey_steps);
  return pages;
}

function normalizeAcademyPerks(perks, perksHi) {
  if (!Array.isArray(perks) || !perks.length) return PAGE_DEFAULTS.home.academy_perks;
  if (typeof perks[0] === "object" && perks[0]?.text) return perks;
  return perks.map((text, i) => ({
    text: typeof text === "string" ? text : "",
    text_hi: Array.isArray(perksHi) ? perksHi[i] || "" : "",
  }));
}

export default function PagesAdmin() {
  const configured = isSupabaseConfigured();
  const [tab, setTab] = useState("home");
  const [pages, setPages] = useState(emptyPages);
  const [pillars, setPillars] = useState(DEFAULT_PILLARS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [customUploads, setCustomUploads] = useState(0);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      if (!configured) {
        setLoading(false);
        return;
      }
      const supabase = createClient();
      const { data } = await supabase.from("settings").select("pages, about_pillars").eq("id", 1).single();
      if (data) {
        const base = emptyPages();
        for (const key of PAGE_EDITOR_KEYS) {
          const pageFromDb = data.pages && typeof data.pages === "object" ? data.pages[key] : null;
          base[key] = {
            ...structuredClone(PAGE_DEFAULTS[key]),
            ...(pageFromDb && typeof pageFromDb === "object" ? pageFromDb : {}),
          };
          if (key === "home") {
            const videoSlides = Array.isArray(base[key].hero_bridal_slides)
              ? base[key].hero_bridal_slides.filter((slide) => slide?.video_url || slide?.videoUrl)
              : [];
            base[key].hero_bridal_slides = videoSlides.length
              ? videoSlides
              : structuredClone(PAGE_DEFAULTS.home.hero_bridal_slides);
            base[key].academy_perks = normalizeAcademyPerks(
              base[key].academy_perks,
              base[key].academy_perks_hi,
            );
            base[key].journey_cards = mergeJourneyCardsForEditor(base[key].journey_cards);
            base[key].hero_service_cards = mergeHeroServiceCardsForEditor(base[key].hero_service_cards);
            base[key].category_cards = categoryCardsForEditor(base[key].category_cards);
          }
          if (key === "about") {
            base[key].journey_steps = mergeAboutJourneyForEditor(base[key].journey_steps);
          }
          if (key === "shop") {
            base[key].boutique_nav = boutiqueNavForEditor(base[key].boutique_nav);
          }
          if (key === "nri") {
            const legacyTitle = "NRI Boutique, Custom Stitching & Fashion Designing Services from Patna";
            const hindiTitle = PAGE_DEFAULTS.nri.header_title_hi;
            if (!base[key].header_title_hi || base[key].header_title_hi === legacyTitle) {
              base[key].header_title_hi = hindiTitle;
            }
          }
          if (BOUTIQUE_SERVICES.some((s) => s.cmsKey === key)) {
            const def = PAGE_DEFAULTS[key] || {};
            const listKeys = [
              "landing_usps",
              "landing_designs",
              "landing_services",
              "landing_prices",
              "landing_type_options",
              "landing_measure_options",
              "landing_process",
              "landing_faqs",
              "landing_popular_searches",
            ];
            for (const listKey of listKeys) {
              if (!Array.isArray(base[key][listKey]) || base[key][listKey].length === 0) {
                base[key][listKey] = structuredClone(def[listKey] || []);
              }
            }
            if (!base[key].hero_image && def.hero_image) {
              base[key].hero_image = def.hero_image;
            }
          }
        }
        setPages(base);
        if (Array.isArray(data.about_pillars) && data.about_pillars.length) {
          setPillars(data.about_pillars);
        }
      }
      setLoading(false);
    })();
  }, [configured]);

  const patchPage = (slug, key, value) => {
    setPages((prev) => ({
      ...prev,
      [slug]: {
        ...prev[slug],
        [key]: typeof value === "function" ? value(prev[slug]?.[key]) : value,
      },
    }));
  };

  const save = async () => {
    if (customUploads > 0) {
      setMsg("Wait for image uploads to finish before saving.");
      return;
    }
    setSaving(true);
    setMsg("");
    const supabase = createClient();
    const { data: session } = await supabase.auth.getSession();
    if (!session.session) {
      setMsg("Session expired. Log in again at /admin/login.");
      setSaving(false);
      return;
    }
    const payload = structuredClone(pages);
    if (payload.home) {
      payload.home.category_cards = categoryCardsFromEditor(payload.home.category_cards);
      const slides = payload.home.hero_bridal_slides || [];
      if (!slides.length || slides.some((slide) => !String(slide.video_url || slide.videoUrl || "").trim())) {
        setMsg("Add at least one hero slide and a desktop video for every slide.");
        setSaving(false);
        return;
      }
      if ((payload.home.hero_bridal_ctas || []).some((cta) => !String(cta.label || "").trim() || !/^(\/(?!\/)|https?:\/\/)/i.test(String(cta.href || "").trim()))) {
        setMsg("Each hero button needs English text and a valid internal path or web link.");
        setSaving(false);
        return;
      }
    }
    const offers = Array.isArray(payload.courses?.offers) ? payload.courses.offers : [];
    const offerSlugs = new Set();
    for (const offer of offers) {
      offer.slug = String(offer.slug || "").trim();
      offer.title = String(offer.title || "").trim();
      offer.status = offer.status === "published" ? "published" : "draft";
      if (offer.slug && !OFFER_SLUG_PATTERN.test(offer.slug)) {
        setMsg(`Invalid offer slug: ${offer.slug}. Use lowercase letters, numbers and hyphens.`);
        setSaving(false);
        return;
      }
      if (offer.slug && offerSlugs.has(offer.slug)) {
        setMsg(`Duplicate offer slug: ${offer.slug}`);
        setSaving(false);
        return;
      }
      if (offer.slug) offerSlugs.add(offer.slug);
      if (offer.status === "published" && (!offer.slug || !offer.title || !String(offer.body || offer.summary || "").trim())) {
        setMsg("A published offer needs a URL slug, English title and details or summary.");
        setSaving(false);
        return;
      }
      const href = String(offer.cta_href || "/contact").trim();
      if (!/^(https?:\/\/[^\s]+|\/(?!\/)[^\s]*)$/i.test(href)) {
        setMsg(`Offer ${offer.title || offer.slug || ""} needs a valid internal path or web link.`);
        setSaving(false);
        return;
      }
    }
    const heroOfferSlug = String(payload.courses?.hero_offer_slug || "").trim();
    if (heroOfferSlug) {
      const heroOffer = offers.find((offer) => offer.slug === heroOfferSlug && offer.status === "published");
      if (!heroOffer) {
        setMsg("Select a published offer for the institute hero.");
        setSaving(false);
        return;
      }
    }
    for (const key of ["hero_banner_href", "hero_cta_primary_href", "hero_cta_secondary_href"]) {
      const href = String(payload.courses?.[key] || "").trim();
      if (href && !/^(#[a-z0-9_-]+|\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/i.test(href)) {
        setMsg("Hero links must be a page anchor, internal path, or https:// web link.");
        setSaving(false);
        return;
      }
    }
    const customPages = Array.isArray(payload.customPages?.entries) ? payload.customPages.entries : [];
    const customSlugs = new Set();
    for (const customPage of customPages) {
      customPage.slug = String(customPage.slug || "").trim();
      customPage.title = String(customPage.title || "").trim();
      customPage.status = customPage.status === "published" ? "published" : "draft";
      customPage.kind = customPage.kind === "page" ? "page" : "offer";
      if (customPage.slug && !CUSTOM_PAGE_SLUG_PATTERN.test(customPage.slug)) {
        setMsg(`Invalid custom page slug: ${customPage.slug}. Use lowercase letters, numbers and hyphens.`);
        setSaving(false);
        return;
      }
      if (customPage.slug && customSlugs.has(customPage.slug)) {
        setMsg(`Duplicate custom page slug: ${customPage.slug}`);
        setSaving(false);
        return;
      }
      if (customPage.slug) customSlugs.add(customPage.slug);
      if (customPage.status === "published") {
        const hasDetails = String(customPage.body || customPage.summary || "").trim() ||
          (Array.isArray(customPage.sections) && customPage.sections.some((section) => String(section.body || "").trim()));
        if (!customPage.slug || !customPage.title || !hasDetails) {
          setMsg("A published custom page needs a URL slug, English title and details.");
          setSaving(false);
          return;
        }
        if (customPage.show_on_home && !(customPage.banner_desktop || customPage.banner_mobile)) {
          setMsg(`Add a banner image before showing ${customPage.title} on the homepage.`);
          setSaving(false);
          return;
        }
      }
      const href = String(customPage.cta_href || "/contact").trim();
      if (!/^(https:\/\/[^\s]+|\/(?!\/)[^\s]*)$/i.test(href)) {
        setMsg(`Custom page ${customPage.title || customPage.slug || ""} needs a valid internal path or https:// button link.`);
        setSaving(false);
        return;
      }
    }
    const boutiqueNav = payload.shop?.boutique_nav || [];
    if (!boutiqueNav.length) {
      setMsg("Add at least one boutique menu category before saving.");
      setSaving(false);
      return;
    }
    const seenDestinations = new Set();
    for (const item of boutiqueNav) {
      item.href = String(item.href || "").trim();
      item.nav_label = String(item.nav_label || "").trim();
      item.nav_label_hi = String(item.nav_label_hi || "").trim();
      item.nav_desc = String(item.nav_desc || "").trim();
      item.nav_desc_hi = String(item.nav_desc_hi || "").trim();
      if (item.href.startsWith("/shop?category=")) {
        const categoryName = new URLSearchParams(item.href.slice("/shop?".length)).get("category")?.trim();
        if (!categoryName) {
          setMsg("Enter a product category after /shop?category=.");
          setSaving(false);
          return;
        }
        item.href = `/shop?category=${encodeURIComponent(categoryName)}`;
      }
      if (!item.nav_label || !item.href.startsWith("/") || item.href.startsWith("//") || /\s/.test(item.href)) {
        setMsg("Each boutique category needs an English name and a valid internal destination path.");
        setSaving(false);
        return;
      }
      if (seenDestinations.has(item.href)) {
        setMsg(`Duplicate boutique category destination: ${item.href}`);
        setSaving(false);
        return;
      }
      seenDestinations.add(item.href);
    }
    const { data: latest, error: readError } = await supabase.from("settings").select("pages").eq("id", 1).single();
    if (readError) {
      setMsg(readError.message);
      setSaving(false);
      return;
    }
    payload.ctaBoxes = latest.pages?.ctaBoxes || { entries: [] };
    const mergedPages = { ...(latest.pages && typeof latest.pages === "object" && !Array.isArray(latest.pages) ? latest.pages : {}), ...payload };
    const { error } = await supabase.from("settings").upsert({
      id: 1,
      pages: mergedPages,
      about_pillars: pillars,
      updated_at: new Date().toISOString(),
    });
    let refreshed = true;
    if (!error) {
      const { revalidateSiteContent } = await import("@/lib/admin/revalidate");
      const offerPaths = [
        ...offers.map((offer) => offer.slug),
        ...(Array.isArray(latest.pages?.courses?.offers) ? latest.pages.courses.offers : []).map((offer) => offer.slug),
      ].filter(Boolean).flatMap((slug) => [`/courses/offers/${slug}`, `/hi/courses/offers/${slug}`]);
      const customPaths = [
        ...customPages.map((entry) => entry.slug),
        ...(Array.isArray(latest.pages?.customPages?.entries) ? latest.pages.customPages.entries : []).map((entry) => entry.slug),
      ].filter(Boolean).flatMap((slug) => [`/pages/${slug}`, `/hi/pages/${slug}`]);
      refreshed = await revalidateSiteContent(["/shop", "/ladies-tailor-patna", "/boutique-boring-road", "/sitemap.xml", ...offerPaths, ...customPaths]);
    }
    setMsg(error ? error.message : refreshed ? "Saved! All page copy is live on the site." : "Saved, but the public cache could not refresh. Retry the save if the change is delayed.");
    setSaving(false);
  };

  if (!configured) {
    return (
      <div>
        <AdminPageHeader title="Page editor" />
        <div className={cn(GLASS, "rounded-2xl", "p-5", "text-marigold", "border", "border-marigold/30", "text-sm")}>Connect Supabase to edit pages.</div>
      </div>
    );
  }

  if (loading) return <p className="admin-muted">Loading…</p>;

  const page = pages[tab] || {};
  const onChange = (k, v) => patchPage(tab, k, v);

  return (
    <div>
        <AdminPageHeader
        title="Page editor"
        subtitle="Edit existing pages or create new offer and information pages with banners — English & Hindi."
      />

      <div className="admin-tabs" role="tablist" aria-label="Page sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`admin-tab ${tab === t.id ? "is-active" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p className="admin-muted mb-4">
        To edit the full “Visit Our Studio” boxes, open <a href="/admin/cta-boxes" className="text-gold hover:underline">CTA Boxes</a>.
      </p>

      <div className={cn(GLASS, "admin-form-card", "admin-form-card--wide", "space-y-5")}>
        {tab === "home" && <HomeTab home={pages.home} patchPage={patchPage} />}
        {tab === "customPages" && <CustomPagesEditor page={page} onChange={onChange} onUploadBusyChange={(busy) => setCustomUploads((count) => Math.max(0, count + (busy ? 1 : -1)))} />}

        {tab === "about" && (
          <>
            <HeaderSimple page={page} onChange={onChange} />
            <p className="admin-muted">Leave subtitle empty to use site tagline from Settings.</p>
            <SectionHeading>Hero block</SectionHeading>
            <BilingualField label="Headline (before highlight)" enKey="hero_title_before" hiKey="hero_title_before_hi" values={page} onChange={onChange} />
            <BilingualField label="Headline highlight" enKey="hero_title_highlight" hiKey="hero_title_highlight_hi" values={page} onChange={onChange} />
            <div>
              <label className={ADMIN_LABEL}>Hero image</label>
              <ImageUploader label="Hero image" multiple={false} value={page.hero_image || ""} onChange={(url) => onChange("hero_image", url)} />
            </div>
            <SectionHeading>Section titles</SectionHeading>
            <BilingualField label="Pillars section title" enKey="pillars_title" hiKey="pillars_title_hi" values={page} onChange={onChange} />
            <BilingualField label="Trust section title" enKey="trust_title" hiKey="trust_title_hi" values={page} onChange={onChange} />
            <SectionHeading>Leadership team</SectionHeading>
            <BilingualField label="Team section title" enKey="team_title" hiKey="team_title_hi" values={page} onChange={onChange} />
            <RepeaterField
              label="Team members"
              items={page.team_members || []}
              onChange={(v) => onChange("team_members", v)}
              addLabel="Add team member"
              fields={[
                { key: "name", label: "Name (EN)" },
                { key: "name_hi", label: "Name (HI)" },
                { key: "role", label: "Role (EN)", wide: true },
                { key: "role_hi", label: "Role (HI)", wide: true },
              ]}
            />
            <RepeaterField
              label="About pillars"
              items={pillars}
              onChange={setPillars}
              addLabel="Add pillar"
              fields={[
                { key: "emoji", label: "Emoji", default: "✦" },
                { key: "title", label: "Title (EN)" },
                { key: "title_hi", label: "Title (HI)" },
                { key: "desc", label: "Description (EN)", type: "textarea", wide: true },
                { key: "desc_hi", label: "Description (HI)", type: "textarea", wide: true },
              ]}
            />
            <SectionHeading>Our Journey timeline</SectionHeading>
            <BilingualField label="Section label" enKey="journey_title" hiKey="journey_title_hi" values={page} onChange={onChange} />
            <RepeaterField
              label="Journey steps"
              items={page.journey_steps || []}
              onChange={(v) => onChange("journey_steps", v)}
              addLabel="Add step"
              fields={ABOUT_JOURNEY_FIELDS}
            />
            <p className="admin-muted">
              Year values auto-fill from Settings (founding year, students, courses count, express hours) based on the step&apos;s stat key.
            </p>
            <CtaEditor page={page} onChange={onChange} showWaMessage />
          </>
        )}

        {tab === "contact" && (
          <>
            <HeaderWithHighlight page={page} onChange={onChange} />
            <p className="admin-muted">Map embed URL is in Site content.</p>
            <CtaEditor page={page} onChange={onChange} showWaMessage />
          </>
        )}

        {tab === "shop" && <BoutiquePageEditor page={page} onChange={onChange} publicPath="/shop" variant="shop" onBannerBusyChange={setBannerUploading} />}

        {BOUTIQUE_SERVICES.some((s) => s.cmsKey === tab) && (
          <BoutiquePageEditor
            page={page}
            onChange={onChange}
            publicPath={BOUTIQUE_SERVICES.find((s) => s.cmsKey === tab)?.href || "/shop"}
            variant="service"
            onBannerBusyChange={setBannerUploading}
          />
        )}

        {tab === "courses" && (
          <>
            <SectionHeading>Hero banners by screen size</SectionHeading>
            <BoutiqueHeroBannerEditor
              page={page}
              onChange={onChange}
              onBusyChange={setBannerUploading}
              banners={COURSE_HERO_BANNERS}
            />
            <div>
              <ImageUploader label="Fallback hero image" multiple={false} value={page.hero_image || ""} onChange={(url) => onChange("hero_image", url)} />
            </div>
            <SectionHeading>Hero banner link &amp; buttons</SectionHeading>
            <p className="admin-muted">
              Banner link खाली होने पर selected published offer खुलेगा; offer select नहीं है तो banner इसी page के course list तक जाएगा.
            </p>
            <div>
              <label className={ADMIN_LABEL}>Banner click link (optional)</label>
              <input
                value={page.hero_banner_href || ""}
                onChange={(event) => onChange("hero_banner_href", event.target.value)}
                placeholder="#courses-list or /courses/offers/your-offer"
                className={ADMIN_INPUT}
              />
            </div>
            <BilingualField label="Primary button" enKey="hero_cta_primary_label" hiKey="hero_cta_primary_label_hi" values={page} onChange={onChange} />
            <div>
              <label className={ADMIN_LABEL}>Primary button link</label>
              <input value={page.hero_cta_primary_href || ""} onChange={(event) => onChange("hero_cta_primary_href", event.target.value)} placeholder="#courses-list" className={ADMIN_INPUT} />
            </div>
            <BilingualField label="Secondary button" enKey="hero_cta_secondary_label" hiKey="hero_cta_secondary_label_hi" values={page} onChange={onChange} />
            <div>
              <label className={ADMIN_LABEL}>Secondary button link</label>
              <input value={page.hero_cta_secondary_href || ""} onChange={(event) => onChange("hero_cta_secondary_href", event.target.value)} placeholder="/contact" className={ADMIN_INPUT} />
            </div>
            <CoursesOffersEditor page={page} onChange={onChange} />
            <CtaEditor page={page} onChange={onChange} showWaMessage />
          </>
        )}

        {tab === "portfolio" && (
          <>
            <HeaderSimple page={page} onChange={onChange} />
            <SectionHeading>Trust section</SectionHeading>
            <BilingualField label="Eyebrow" enKey="trust_eyebrow" hiKey="trust_eyebrow_hi" values={page} onChange={onChange} />
            <BilingualField label="Title" enKey="trust_title" hiKey="trust_title_hi" values={page} onChange={onChange} />
            <SectionHeading>Craft highlights</SectionHeading>
            <BilingualField label="Eyebrow" enKey="craft_eyebrow" hiKey="craft_eyebrow_hi" values={page} onChange={onChange} />
            <BilingualField label="Title" enKey="craft_title" hiKey="craft_title_hi" values={page} onChange={onChange} />
            <BilingualTextarea label="Subtitle" enKey="craft_subtitle" hiKey="craft_subtitle_hi" values={page} onChange={onChange} />
            <RepeaterField
              label="Highlight cards"
              items={page.craft_highlights || []}
              onChange={(v) => onChange("craft_highlights", v)}
              addLabel="Add highlight"
              fields={FEATURE_FIELDS}
            />
            <CtaEditor page={page} onChange={onChange} showHighlight showWaMessage />
          </>
        )}

        {tab === "lookbook" && (
          <>
            <HeaderWithHighlight page={page} onChange={onChange} />
            <SectionHeading>Listing SEO</SectionHeading>
            <p className="admin-muted">
              Controls the <code>/blog</code> listing page title, description and social image. Per-post SEO is in{" "}
              <a href="/admin/lookbook" className="text-gold hover:underline">
                Blog admin
              </a>
              .
            </p>
            <div>
              <label className={ADMIN_LABEL}>Meta title</label>
              <input
                value={page.meta_title || ""}
                onChange={(e) => onChange("meta_title", e.target.value)}
                className={ADMIN_INPUT}
                placeholder="Boutique & Fashion Designing Blog Patna | Shreya Creation"
              />
            </div>
            <div>
              <label className={ADMIN_LABEL}>Meta description</label>
              <textarea
                rows={3}
                value={page.meta_description || ""}
                onChange={(e) => onChange("meta_description", e.target.value)}
                className={ADMIN_INPUT}
                placeholder="Explore boutique fashion, tailoring tips, designer blouse ideas…"
              />
            </div>
            <div>
              <label className={ADMIN_LABEL}>OG / social image</label>
              <ImageUploader label="OG / social image" multiple={false} value={page.og_image || ""} onChange={(url) => onChange("og_image", url)} />
            </div>
            <BilingualTextarea
              label="SEO intro paragraph"
              enKey="seo_intro"
              hiKey="seo_intro_hi"
              values={page}
              onChange={onChange}
            />
            <SectionHeading>Feature cards</SectionHeading>
            <RepeaterField
              label="Highlight cards"
              items={page.features || []}
              onChange={(v) => onChange("features", v)}
              addLabel="Add feature"
              fields={FEATURE_FIELDS}
            />
            <SectionHeading>Featured article</SectionHeading>
            <p className="admin-muted">
              Pin a blog post on the listing page. The card title and excerpt always
              come from that post in{" "}
              <a href="/admin/lookbook" className="text-gold hover:underline">
                Blog admin
              </a>
              ; optional fields below are fallbacks only.
            </p>
            <div>
              <label className={ADMIN_LABEL}>Featured post slug</label>
              <input
                value={page.feature_post_slug || ""}
                onChange={(e) => onChange("feature_post_slug", e.target.value)}
                placeholder="fashion-designing-institute-designer-boutique-patna"
                className={ADMIN_INPUT}
              />
            </div>
            <div>
              <label className={ADMIN_LABEL}>Featured badge emoji</label>
              <input
                value={page.feature_post_emoji || ""}
                onChange={(e) => onChange("feature_post_emoji", e.target.value)}
                placeholder="👗"
                className={ADMIN_INPUT}
              />
            </div>
            <BilingualField
              label="Feature post title"
              enKey="feature_post_title"
              hiKey="feature_post_title_hi"
              values={page}
              onChange={onChange}
            />
            <BilingualField
              label="Feature headline (H1)"
              enKey="feature_post_h1"
              hiKey="feature_post_h1_hi"
              values={page}
              onChange={onChange}
            />
            <BilingualTextarea
              label="Feature description"
              enKey="feature_post_description"
              hiKey="feature_post_description_hi"
              values={page}
              onChange={onChange}
            />
            <SectionHeading>Posts block</SectionHeading>
            <BilingualField
              label="Block eyebrow"
              enKey="posts_block_title"
              hiKey="posts_block_title_hi"
              values={page}
              onChange={onChange}
            />
            <BilingualField label="Block heading" enKey="posts_block_h1" hiKey="posts_block_h1_hi" values={page} onChange={onChange} />
            <BilingualTextarea
              label="Block description"
              enKey="posts_block_description"
              hiKey="posts_block_description_hi"
              values={page}
              onChange={onChange}
            />
            <p className="admin-muted">
              Blog posts:{" "}
              <a href="/admin/lookbook" className="text-gold hover:underline">
                Blog admin
              </a>
              .
            </p>
            <CtaEditor page={page} onChange={onChange} showWaMessage />
          </>
        )}

        {tab === "nri" && <NriPageEditor page={page} onChange={onChange} />}

        {tab === "faq" && (
          <>
            <HeaderWithHighlight page={page} onChange={onChange} />
            <CtaEditor page={page} onChange={onChange} showWaMessage />
          </>
        )}

        {(tab === "ladiesTailor" || tab === "boutiqueBoringRoad") && (
          <>
            <SectionHeading>SEO</SectionHeading>
            <p className="admin-muted">
              Public URL:{" "}
              <code>{tab === "ladiesTailor" ? "/ladies-tailor-patna" : "/boutique-boring-road"}</code>
            </p>
            <div>
              <label className={ADMIN_LABEL}>Meta title</label>
              <input
                value={page.meta_title || ""}
                onChange={(e) => onChange("meta_title", e.target.value)}
                className={ADMIN_INPUT}
              />
            </div>
            <div>
              <label className={ADMIN_LABEL}>Meta description</label>
              <textarea
                rows={3}
                value={page.meta_description || ""}
                onChange={(e) => onChange("meta_description", e.target.value)}
                className={ADMIN_INPUT}
              />
            </div>
            <HeaderSimple page={page} onChange={onChange} />
            <BilingualTextarea
              label="Intro body"
              enKey="intro_body"
              hiKey="intro_body_hi"
              values={page}
              onChange={onChange}
              rows={5}
            />
            <SectionHeading>Hero CTAs</SectionHeading>
            <BilingualField
              label="Primary button"
              enKey="hero_cta_primary_label"
              hiKey="hero_cta_primary_label_hi"
              values={page}
              onChange={onChange}
            />
            <BilingualField
              label="Secondary button"
              enKey="hero_cta_secondary_label"
              hiKey="hero_cta_secondary_label_hi"
              values={page}
              onChange={onChange}
            />
            <div>
              <label className={ADMIN_LABEL}>Secondary link</label>
              <input
                value={page.hero_cta_secondary_href || "/shop"}
                onChange={(e) => onChange("hero_cta_secondary_href", e.target.value)}
                className={ADMIN_INPUT}
              />
            </div>
            <CtaEditor page={page} onChange={onChange} showWaMessage />
          </>
        )}

        <div className="admin-form-actions pt-4">
          <button type="button" onClick={save} disabled={saving || bannerUploading || customUploads > 0} className={BTN_PRIMARY}>
            {bannerUploading || customUploads > 0 ? "Uploading image…" : saving ? "Saving…" : "Save all pages"}
          </button>
          {msg && <p className="text-sm text-gold break-words">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
