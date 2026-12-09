import PageShell from "@/components/PageShell";
import CoursesPageClient from "@/components/CoursesPageClient";
import CoursesOfferBanner from "@/components/CoursesOfferBanner";
import { InstituteSeoBlocks } from "@/components/InstituteSeoSections";
import PageCTA from "@/components/PageCTA";
import JsonLdScript from "@/components/JsonLdScript";
import { getCourses, getSiteSettingsForPages } from "@/lib/data";
import { pageCtaProps } from "@/lib/cms";
import { PAGE_DEFAULTS } from "@/lib/cms/defaults";
import { activeCourseOffer } from "@/lib/course-offers";
import { getRequestLocale } from "@/lib/locale";
import { buildMetadata, breadcrumbJsonLd, breadcrumbLabel } from "@/lib/seo";

export const revalidate = 3600;

const COURSES_DEFAULTS = PAGE_DEFAULTS.courses;

const COURSES_META_FALLBACK = {
  title: COURSES_DEFAULTS.meta_title,
  description: COURSES_DEFAULTS.meta_description,
};

export async function generateMetadata() {
  const site = await getSiteSettingsForPages("courses");
  const courses = site.pages?.courses || {};
  const title = courses.metaTitle || courses.meta_title || COURSES_META_FALLBACK.title;
  const description =
    courses.metaDescription || courses.meta_description || COURSES_META_FALLBACK.description;

  return buildMetadata({
    title,
    description,
    path: "/courses",
    image:
      courses.ogImage ||
      courses.og_image ||
      "https://mvnllmfidxslxfqexkxs.supabase.co/storage/v1/object/public/media/1786290945897-ewbdy9.jpg",
    imageAlt: "Best Fashion Institute in Patna",
  });
}

export default async function CoursesPage() {
  const locale = await getRequestLocale();
  const [courses, site] = await Promise.all([getCourses(), getSiteSettingsForPages("courses")]);
  const coursesPage = site.pages?.courses || {};

  return (
    <PageShell>
      <JsonLdScript
        data={breadcrumbJsonLd(
          [
            { name: breadcrumbLabel("home", locale), path: "/" },
            { name: breadcrumbLabel("courses", locale), path: "/courses" },
          ],
          locale
        )}
      />
      <CoursesOfferBanner
        offer={activeCourseOffer(coursesPage)}
        banners={coursesPage}
        fallback={coursesPage.heroImage ?? COURSES_DEFAULTS.hero_image}
        locale={locale}
        hero
      />
      <CoursesPageClient courses={courses} whatsapp={site.whatsapp} />
      <InstituteSeoBlocks coursesPage={coursesPage} />
      <PageCTA whatsapp={site.whatsapp} {...pageCtaProps(coursesPage)} overrides={site.pages?.ctaBoxes?.entries} />
    </PageShell>
  );
}
