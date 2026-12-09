import { notFound } from "next/navigation";
import PageShell from "@/components/PageShell";
import JsonLdScript from "@/components/JsonLdScript";
import CustomPageView from "./CustomPageView";
import { getSiteSettingsForPages } from "@/lib/data";
import { customPageBySlug } from "@/lib/custom-pages";
import { getRequestLocale } from "@/lib/locale";
import { breadcrumbJsonLd, breadcrumbLabel, buildMetadata, DEFAULT_OG_IMAGE } from "@/lib/seo";

export const revalidate = 3600;

function localized(item, key, locale) {
  return locale === "hi" ? item?.[`${key}Hi`] || item?.[key] || "" : item?.[key] || "";
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const locale = await getRequestLocale();
  const site = await getSiteSettingsForPages("customPages");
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
  const site = await getSiteSettingsForPages("customPages");
  const page = customPageBySlug(site.pages?.customPages, slug);
  if (!page) notFound();

  return <PageShell>
    <JsonLdScript data={breadcrumbJsonLd([
      { name: breadcrumbLabel("home", locale), path: "/" },
      { name: localized(page, "title", locale), path: `/pages/${slug}` },
    ], locale)} />
    <CustomPageView page={page} locale={locale} />
  </PageShell>;
}
