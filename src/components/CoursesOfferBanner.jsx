import Link from "next/link";
import { localizedPath } from "@/lib/locale";

function safeHeroHref(value, locale) {
  const href = String(value || "").trim();
  if (/^#[a-z0-9_-]+$/i.test(href)) return href;
  if (/^\/(?!\/)[^\s]*$/.test(href)) return localizedPath(href, locale);
  if (/^https?:\/\/[^\s]+$/i.test(href)) return href;
  return null;
}

export default function CoursesOfferBanner({ offer, banners, fallback = "", locale = "en", linked = true, hero = false }) {
  const desktop = banners?.heroBannerDesktop || offer?.bannerDesktop || fallback ||
    banners?.heroBannerTablet || offer?.bannerTablet || banners?.heroBannerMobile || offer?.bannerMobile;
  if (!desktop) return hero ? <div className="h-[var(--header-offset)]" aria-hidden="true" /> : null;
  const tablet = banners?.heroBannerTablet || banners?.heroBannerDesktop || offer?.bannerTablet || offer?.bannerDesktop || fallback || desktop;
  const mobile = banners?.heroBannerMobile || banners?.heroBannerTablet || banners?.heroBannerDesktop ||
    offer?.bannerMobile || offer?.bannerTablet || offer?.bannerDesktop || fallback || tablet;
  const title = locale === "hi" ? offer?.titleHi || offer?.title : offer?.title;
  const offerHref = offer?.slug ? `${locale === "hi" ? "/hi" : ""}/courses/offers/${offer.slug}` : null;
  const bannerHref = safeHeroHref(banners?.heroBannerHref, locale) || offerHref || "#courses-list";
  const linkHref = hero ? bannerHref : offerHref;
  const primaryLabel = locale === "hi" ? banners?.heroCtaPrimaryLabelHi || banners?.heroCtaPrimaryLabel : banners?.heroCtaPrimaryLabel;
  const secondaryLabel = locale === "hi" ? banners?.heroCtaSecondaryLabelHi || banners?.heroCtaSecondaryLabel : banners?.heroCtaSecondaryLabel;
  const primaryHref = safeHeroHref(banners?.heroCtaPrimaryHref, locale);
  const secondaryHref = safeHeroHref(banners?.heroCtaSecondaryHref, locale);
  const picture = (
    <picture>
      <source media="(max-width: 639px)" srcSet={mobile} />
      <source media="(max-width: 1023px)" srcSet={tablet} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={desktop}
        alt={title || (locale === "hi" ? "श्रेया क्रिएशन फैशन कोर्स" : "Shreya Creation fashion courses")}
        width={1920}
        height={900}
        loading="eager"
        fetchPriority={hero ? "high" : "auto"}
        className="block w-full aspect-[5/6] sm:aspect-video lg:aspect-[32/15] object-cover"
      />
    </picture>
  );

  return (
    <div className={hero
      ? "relative z-20 w-full pt-[var(--header-offset)]"
      : "relative z-20 mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 lg:px-8"}>
      {linked && linkHref ? (
        <Link
          href={linkHref}
          aria-label={title
            ? (locale === "hi" ? `${title} की पूरी जानकारी देखें` : `View details for ${title}`)
            : (locale === "hi" ? "बैनर लिंक खोलें" : "Open banner link")}
          className={hero
            ? "block w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange"
            : "group block overflow-hidden rounded-2xl border border-orange/20 shadow-xl transition-transform hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange"}
        >
          {picture}
          {!hero ? (
            <span className="block bg-white/90 px-5 py-3 text-sm font-semibold text-orange dark:bg-ink dark:text-gold">
              {locale === "hi" ? "ऑफ़र की पूरी जानकारी देखें" : "View offer details"} <span aria-hidden>→</span>
            </span>
          ) : null}
        </Link>
      ) : (
        <div className={hero ? "block w-full" : "overflow-hidden rounded-2xl border border-orange/20 shadow-xl"}>{picture}</div>
      )}
      {hero && ((primaryLabel && primaryHref) || (secondaryLabel && secondaryHref)) ? (
        <div className="flex flex-col items-stretch justify-center gap-3 bg-[#1d1420] px-4 py-4 sm:flex-row sm:items-center sm:py-5" aria-label={locale === "hi" ? "कोर्स के विकल्प" : "Course actions"}>
          {primaryLabel && primaryHref ? (
            <Link href={primaryHref} className="inline-flex min-h-12 items-center justify-center rounded-full bg-orange px-7 py-3 text-center text-sm font-bold text-white shadow-md transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {primaryLabel} <span aria-hidden className="ml-2">→</span>
            </Link>
          ) : null}
          {secondaryLabel && secondaryHref ? (
            <Link href={secondaryHref} className="inline-flex min-h-12 items-center justify-center rounded-full border border-gold/70 bg-white/10 px-7 py-3 text-center text-sm font-bold text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {secondaryLabel} <span aria-hidden className="ml-2">→</span>
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
