"use client";

import Link from "next/link";
import { localizedPath } from "@/lib/locale";
import { resolveMediaSrc } from "@/lib/media";

function localized(item, key, lang) {
  return lang === "hi" ? item?.[`${key}Hi`] || item?.[key] || "" : item?.[key] || "";
}

export default function HomeCustomPageBanners({ pages = [], lang = "en" }) {
  if (!pages.length) return null;

  return (
    <section className="border-y border-orange/10 bg-white/75 px-4 py-10 sm:px-6 sm:py-14" aria-label={lang === "hi" ? "नए ऑफ़र और पेज" : "Latest offers and pages"}>
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-orange">{lang === "hi" ? "नया और खास" : "New and noteworthy"}</p>
          <h2 className="mt-2 text-3xl font-bold text-ink sm:text-4xl">{lang === "hi" ? "ऑफ़र और अपडेट" : "Offers and updates"}</h2>
        </div>
        <div className={`grid gap-5 ${pages.length > 1 ? "md:grid-cols-2" : ""}`}>
          {pages.map((page) => {
            const desktop = resolveMediaSrc(page.bannerDesktop || page.bannerMobile);
            const mobile = resolveMediaSrc(page.bannerMobile || page.bannerDesktop);
            const title = localized(page, "title", lang);
            return (
              <Link key={page.slug} href={localizedPath(`/pages/${page.slug}`, lang)} className="group overflow-hidden rounded-2xl border border-orange/15 bg-white shadow-sm transition-shadow hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange">
                {desktop && (
                  <picture className="block overflow-hidden bg-[#f8ede1]">
                    {mobile && <source media="(max-width: 639px)" srcSet={mobile} />}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={desktop} alt={localized(page, "bannerAlt", lang) || title} loading="lazy" decoding="async" className="h-auto max-h-[420px] w-full object-contain transition-transform duration-300 group-hover:scale-[1.01]" />
                  </picture>
                )}
                <div className="p-5 sm:p-6">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange">{page.kind === "offer" ? (lang === "hi" ? "विशेष ऑफ़र" : "Special offer") : (lang === "hi" ? "नई जानकारी" : "Latest update")}</p>
                  <h3 className="mt-2 text-xl font-bold text-ink sm:text-2xl">{title}</h3>
                  {localized(page, "summary", lang) && <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink/70">{localized(page, "summary", lang)}</p>}
                  <span className="mt-4 inline-block text-sm font-semibold text-orange group-hover:underline">{lang === "hi" ? "पूरी जानकारी देखें" : "View details"} →</span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
