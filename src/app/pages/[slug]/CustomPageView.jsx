import Link from "next/link";
import OptimizedImage from "@/components/OptimizedImage";
import { localizedPath } from "@/lib/locale";
import { resolveMediaSrc } from "@/lib/media";
import styles from "./custom-page.module.css";

function localized(item, key, locale) {
  return locale === "hi" ? item?.[`${key}Hi`] || item?.[key] || "" : item?.[key] || "";
}

function safeHref(value, locale) {
  const href = String(value || "/contact").trim();
  if (/^https:\/\/[^\s]+$/i.test(href)) return href;
  if (/^\/(?!\/)[^\s]*$/.test(href)) return localizedPath(href, locale);
  return localizedPath("/contact", locale);
}

function contentBlocks(value) {
  const blocks = [];
  let current = null;
  const flush = () => { if (current) blocks.push(current); current = null; };
  for (const raw of String(value || "").replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const heading = line.match(/^\*\*(.+?)\*\*$/);
    if (heading) { flush(); blocks.push({ type: "heading", text: heading[1] }); continue; }
    const bullet = line.match(/^[•*-]\s+(.+)$/);
    if (bullet) { if (current?.type !== "list") flush(); current ||= { type: "list", items: [] }; current.items.push(bullet[1]); continue; }
    const fact = line.match(/^([^:]{2,44}):\s+(.+)$/);
    if (fact) { if (current?.type !== "facts") flush(); current ||= { type: "facts", items: [] }; current.items.push({ label: fact[1], value: fact[2] }); continue; }
    if (current?.type !== "paragraph") flush();
    current ||= { type: "paragraph", lines: [] };
    current.lines.push(line);
  }
  flush();
  return blocks;
}

function PageCopy({ value }) {
  return contentBlocks(value).map((block, index) => {
    if (block.type === "heading") return <h3 className={styles.copyHeading} key={index}>{block.text}</h3>;
    if (block.type === "list") return <ul className={styles.copyList} key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul>;
    if (block.type === "facts") return <dl className={styles.copyFacts} key={index}>{block.items.map((item, itemIndex) => <div key={itemIndex}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>;
    return <p className={styles.copyParagraph} key={index}>{block.lines.join(" ")}</p>;
  });
}

function ActionLink({ href, children, className }) {
  if (href.startsWith("https://")) return <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
  return <Link href={href} className={className}>{children}</Link>;
}

export default function CustomPageView({ page, locale }) {
  const hi = locale === "hi";
  const title = localized(page, "title", locale);
  const summary = localized(page, "summary", locale);
  const body = localized(page, "body", locale);
  const sections = Array.isArray(page.sections) ? page.sections.filter((section) => localized(section, "heading", locale) || localized(section, "body", locale) || section.image) : [];
  const desktop = resolveMediaSrc(page.bannerDesktop || page.bannerMobile);
  const mobile = resolveMediaSrc(page.bannerMobile || page.bannerDesktop);
  const ctaHref = safeHref(page.ctaHref, locale);
  const ctaLabel = localized(page, "ctaLabel", locale) || (hi ? "संपर्क करें" : "Contact us");
  const validUntil = page.kind === "offer" && /^\d{4}-\d{2}-\d{2}$/.test(page.validUntil || "")
    ? new Date(`${page.validUntil}T00:00:00+05:30`)
    : null;
  const offerDate = validUntil && !Number.isNaN(validUntil.getTime())
    ? validUntil.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return <main className={styles.page}>
    <div className={styles.heroWrap}>
      <div className={styles.heroGlow} aria-hidden="true" />
      <div className={styles.heroInner}>
        <nav className={styles.breadcrumb} aria-label={hi ? "ब्रेडक्रंब" : "Breadcrumb"}>
          <Link href={hi ? "/hi" : "/"}>{hi ? "होम" : "Home"}</Link>
          <span aria-hidden="true">/</span>
          <span>{page.kind === "offer" ? (hi ? "विशेष ऑफ़र" : "Special offer") : (hi ? "नई जानकारी" : "Latest update")}</span>
        </nav>

        <div className={`${styles.heroGrid} ${desktop ? "" : styles.heroGridNoImage}`}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}><span aria-hidden="true">✦</span>{page.kind === "offer" ? (hi ? "श्रेय क्रिएशन का विशेष ऑफ़र" : "A Shreya Creation special offer") : (hi ? "श्रेय क्रिएशन" : "Shreya Creation")}</p>
            <h1>{title}</h1>
            {summary && <p className={styles.summary}>{summary}</p>}
            {offerDate && <p className={styles.datePill}><span aria-hidden="true">◷</span>{hi ? "ऑफ़र की अंतिम तारीख" : "Offer valid until"} {offerDate}</p>}
            <div className={styles.heroActions}>
              <ActionLink href={ctaHref} className={styles.primaryButton}>{ctaLabel}<span aria-hidden="true">↗</span></ActionLink>
              {(body || sections.length > 0) && <a href="#offer-details" className={styles.textLink}>{hi ? "पूरी जानकारी देखें" : "Explore the details"}<span aria-hidden="true">↓</span></a>}
            </div>
          </div>

          {desktop && <div className={styles.posterFrame}>
            <div className={styles.posterTop}><span aria-hidden="true">✦</span><span>{hi ? "विशेष पेशकश" : "Featured offer"}</span><span aria-hidden="true">✦</span></div>
            <picture className={styles.poster}>
              {mobile && <source media="(max-width: 639px)" srcSet={mobile} />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={desktop} alt={localized(page, "bannerAlt", locale) || title} fetchPriority="high" loading="eager" decoding="async" />
            </picture>
            <div className={styles.posterBottom}><span>Shreya Creation</span><span>{hi ? "पटना, बिहार" : "Patna, Bihar"}</span></div>
          </div>}
        </div>
      </div>
    </div>

    {(body || sections.length > 0) && <div id="offer-details" className={styles.contentWrap}>
      {body && <section className={styles.detailsSection} aria-labelledby="page-details-title">
        <div className={styles.sectionIntro}>
          <p className={styles.sectionEyebrow}>{hi ? "विस्तार से जानें" : "The details"}</p>
          <h2 id="page-details-title">{hi ? "आपके लिए पूरी जानकारी" : "Everything you need to know"}</h2>
        </div>
        <div className={styles.detailsGrid}>
          <div className={styles.prose}><PageCopy value={body} /></div>
          <aside className={styles.sideCard}>
            <span className={styles.sideIcon} aria-hidden="true">✦</span>
            <h3>{hi ? "अगला कदम उठाएँ" : "Ready to get started?"}</h3>
            <p>{hi ? "अधिक जानकारी के लिए हमारी टीम से बात करें।" : "Connect with our team for the details and next steps."}</p>
            <ActionLink href={ctaHref} className={styles.sideButton}>{ctaLabel}<span aria-hidden="true">↗</span></ActionLink>
          </aside>
        </div>
      </section>}

      {sections.length > 0 && <section className={styles.featuresSection} aria-labelledby="page-features-title">
        <div className={styles.sectionIntro}>
          <p className={styles.sectionEyebrow}>{page.kind === "offer" ? (hi ? "ऑफ़र में शामिल" : "Inside the offer") : (hi ? "और जानें" : "Explore more")}</p>
          <h2 id="page-features-title">{page.kind === "offer" ? (hi ? "इस ऑफ़र में क्या है" : "Take a closer look") : (hi ? "और जानकारी" : "More to explore")}</h2>
        </div>
        <div className={styles.featuresGrid}>
          {sections.map((section, index) => {
            const heading = localized(section, "heading", locale);
            const content = localized(section, "body", locale);
            return <article key={index} className={styles.featureCard}>
              {section.image ? <OptimizedImage src={section.image} alt={localized(section, "imageAlt", locale) || heading || title} width={800} height={500} sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw" loading="lazy" className={styles.featureImage} /> : <div className={styles.featureMark} aria-hidden="true">{String(index + 1).padStart(2, "0")}</div>}
              <div className={styles.featureText}>
                {section.image && <span className={styles.featureNumber}>{String(index + 1).padStart(2, "0")}</span>}
                {heading && <h3>{heading}</h3>}
                {content && <div className={styles.featureBody}><PageCopy value={content} /></div>}
              </div>
            </article>;
          })}
        </div>
      </section>}

      <section className={styles.closingCard} aria-label={hi ? "संपर्क करें" : "Contact Shreya Creation"}>
        <div><p>{hi ? "श्रेय क्रिएशन" : "Shreya Creation"}</p><h2>{hi ? "अपनी अगली शुरुआत आज करें।" : "Your next chapter starts here."}</h2></div>
        <ActionLink href={ctaHref} className={styles.closingButton}>{ctaLabel}<span aria-hidden="true">↗</span></ActionLink>
      </section>
    </div>}
  </main>;
}
