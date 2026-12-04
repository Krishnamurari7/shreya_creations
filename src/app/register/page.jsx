import PageShell from "@/components/PageShell";
import RegisterPageClient from "@/components/RegisterPageClient";
import JsonLdScript from "@/components/JsonLdScript";
import { getRequestLocale } from "@/lib/locale";
import { buildMetadata, breadcrumbJsonLd, DEFAULT_OG_IMAGE } from "@/lib/seo";

export const revalidate = 3600;

export async function generateMetadata() {
  return buildMetadata({
    title: "Student Admission Form | Fashion Institute Patna — Shreya Creation",
    description:
      "Submit your student details to enquire about admission at Shreya Creation Boutique & Institute in Patna.",
    path: "/register",
    image: DEFAULT_OG_IMAGE,
    imageAlt: "Student admission form — Shreya Creation fashion institute Patna",
  });
}

export default async function RegisterPage() {
  const locale = await getRequestLocale();

  return (
    <PageShell>
      <JsonLdScript
        data={breadcrumbJsonLd(
          [
            { name: locale === "hi" ? "होम" : "Home", path: "/" },
            { name: locale === "hi" ? "कोर्स" : "Courses", path: "/courses" },
            { name: locale === "hi" ? "एडमिशन फॉर्म" : "Admission Form", path: "/register" },
          ],
          locale
        )}
      />
      <RegisterPageClient />
    </PageShell>
  );
}
