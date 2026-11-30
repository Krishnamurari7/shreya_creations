import Link from "next/link";

export default function CoursesOfferBanner({ offer, banners, fallback = "", locale = "en", linked = true, hero = false }) {
  const desktop = banners?.heroBannerDesktop || offer?.bannerDesktop || fallback ||
    banners?.heroBannerTablet || offer?.bannerTablet || banners?.heroBannerMobile || offer?.bannerMobile;
  if (!desktop) return hero ? <div className="h-[var(--header-offset)]" aria-hidden="true" /> : null;
  const tablet = banners?.heroBannerTablet || banners?.heroBannerDesktop || offer?.bannerTablet || offer?.bannerDesktop || fallback || desktop;
  const mobile = banners?.heroBannerMobile || banners?.heroBannerTablet || banners?.heroBannerDesktop ||
    offer?.bannerMobile || offer?.bannerTablet || offer?.bannerDesktop || fallback || tablet;
  const title = locale === "hi" ? offer?.titleHi || offer?.title : offer?.title;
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
      {linked && offer?.slug ? (
        <Link
          href={`${locale === "hi" ? "/hi" : ""}/courses/offers/${offer.slug}`}
          aria-label={locale === "hi" ? `${title} की पूरी जानकारी देखें` : `View details for ${title}`}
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
    </div>
  );
}
