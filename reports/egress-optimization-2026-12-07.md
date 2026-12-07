# Supabase egress optimization — 7 December 2026

## Scope and method

The existing Next.js and Supabase site remains on its current hosting and Free Plan. No bucket objects, database rows, schema, RLS policies, authentication rules, admission fields, or DNS settings were deleted or changed by this work. Optimized files are versioned copies under the existing website's public assets. The production links are resolved at render time through the media map, so admin records and original URLs remain available.

The read-only inventory covered all Supabase Storage buckets, public media metadata, Storage gateway logs, PostgREST request paths, current admin upload flows, homepage videos, brochure PDF paths, and the code paths for responsive images and lazy loading. The previous audit in reports/supabase-egress-optimization.md smoke-tested 150 sitemap URLs locally. The new live workflow verifies the production sitemap, register form, media files, video responses, brochure downloads, and anonymous admin access after deployment.

### Supabase baseline

At audit time the public media bucket held 276 objects totaling 254.20 decimal MB: 271 images (204.32 MB), four PDFs (39.00 MB), and one video (10.87 MB). The three private buckets had no objects.

For 6 December 10:43 UTC through 7 December 10:43 UTC, Storage gateway logs showed approximately 352 public media GETs and 284.91 MB of recorded response bodies. Of that, 215.29 MB was Cloudflare cache HIT and 69.63 MB was non-HIT. Four responses lacked Content-Length, so the log byte total is an approximation rather than the Supabase billing figure. The content-type aggregation from an adjacent query was 239.24 MB images, 31.99 MB video, and 13.80 MB PDF. No cache-busting query strings were observed.

The same window showed about 892 requests to /rest/v1/courses, 795 to /rest/v1/batches, 794 to /rest/v1/settings, 177 to /rest/v1/testimonials, and 161 to /rest/v1/portfolio. Most PostgREST responses lacked a Content-Length value in these logs, so API transfer bytes cannot be reliably reconstructed from them.

The largest image request was 1786290945897-ewbdy9.jpg: 46.57 MB across 18 GETs. That image already had a local optimized mapping before this change; logs show most of its requests came from Google Images or Google search referrals. Old direct image URLs can remain in search results even after the website switches its references.

## Prepared and verified file sizes

| Media | Files | Original bytes | Replacement bytes | File-byte reduction |
| --- | ---: | ---: | ---: | ---: |
| Public images over 250 KB | 109 | 184.56 MB | 17.25 MB | 90.7% |
| Homepage poster | 1 | 0.29 MB | 0.16 MB | 45.7% |
| Homepage videos | 3 | 24.62 MB | 4.64 MB | 81.2% |
| Brochure PDFs | 12 | 79.49 MB | 78.07 MB | 1.8% |
| **Total reviewed** | **125** | **288.96 MB** | **100.11 MB** | **65.35%** |

Image conversion used Sharp with WebP at a maximum of 1600 px for normal images and 1920 px for named banners. The target was 150 KB or 250 KB respectively where achievable at quality 70 or higher. Existing 12 local optimized images were reused where their source URL was already mapped. Every new WebP was decoded and checked for dimensions and transparency. The 290 KB homepage poster became 157 KB. Both existing local videos and the Supabase hero video were re-encoded with H.264/AAC, and their durations were checked. The Supabase video fell from 10.87 MB to 2.22 MB.

All 12 brochures were processed with Ghostscript and checked for page count, extracted text, and URL annotations. One remote PDF fell from 11.76 MB to 10.33 MB. Three remote PDFs were already compressed; byte-identical versioned copies were placed on the existing website host so course PDF clicks no longer use Supabase Storage. Eight existing local PDFs saved less than 5% and keep their originals.

Existing upload code already compresses new admin images in the browser into full, medium, and thumbnail WebP variants with a 30-day cache. The site already uses responsive Next images and lazy loading for ordinary cards and galleries; the first hero stays eager. This change also delays the homepage carousel video source until Play or a slide selection. Course PDF markup remains absent until its modal is opened.

All optimized public assets use content-derived filenames and the existing 30-day immutable Cache-Control rule. Navigation links no longer prefetch unvisited routes. React request memoization deduplicates parallel site-settings and course-list reads. Public course lists omit 30.8 KB of detail-only about/syllabus content per complete catalog query; blog listing reads omit 128.1 KB of article bodies per complete listing query. Detail pages still request their full records.

## Expected bandwidth effect

The 109 candidate image sources accounted for about 209.66 MB of the sampled 239.24 MB image response bodies, but 46.57 MB came from the already-mapped image that is still requested directly through its old public URL. Newly mapped image paths represented approximately 163.09 MB in that window. The mapped video and brochure represented another 45.79 MB. If those requests originate from the website and demand stays similar, up to roughly 208.9 MB of the 284.9 MB sampled daily Supabase media egress could move to the existing website host. That is a model, not a measured post-deployment result. Direct requests to old Supabase URLs, including Google Images traffic, continue until external links and search results change.

The stronger result is at the asset level: images that use the new copies transfer 90.7% fewer bytes. Cached and uncached Supabase egress, total API requests, and actual per-page transferred bytes must be compared over a full 24-hour window after deployment. The preparation run itself downloaded source files once and therefore temporarily increased Supabase egress during migration.

## Verification and remaining limits

GitHub Actions ran the conversion with no service-role key, confirmed source sizes and output formats, validated video duration and PDF text/pages/links, then passed the Next.js production build. The original Supabase objects and original local files remain intact. A production workflow waits for the new versioned asset before checking every sitemap URL, asset HEAD responses and cache headers, representative image decoding, video responses, all four remotely hosted PDF downloads, the seven-field register pages, invalid registration rejection, and anonymous admin access.

Authenticated admin editing and a valid admission submission cannot be safely exercised against production without creating live data. The browser layout and image appearance should be reviewed in a normal browser; automated format and build checks cannot fully judge visual quality. No actual after-deployment egress reduction is claimed until the next comparable 24-hour log window.
