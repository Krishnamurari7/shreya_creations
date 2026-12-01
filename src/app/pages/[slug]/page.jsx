import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/PageShell";
import OptimizedImage from "@/components/OptimizedImage";
import JsonLdScript from "@/components/JsonLdScript";
import { getSiteSettings } from "@/lib/data";
import { customPageBySlug } from "@/lib/custom-pages";
import { getRequestLocale, localizedPath } from "@/lib/locale";
import { resolveMediaSrc } from "@/lib/media";
import { breadcrumbJsonLd, breadcrumbLabel, buildMetadata, DEFAULT_OG_IMAGE } from "@/lib/seo";

export const revalidate = 3600;

function localized(item, key, locale) {
  return locale === "hi" ? item?.[`${key}Hi`] || item?.[key] || "" : item?.[key] || "";
}

function paragraphs(value) {
  return String(value || "").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
}

function safeHref(value, locale) {
  const href = String(value || "/contact").trim();
  if (/^https:\/\/[^\s]+$/i.test(href)) return href;
  if (/^\/(?!\/)[^\s]*$/.test(href)) return localizedPath(href, locale);
  return localizedPath("/contact", locale);
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const locale = await getRequestLocale();
  const site = await getSiteSettings();
  const page = customPageBySlug(site.pages?.customPages, slug);
  if (!page) return { robots: { index: false } };
  const title = localized(page, "metaTitle", locale) || localized(page, "title", locale);
  const description = localized(page, "metaDescription", locale) || localized(page, "summary", locale) || localized(page, "body", locale);
  return buildMetadata({
    title: `${title} | Shreya Creation`,
    description,
    path: `/pages/${slug}`,
    locale,
    image: page.bannerDesktop || page.bannerMobile || DEFAULT_OG_IMAGE,
    imageAlt: localized(page, "bannerAlt", locale) || localized(page, "title", locale),
  });
}

export default async function CustomPage({ params }) {
  const { slug } = await params;
  const locale = await getRequestLocale();
  const site = await getSiteSettings();
  const page = customPageBySlug(site.pages?.customPages, slug);
  if (!page) notFound();

  const hi = locale === "hi";
  const title = localized(page, "title", locale);
  const summary = localized(page, "summary", locale);
  const body = paragraphs(localized(page, "body", locale));
  const sections = Array.isArray(page.sections) ? page.sections : [];
  const desktop = resolveMediaSrc(page.bannerDesktop || page.bannerMobile);
  const mobile = resolveMediaSrc(page.bannerMobile || page.bannerDesktop);
  const ctaHref = safeHref(page.ctaHref, locale);
  const ctaLabel = localized(page, "ctaLabel", locale) || (hi ? "संपर्क करें" : "Contact us");
  const validUntil = page.kind === "offer" && /^\d{4}-\d{2}-\d{2}$/.test(page.validUntil || "")
    ? new Date(`${page.validUntil}T00:00:00+05:30`)
    : null;

  return (
    <PageShell>
      <JsonLdScript data={breadcrumbJsonLd([
        { name: breadcrumbLabel("home", locale), path: "/" },
        { name: title, path: `/pages/${slug}` },
      ], locale)} />
      <main className="relative mx-auto max-w-7xl px-4 pb-20 pt-[calc(var(--header-offset)+2rem)] sm:px-6 lg:px-8">
        <Link href={hi ? "/hi" : "/"} className="text-sm font-semibold text-orange hover:underline">
          ← {hi ? "होम पर वापस जाएँ" : "Back to home"}
        </Link>
        <header className="mx-auto max-w-4xl pb-9 pt-8 text-center">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-orange">
            {page.kind === "offer" ? (hi ? "विशेष ऑफ़र" : "Special offer") : (hi ? "श्रेया क्रिएशन" : "Shreya Creation")}
          </p>
          <h1 className="text-balance text-4xl font-bold leading-tight text-ink sm:text-5xl lg:text-6xl">{title}</h1>
          {summary && <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-ink/75">{summary}</p>}
          {validUntil && !Number.isNaN(validUntil.getTime()) && (
            <p className="mt-4 text-sm font-semibold text-orange">
              {hi ? "ऑफ़र की अंतिम तारीख" : "Offer valid until"}: {validUntil.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric" })}
            </p>
          )}
        </header>

        {desktop && (
          <picture className="block overflow-hidden rounded-3xl border border-orange/15 bg-white shadow-lg">
            {mobile && <source media="(max-width: 639px)" srcSet={mobile} />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={desktop} alt={localized(page, "bannerAlt", locale) || title} fetchPriority="high" loading="eager" className="h-auto max-h-[640px] w-full object-contain" />
          </picture>
        )}

        <div className="mx-auto mt-10 grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.65fr)]">
          <div className="space-y-8">
            {body.length > 0 && (
              <section className="rounded-2xl border border-orange/15 bg-white/70 p-6 shadow-sm dark:bg-white/5 sm:p-8">
                <h2 className="mb-5 text-2xl font-bold text-ink">{hi ? "पूरी जानकारी" : "Details"}</h2>
                {body.map((part, index) => <p key={index} className="mb-4 whitespace-pre-line leading-7 text-ink/80">{part}</p>)}
              </section>
            )}
            {sections.map((section, index) => {
              const heading = localized(section, "heading", locale);
              const content = paragraphs(localized(section, "body", locale));
              if (!heading && !content.length && !section.image) return null;
              return (
                <section key={index} className="overflow-hidden rounded-2xl border border-orange/15 bg-white/70 shadow-sm dark:bg-white/5">
                  {section.image && (
                    <OptimizedImage src={section.image} alt={localized(section, "imageAlt", locale) || heading || title} width={1200} height={750} sizes="(max-width: 1024px) 100vw, 800px" className="h-auto w-full object-cover" />
                  )}
                  <div className="p-6 sm:p-8">
                    {heading && <h2 className="mb-4 text-2xl font-bold text-ink">{heading}</h2>}
                    {content.map((part, partIndex) => <p key={partIndex} className="mb-4 whitespace-pre-line leading-7 text-ink/80">{part}</p>)}
                  </div>
                </section>
              );
            })}
          </div>
          <aside className="h-fit rounded-2xl border border-orange/20 bg-orange/5 p-6 sm:p-8">
            <h2 className="text-xl font-bold text-ink">{hi ? "और जानकारी चाहिए?" : "Want to know more?"}</h2>
            <p className="mt-2 text-sm leading-6 text-ink/75">
              {hi ? "हमारी टीम से बात करें।" : "Talk with our team about this page."}
            </p>
            {ctaHref.startsWith("https://") ? (
              <a href={ctaHref} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex rounded-full bg-orange px-6 py-3 text-center text-sm font-bold text-white hover:opacity-90">{ctaLabel} →</a>
            ) : (
              <Link href={ctaHref} className="mt-6 inline-flex rounded-full bg-orange px-6 py-3 text-center text-sm font-bold text-white hover:opacity-90">{ctaLabel} →</Link>
            )}
          </aside>
        </div>
      </main>
    </PageShell>
  );
}
