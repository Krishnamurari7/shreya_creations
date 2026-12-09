import { notFound } from "next/navigation";
import Link from "next/link";
import { getCourseBySlug, getFaqs, getSiteChromeSettings } from "@/lib/data";
import CourseDetailClient from "@/components/CourseDetailClient";
import PageCTA from "@/components/PageCTA";
import JsonLdScript from "@/components/JsonLdScript";
import { getRequestLocale, localizedPath } from "@/lib/locale";
import {
  buildMetadata,
  breadcrumbJsonLd,
  breadcrumbLabel,
  courseJsonLd,
  courseMetaDescription,
  courseMetaTitle,
  faqJsonLd,
  itemImage,
  itemImageAlt,
} from "@/lib/seo";
import { getCourseLanding, withLandingSeo } from "@/lib/course-landings.mjs";

export const revalidate = 3600;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const course = withLandingSeo(await getCourseBySlug(slug));
  if (!course) {
    return buildMetadata({
      title: "Course | Shreya Creation",
      description: "Browse fashion boutique courses at Shreya Creation Patna.",
      path: "/courses",
    });
  }
  const path = `/courses/${course.slug}`;
  const title = courseMetaTitle(course);
  const description = courseMetaDescription(course);
  const image = itemImage(course);
  return buildMetadata({
    title,
    description,
    path,
    image,
    imageAlt: itemImageAlt(course),
  });
}

export default async function CourseDetail({ params }) {
  const { slug } = await params;
  const locale = await getRequestLocale();
  const [courseRow, site, faqs] = await Promise.all([
    getCourseBySlug(slug),
    getSiteChromeSettings(),
    getFaqs(),
  ]);
  const course = withLandingSeo(courseRow);
  if (!course || course.published === false) return notFound();

  const landing = getCourseLanding(course.slug);
  const courseFaqs = faqs.filter(
    (f) =>
      !f.category ||
      f.category === "course" ||
      f.category === course.category?.toLowerCase()
  );
  const faqSlice = landing?.faqs?.length
    ? landing.faqs
    : (courseFaqs.length ? courseFaqs : faqs).slice(0, 6);
  const courseTitle =
    locale === "hi" && (course.title_hi || course.titleHi)
      ? course.title_hi || course.titleHi
      : course.title;

  return (
    <>
      <JsonLdScript data={courseJsonLd(course, site, locale)} />
      <JsonLdScript
        data={breadcrumbJsonLd(
          [
            { name: breadcrumbLabel("home", locale), path: "/" },
            { name: breadcrumbLabel("courses", locale), path: "/courses" },
            { name: courseTitle, path: `/courses/${course.slug}` },
          ],
          locale
        )}
      />
      <JsonLdScript data={faqJsonLd(faqSlice, locale)} />
      {course.slug === "boutique-master-commando-training" && (
        <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <Link href={localizedPath("/courses/boutique-master-commando-2027", locale)} className="block rounded-2xl border border-orange/25 bg-[#fff3e9] px-5 py-4 font-semibold text-[#49382d] shadow-sm transition hover:border-orange dark:bg-[#30231e] dark:text-[#f3e1d3]">
            {locale === "hi" ? "23 जनवरी 2027 बैच, मुफ्त उपहार और एडमिशन विवरण देखें →" : "Explore the 23 January 2027 batch, free gifts and admission details →"}
          </Link>
        </div>
      )}
      <CourseDetailClient course={course} site={site} faqs={faqSlice} />
      <PageCTA whatsapp={site.whatsapp} overrides={site.pages?.ctaBoxes?.entries} />
    </>
  );
}
