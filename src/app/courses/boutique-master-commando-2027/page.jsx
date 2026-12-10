import OptimizedImage from "@/components/OptimizedImage";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/PageShell";
import StudentRegistrationForm from "@/components/StudentRegistrationForm";
import JsonLdScript from "@/components/JsonLdScript";
import { getCourseBySlug, getPortfolio, getSiteChromeSettings, getTestimonials } from "@/lib/data";
import { getRequestLocale, localizedPath } from "@/lib/locale";
import { absoluteUrl, buildMetadata, breadcrumbJsonLd } from "@/lib/seo";
import { educationalOrganizationId } from "@/lib/json-ld";
import { resolveMediaSrc } from "@/lib/media";

export const revalidate = 3600;

const PATH = "/courses/boutique-master-commando-2027";
const COURSE_SLUG = "boutique-master-commando-training";
const BATCH_DATE = "2027-01-23";
const ADDRESS = "Shreya Creation, Sisodiya Place, East Boring Canal Road, Patna, Bihar 800001";
const POSTAL_ADDRESS = {
  "@type": "PostalAddress",
  streetAddress: "Sisodiya Place, East Boring Canal Road",
  addressLocality: "Patna",
  addressRegion: "Bihar",
  postalCode: "800001",
  addressCountry: "IN",
};
const GIFTS = [
  ["Free Sewing Machine", "मुफ्त सिलाई मशीन"],
  ["Free Professional Tailoring Tool Kit", "मुफ्त प्रोफेशनल टेलरिंग टूल किट"],
  ["Free Dressmaking Dummy Kit", "मुफ्त ड्रेसमेकिंग डमी किट"],
  ["Free Iron", "मुफ्त इस्त्री"],
  ["Free Scissors", "मुफ्त कैंची"],
];
const COPY = {
  en: {
    title: "Boutique Master Commando Course in Patna — 23 January 2027 Batch",
    metaTitle: "Boutique Master Commando Course Patna | 23 Jan 2027 Batch",
    metaDescription: "Join Shreya Creation's 9-month Boutique Master Commando Course in Patna from 23 January 2027. ₹55,000, practical training, 5 free gifts and placement assistance.",
    eyebrow: "Admissions open · 23 January 2027",
    intro: "Nine months of hands-on stitching, garment design and boutique business training at Shreya Creation in Patna.",
    fee: "Course fee",
    duration: "Duration",
    schedule: "Class schedule",
    scheduleValue: "3 days per week · 3 hours per day",
    slot: "Your class time will be chosen during admission counselling from the available slots.",
    enquire: "Enquire about admission",
    whatsapp: "Ask on WhatsApp",
    about: "Practical training from sewing to boutique business",
    aboutText: "Learn machine handling, fabric selection, measurements, drafting, garment construction, bridal finishing, costing, customer management and digital marketing.",
    gifts: "Five free admission gifts",
    giftsText: "Every enrolled student in this batch receives these gifts. Please confirm the handover timing with the admission team before enrolling.",
    syllabus: "Course syllabus and training details",
    syllabusText: "These topics come from the current published Boutique Master Commando syllabus.",
    placement: "Placement assistance and policy",
    placementText: "Shreya Creation provides placement assistance and career guidance. A job, interview, employer selection, salary or placement date is not guaranteed. Employment depends on available opportunities and the employer's selection process. Ask the admission team for the current support process before paying the course fee.",
    reviews: "Training feedback",
    reviewFallback: "Ask our admission team for current learner feedback.",
    work: "Previous student work and studio examples",
    workText: "Verified previous student project samples can be requested from the admission team. The images below show Shreya Creation studio portfolio work and are not presented as student work.",
    studio: "Studio portfolio",
    location: "Visit the institute in Patna",
    locationText: "The batch starts on 23 January 2027 at the address below. Your class time will be selected during admission counselling from the available slots.",
    directions: "Get directions",
    admission: "Admission enquiry for the 23 January 2027 batch",
    admissionText: "Submit the seven student-detail fields below. Our team will contact you about admission to this course.",
    fullCourse: "View the full course page",
    courses: "Courses",
    batch: "2027 batch",
  },
  hi: {
    title: "पटना में बुटीक मास्टर कमांडो कोर्स — 23 जनवरी 2027 बैच",
    metaTitle: "बुटीक मास्टर कमांडो कोर्स पटना | 23 जनवरी 2027 बैच",
    metaDescription: "Shreya Creation पटना का 9 महीने का बुटीक मास्टर कमांडो कोर्स 23 जनवरी 2027 से। ₹55,000 फीस, प्रैक्टिकल ट्रेनिंग, 5 मुफ्त उपहार और प्लेसमेंट सहायता।",
    eyebrow: "एडमिशन चालू · 23 जनवरी 2027",
    intro: "Shreya Creation पटना में 9 महीने की प्रैक्टिकल सिलाई, गारमेंट डिजाइन और बुटीक बिजनेस ट्रेनिंग।",
    fee: "कोर्स फीस",
    duration: "अवधि",
    schedule: "क्लास शेड्यूल",
    scheduleValue: "सप्ताह में 3 दिन · हर दिन 3 घंटे",
    slot: "क्लास का समय एडमिशन काउंसलिंग में उपलब्ध खाली स्लॉट के अनुसार चुना जाएगा।",
    enquire: "एडमिशन के लिए पूछें",
    whatsapp: "WhatsApp पर पूछें",
    about: "सिलाई से बुटीक बिजनेस तक प्रैक्टिकल ट्रेनिंग",
    aboutText: "मशीन हैंडलिंग, कपड़ों की समझ, नाप, ड्राफ्टिंग, गारमेंट निर्माण, ब्राइडल फिनिशिंग, लागत, ग्राहक प्रबंधन और डिजिटल मार्केटिंग सीखें।",
    gifts: "एडमिशन पर पाँच मुफ्त उपहार",
    giftsText: "इस बैच में एडमिशन लेने वाले हर विद्यार्थी को ये उपहार मिलेंगे। वितरण का समय एडमिशन टीम से पहले पक्का कर लें।",
    syllabus: "कोर्स सिलेबस और ट्रेनिंग विवरण",
    syllabusText: "ये विषय मौजूदा प्रकाशित बुटीक मास्टर कमांडो कोर्स सिलेबस से हैं।",
    placement: "प्लेसमेंट सहायता और नीति",
    placementText: "Shreya Creation प्लेसमेंट सहायता और करियर मार्गदर्शन देती है। नौकरी, इंटरव्यू, नियोक्ता द्वारा चयन, वेतन या प्लेसमेंट की तारीख की गारंटी नहीं है। रोज़गार उपलब्ध अवसरों और नियोक्ता की चयन प्रक्रिया पर निर्भर करता है। फीस जमा करने से पहले एडमिशन टीम से सहायता प्रक्रिया पूछें।",
    reviews: "ट्रेनिंग पर प्रतिक्रिया",
    reviewFallback: "विद्यार्थियों की प्रतिक्रिया के लिए एडमिशन टीम से संपर्क करें।",
    work: "पिछले विद्यार्थियों का काम और स्टूडियो उदाहरण",
    workText: "पिछले विद्यार्थियों के सत्यापित प्रोजेक्ट नमूने एडमिशन टीम से माँगे जा सकते हैं। नीचे की तस्वीरें स्टूडियो पोर्टफोलियो की हैं; इन्हें विद्यार्थियों का काम बताकर नहीं दिखाया गया है।",
    studio: "स्टूडियो पोर्टफोलियो",
    location: "पटना में संस्थान पर आएँ",
    locationText: "बैच 23 जनवरी 2027 को नीचे दिए पते पर शुरू होगा। क्लास का समय एडमिशन काउंसलिंग में खाली स्लॉट के अनुसार चुना जाएगा।",
    directions: "रास्ता देखें",
    admission: "23 जनवरी 2027 बैच के लिए एडमिशन पूछताछ",
    admissionText: "नीचे छात्र विवरण के सात फ़ील्ड भरें। हमारी टीम इस कोर्स के एडमिशन के बारे में संपर्क करेगी।",
    fullCourse: "पूरा कोर्स पेज देखें",
    courses: "कोर्स",
    batch: "2027 बैच",
  },
};

export async function generateMetadata() {
  const course = await getCourseBySlug(COURSE_SLUG);
  return buildMetadata({
    title: COPY.en.metaTitle,
    description: COPY.en.metaDescription,
    path: PATH,
    image: course?.og_image || course?.image,
    imageAlt: "Boutique Master Commando Course at Shreya Creation Patna",
  });
}

export default async function BoutiqueMasterCommando2027Page() {
  const locale = await getRequestLocale();
  const hi = locale === "hi";
  const t = COPY[hi ? "hi" : "en"];
  const [course, site, testimonials, portfolio] = await Promise.all([
    getCourseBySlug(COURSE_SLUG),
    getSiteChromeSettings(),
    getTestimonials(),
    getPortfolio(),
  ]);
  if (!course || course.published === false) notFound();

  const url = absoluteUrl(localizedPath(PATH, locale));
  const digits = String(site.whatsappNumber || site.whatsapp || "9031105666").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const whatsappUrl = "https://wa.me/91" + digits + "?text=" + encodeURIComponent(hi
    ? "नमस्ते, मुझे 23 जनवरी 2027 के बुटीक मास्टर कमांडो कोर्स के एडमिशन और मुफ्त उपहारों की जानकारी चाहिए।"
    : "Hello, please share admission and free-gift details for the Boutique Master Commando Course starting 23 January 2027.");
  const image = course.og_image || course.image;
  const syllabus = Array.isArray(course.syllabus)
    ? course.syllabus.filter((topic) => typeof topic === "string" && topic.trim())
    : [];
  const review = testimonials.find((item) => item.category === "institute" && /training|class|course/i.test(item.text || ""));
  const studioWork = portfolio.filter((item) => [
    "perfect-lehenga-blouse-designer-stitching",
    "magenta-printed-kurta-salwar-set",
    "shreya-creation-boutique-institute-patna",
  ].includes(item.slug)).slice(0, 3);
  const location = { "@type": "Place", name: "Shreya Creation", address: POSTAL_ADDRESS };
  const courseSchema = {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": url + "#course",
    name: t.title,
    description: t.aboutText,
    url,
    image: image ? absoluteUrl(resolveMediaSrc(image)) : undefined,
    provider: {
      "@type": "EducationalOrganization",
      "@id": educationalOrganizationId(),
      name: "Shreya Creation",
      url: absoluteUrl("/"),
    },
    inLanguage: hi ? "hi-IN" : "en-IN",
    offers: {
      "@type": "Offer",
      price: Number(course.price),
      priceCurrency: "INR",
      url,
      description: t.giftsText + " " + GIFTS.map((gift) => gift[hi ? 1 : 0]).join(", ") + ".",
    },
    hasCourseInstance: {
      "@type": "CourseInstance",
      name: t.title,
      startDate: BATCH_DATE,
      description: t.slot,
      duration: "P9M",
      courseMode: "Onsite",
      location,
    },
  };

  return (
    <PageShell>
      <JsonLdScript data={courseSchema} />
      <JsonLdScript data={breadcrumbJsonLd([
        { name: hi ? "होम" : "Home", path: "/" },
        { name: t.courses, path: "/courses" },
        { name: t.title, path: PATH },
      ], locale)} />
      <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-8 text-sm text-[#705448] dark:text-[#d7c4b8]">
          <Link href={localizedPath("/courses", locale)} className="hover:underline">{t.courses}</Link>
          <span className="mx-2">/</span>{t.batch}
        </nav>

        <section className="grid items-center gap-9 rounded-[2rem] bg-[#231721] p-6 text-white shadow-2xl sm:p-10 lg:grid-cols-[1.15fr_.85fr] lg:p-14">
          <div>
            <p className="mb-4 inline-flex rounded-full border border-orange/50 bg-orange/15 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-[#ffd9bd]">{t.eyebrow}</p>
            <h1 className="text-4xl font-bold leading-tight text-white sm:text-5xl lg:text-6xl">{t.title}</h1>
            <p className="mt-5 text-lg leading-8 text-[#f1dfd3]">{t.intro}</p>
            <dl className="mt-7 grid gap-3 sm:grid-cols-3">
              {[[t.fee, "₹" + Number(course.price).toLocaleString("en-IN")], [t.duration, course.duration || "9 months"], [t.schedule, t.scheduleValue]].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/15 bg-white/10 p-4">
                  <dt className="text-xs uppercase tracking-wider text-[#dbb8a3]">{label}</dt>
                  <dd className="mt-1 text-lg font-bold text-white">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm leading-6 text-[#f1dfd3]">{t.slot}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#admission-enquiry" className="rounded-full bg-orange px-6 py-3 text-sm font-bold text-white hover:bg-orange-dark">{t.enquire}</a>
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-white/50 px-6 py-3 text-sm font-bold text-white hover:bg-white/10">{t.whatsapp}</a>
            </div>
          </div>
          {image && <div className="overflow-hidden rounded-[1.5rem] border border-white/15 bg-[#342433]">
            <OptimizedImage src={image} alt="Boutique Master Commando training at Shreya Creation Patna" width={640} height={760} sizes="(max-width: 1023px) 100vw, 40vw" quality={65} priority className="h-full max-h-[590px] w-full object-cover" />
          </div>}
        </section>

        <section className="mx-auto max-w-5xl py-16">
          <h2 className="text-3xl font-bold text-ink sm:text-4xl">{t.about}</h2>
          <p className="mt-4 max-w-3xl text-lg leading-8 text-[#604d43] dark:text-[#dfcec3]">{t.aboutText}</p>
          <Link href={localizedPath("/courses/" + COURSE_SLUG, locale)} className="mt-5 inline-block font-semibold text-orange hover:underline">{t.fullCourse} →</Link>
        </section>

        <section className="rounded-[2rem] border border-orange/20 bg-white p-6 shadow-sm dark:bg-[#251c1b] sm:p-10">
          <h2 className="text-3xl font-bold text-ink">{t.gifts}</h2>
          <p className="mt-3 max-w-3xl text-[#604d43] dark:text-[#dfcec3]">{t.giftsText}</p>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {GIFTS.map(([en, hindi], index) => <li key={en} className="flex items-center gap-3 rounded-xl border border-orange/15 bg-[#fff8f2] p-4 font-semibold text-[#49382d] dark:bg-[#362724] dark:text-[#f3e1d3]"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange text-sm text-white">{index + 1}</span>{hi ? hindi : en}</li>)}
          </ul>
        </section>

        <section className="mx-auto grid max-w-5xl gap-10 py-16 lg:grid-cols-[1fr_.9fr]">
          <div>
            <h2 className="text-3xl font-bold text-ink">{t.syllabus}</h2>
            <p className="mt-3 text-[#604d43] dark:text-[#dfcec3]">{t.syllabusText}</p>
            <ol className="mt-6 grid gap-3 sm:grid-cols-2">
              {syllabus.map((topic, index) => <li key={topic} className="rounded-xl border border-orange/15 bg-white px-4 py-3 text-sm font-medium text-[#49382d] dark:bg-[#251c1b] dark:text-[#f3e1d3]"><span className="mr-2 font-bold text-orange">{String(index + 1).padStart(2, "0")}.</span>{topic}</li>)}
            </ol>
          </div>
          <aside className="h-fit rounded-[1.5rem] border border-orange/25 bg-[#fff3e9] p-6 dark:bg-[#30231e] sm:p-8">
            <h2 className="text-2xl font-bold text-ink">{t.placement}</h2>
            <p className="mt-4 leading-7 text-[#49382d] dark:text-[#f3e1d3]">{t.placementText}</p>
          </aside>
        </section>

        <section className="rounded-[2rem] bg-[#f5ece6] p-6 dark:bg-[#2e2423] sm:p-10">
          <h2 className="text-3xl font-bold text-ink">{t.reviews}</h2>
          {review ? <blockquote className="mt-6 max-w-3xl border-l-4 border-orange pl-5">
            <p className="text-lg leading-8 text-[#49382d] dark:text-[#f3e1d3]">“{review.text}”</p>
            <footer className="mt-3 text-sm font-semibold text-[#705448] dark:text-[#e1cabc]">{review.name} · {review.source === "google" ? "Google review" : "Institute review"}</footer>
          </blockquote> : <p className="mt-4 text-[#604d43] dark:text-[#dfcec3]">{t.reviewFallback}</p>}
        </section>

        <section className="py-16">
          <h2 className="text-3xl font-bold text-ink">{t.work}</h2>
          <p className="mt-3 max-w-3xl text-[#604d43] dark:text-[#dfcec3]">{t.workText}</p>
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {studioWork.map((item) => <Link key={item.slug} href={localizedPath("/portfolio/" + item.slug, locale)} className="overflow-hidden rounded-2xl border border-orange/15 bg-white shadow-sm dark:bg-[#251c1b]">
              <OptimizedImage src={item.image} alt={item.title} width={480} height={360} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" quality={65} loading="lazy" className="aspect-[4/3] w-full object-cover" />
              <div className="p-4"><span className="text-xs font-bold uppercase tracking-wider text-orange">{t.studio}</span><h3 className="mt-1 font-semibold text-ink">{item.title}</h3></div>
            </Link>)}
          </div>
        </section>

        <section className="rounded-[2rem] bg-[#231721] p-6 text-white sm:p-10">
          <h2 className="text-3xl font-bold text-white">{t.location}</h2>
          <p className="mt-4 max-w-3xl leading-7 text-[#f1dfd3]">{t.locationText}</p>
          <p className="mt-4 font-semibold text-white">{ADDRESS}</p>
          <a href="https://www.google.com/maps/search/?api=1&query=Shreya+Creation+Sisodiya+Place+East+Boring+Canal+Road+Patna" target="_blank" rel="noopener noreferrer" className="mt-5 inline-block rounded-full border border-white/50 px-5 py-3 text-sm font-bold text-white hover:bg-white/10">{t.directions} →</a>
        </section>

        <section id="admission-enquiry" className="scroll-mt-24 pt-16">
          <div className="mb-7 text-center"><h2 className="text-3xl font-bold text-ink">{t.admission}</h2><p className="mx-auto mt-3 max-w-2xl text-[#604d43] dark:text-[#dfcec3]">{t.admissionText}</p></div>
          <StudentRegistrationForm headingLevel="h2" />
          <div className="mt-6 text-center"><a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-[#1d8052] px-7 py-3 font-bold text-white hover:bg-[#14613e]">{t.whatsapp}</a></div>
        </section>
      </div>
    </PageShell>
  );
}
