import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/PageShell";
import CoursesOfferBanner from "@/components/CoursesOfferBanner";
import JsonLdScript from "@/components/JsonLdScript";
import { getSiteSettingsForPages } from "@/lib/data";
import { courseOfferBySlug } from "@/lib/course-offers";
import { getRequestLocale, localizedPath } from "@/lib/locale";
import { breadcrumbJsonLd, breadcrumbLabel, buildMetadata } from "@/lib/seo";

export const revalidate = 3600;

function localized(offer, key, locale) {
  const hindiKey = `${key}Hi`;
  return locale === "hi" ? offer[hindiKey] || offer[key] || "" : offer[key] || "";
}

function lines(value) {
  return String(value || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function paragraphs(value) {
  return String(value || "").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
}

function safeHref(value) {
  const href = String(value || "").trim();
  return /^(https?:\/\/[^\s]+|\/(?!\/)[^\s]*)$/i.test(href) ? href : "/contact";
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const locale = await getRequestLocale();
  const site = await getSiteSettingsForPages("courses");
  const offer = courseOfferBySlug(site.pages?.courses, slug);
  if (!offer) return { robots: { index: false } };
  const title = localized(offer, "title", locale);
  const description = localized(offer, "summary", locale) || localized(offer, "body", locale);
  return buildMetadata({
    title: `${title} | Shreya Creation`,
    description,
    path: `/courses/offers/${slug}`,
    locale,
    image: offer.bannerDesktop || offer.bannerTablet || offer.bannerMobile,
    imageAlt: title,
  });
}

export default async function CourseOfferPage({ params }) {
  const { slug } = await params;
  const locale = await getRequestLocale();
  const site = await getSiteSettingsForPages("courses");
  const offer = courseOfferBySlug(site.pages?.courses, slug);
  if (!offer) notFound();

  const activeHeroOffer = site.pages?.courses?.heroOfferSlug === slug;
  const hi = locale === "hi";
  const title = localized(offer, "title", locale);
  const summary = localized(offer, "summary", locale);
  const body = paragraphs(localized(offer, "body", locale));
  const benefits = lines(localized(offer, "benefits", locale));
  const terms = lines(localized(offer, "terms", locale));
  const rawHref = safeHref(offer.ctaHref);
  const ctaHref = rawHref.startsWith("/") ? localizedPath(rawHref, locale) : rawHref;
  const validUntil = offer.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(offer.validUntil)
    ? new Date(`${offer.validUntil}T00:00:00+05:30`)
    : null;
  const dateLabel = validUntil && !Number.isNaN(validUntil.getTime())
    ? validUntil.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric" })
    : "";
  const coursesHref = hi ? "/hi/courses" : "/courses";

  return (
    <PageShell>
      <JsonLdScript
        data={breadcrumbJsonLd(
          [
            { name: breadcrumbLabel("home", locale), path: "/" },
            { name: breadcrumbLabel("courses", locale), path: "/courses" },
            { name: title, path: `/courses/offers/${slug}` },
          ],
          locale
        )}
      />
      <article className="relative mx-auto max-w-7xl px-4 pb-16 pt-[calc(var(--header-offset)+2rem)] sm:px-6 lg:px-8">
        <Link href={coursesHref} className="text-sm font-semibold text-orange hover:underline">
          ← {hi ? "सभी कोर्स देखें" : "Back to courses"}
        </Link>
        <div className="mx-auto max-w-4xl pt-8 text-center">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-orange">
            {hi ? "इंस्टिट्यूट ऑफ़र" : "Institute offer"}
          </p>
          <h1 className="text-balance text-4xl font-bold leading-tight text-ink sm:text-5xl lg:text-6xl">{title}</h1>
          {summary ? <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-ink/75">{summary}</p> : null}
          {dateLabel ? (
            <p className="mt-4 text-sm font-medium text-orange">
              {hi ? "ऑफ़र की अंतिम तारीख" : "Offer valid until"}: {dateLabel}
            </p>
          ) : null}
        </div>
        <div className="-mx-4 sm:-mx-6 lg:-mx-8">
          <CoursesOfferBanner
            offer={offer}
            banners={activeHeroOffer ? site.pages.courses : undefined}
            fallback={activeHeroOffer ? site.pages.courses.heroImage : ""}
            locale={locale}
            linked={false}
          />
        </div>
        <div className="mx-auto mt-12 grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.7fr)]">
          <div className="rounded-2xl border border-orange/15 bg-white/70 p-6 shadow-sm dark:bg-white/5 sm:p-8">
            <h2 className="mb-5 text-2xl font-bold text-ink">{hi ? "ऑफ़र की पूरी जानकारी" : "Offer details"}</h2>
            {body.length ? body.map((part, index) => (
              <p key={index} className="mb-4 whitespace-pre-line leading-7 text-ink/80">{part}</p>
            )) : <p className="text-ink/70">{summary}</p>}
            {benefits.length ? (
              <>
                <h2 className="mb-4 mt-8 text-xl font-bold text-ink">{hi ? "आपको क्या मिलेगा" : "What you get"}</h2>
                <ul className="list-disc space-y-2 pl-5 text-ink/80">
                  {benefits.map((benefit, index) => <li key={index}>{benefit}</li>)}
                </ul>
              </>
            ) : null}
          </div>
          <aside className="h-fit rounded-2xl border border-orange/20 bg-orange/5 p-6 sm:p-8">
            <h2 className="text-xl font-bold text-ink">{hi ? "इस ऑफ़र में रुचि है?" : "Interested in this offer?"}</h2>
            <p className="mt-2 text-sm leading-6 text-ink/75">
              {hi ? "कोर्स, बैच और प्रवेश के बारे में हमारी टीम से जानकारी लें।" : "Ask our team about courses, batches and enrollment."}
            </p>
            <Link href={ctaHref} className="mt-6 inline-flex rounded-full bg-orange px-6 py-3 text-center text-sm font-bold text-white hover:opacity-90">
              {localized(offer, "ctaLabel", locale) || (hi ? "अभी संपर्क करें" : "Enquire now")} →
            </Link>
            {terms.length ? (
              <div className="mt-8 border-t border-orange/20 pt-6">
                <h3 className="mb-3 font-bold text-ink">{hi ? "नियम और शर्तें" : "Terms and conditions"}</h3>
                <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-ink/70">
                  {terms.map((term, index) => <li key={index}>{term}</li>)}
                </ul>
              </div>
            ) : null}
          </aside>
        </div>
      </article>
    </PageShell>
  );
}
