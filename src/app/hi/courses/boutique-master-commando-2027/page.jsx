export { default } from "../../../courses/boutique-master-commando-2027/page";

import { getCourseBySlug } from "@/lib/data";
import { buildMetadata } from "@/lib/seo";

export async function generateMetadata() {
  const course = await getCourseBySlug("boutique-master-commando-training");
  return buildMetadata({
    title: "बुटीक मास्टर कमांडो कोर्स पटना | 23 जनवरी 2027 बैच",
    description: "Shreya Creation पटना का 9 महीने का बुटीक मास्टर कमांडो कोर्स 23 जनवरी 2027 से। ₹55,000 फीस, प्रैक्टिकल ट्रेनिंग, 5 मुफ्त उपहार और प्लेसमेंट सहायता।",
    path: "/courses/boutique-master-commando-2027",
    locale: "hi",
    image: course?.og_image || course?.image,
    imageAlt: "Shreya Creation पटना बुटीक मास्टर कमांडो कोर्स",
  });
}
