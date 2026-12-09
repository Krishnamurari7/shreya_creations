# Urgent Supabase egress audit — 9 December 2026

## Scope and evidence

This audit covers the public Next.js site, public Supabase reads, admin cache refresh paths, and the public `media` bucket. No database schema, registration form, authentication, RLS policy, hosting, DNS, or existing media object was changed. Private or user-specific responses remain outside the public cache.

User dashboard figures for 7 December: Storage egress **585.315 MB**, PostgREST egress **456.184 MB**, and cumulative uncached egress **3.03 GB of 5 GB**. Supabase gateway logs were sampled separately for **8 December 14:30 UTC to 9 December 14:30 UTC**; those logs are not a billing ledger and do not include reliable PostgREST response byte lengths.

| Public GET pattern in sampled 24 hours | Requests | Finding |
| --- | ---: | --- |
| `settings?select=*` | 589 | Every public route read the entire 304,784-byte settings JSON through the root layout. |
| Published course list | 596 | Root settings read also fetched the full course list solely to count courses. |
| Next active batch | 589 | Root settings read fetched the batch on every render. |
| Testimonials | 134 | No persistent shared cache configured. |
| Portfolio | 99 | Public getter already used `unstable_cache`, but OpenNext had no persistent incremental cache backend. |
| Trust stats | 93 | No persistent shared cache configured. |
| FAQs | 72 | No persistent shared cache configured. |

The settings row is approximately **304.8 KB** as JSON; its `pages` column is **300.8 KB**. All non-page settings fields together are approximately **4.05 KB**. At 589 GETs/day, the old settings payload corresponds to about **179.5 MB/day** before transport compression. A compact chrome read at the same request count would be about **2.38 MB/day**, a **98.7% payload reduction** for that read. Actual bytes will differ with HTTP encoding and traffic. The complete published course list is about **19.1 KB** for 11 rows; a published `is_addon`-only read preserves the visible count while transferring far less data.

Root layout and page content called the same public settings getter; React request memoization usually deduplicated those calls within one render. The main duplication was **across requests and Worker isolates**, because the existing `unstable_cache` had no persistent OpenNext cache backend. Public UI timers are for animation or analytics; the audit found no repeated Supabase polling in public client components. Public client components submit forms but do not fetch settings or course catalogs directly.

## Changes prepared in PR #5

- The root layout now reads public scalar fields plus only the boutique navigation and CTA JSON fragments. It no longer reads the full `settings.pages` document.
- Pages request their own CMS keys through PostgREST JSON path projections. The home page requests home content, popup, and custom-page summaries; admission and other pages without CMS content use the small chrome read.
- The root's course count uses published `is_addon` flags instead of the full course catalog.
- Anonymous public catalog, detail, testimonials, FAQ, trust, batch, blog, and policy reads are request-deduplicated and marked for shared cache. Admin, admissions, checkout, and authenticated student reads are excluded.
- Admin content and policy saves now trigger the same protected public cache revalidation used by other CMS editors. The revalidation response is `private, no-store`.

The verified production impact depends on an OpenNext persistent incremental cache. [OpenNext recommends R2 for this cache and a Durable Object tag cache for on-demand revalidation](https://opennext.js.org/cloudflare/caching). That binding is a later stage after the owner's bucket exists; without it, page-scoped queries still reduce payload size, but public GET counts may not yet fall.

## Storage and R2 stage

The sampled 24-hour public Storage GETs totaled **414 requests / 127.30 MB logged**, including **105.93 MB cache HIT** and **21.37 MB non-HIT**. The largest old JPG URL generated **64.68 MB** from 25 requests; Google referrals accounted for 20 requests and 51.75 MB. This URL is already mapped to a compact local file on the website. Direct Google or bookmarked requests to the old Supabase URL will continue while originals remain public.

The `media` bucket currently has **294 public objects / 256.14 MB**. A non-destructive migration manifest and script are prepared. The script first copies representative WebP, MP4, and PDF files into a **private R2 bucket**, downloads them back, and compares byte length and SHA-256. The full run repeats those tests before copying the remaining objects. Neither phase deletes or overwrites Supabase originals. Production references will change only after the R2 test and full copy verify. A Worker route on the existing website domain can serve private R2 objects, so no DNS change or public `r2.dev` endpoint is required. [Cloudflare documents Worker access to private R2 buckets](https://developers.cloudflare.com/r2/get-started/workers-api/).

## Verification and after measurement

The branch passed the Next.js production build in [GitHub Actions run 48329339382](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48329339382). The migration script's dry-run, byte-inventory validation, and second build run are pending. The production after figures must be measured over a comparable 24-hour window following deployment; neither a projected reduction nor the pre-deployment dashboard total is a measured after result. The target of **under 70 MB/day uncached egress** is not guaranteed while external clients request old Supabase public URLs and until the persistent cache and R2 copy are active.

A valid admission submission would create live production data. Form validation and unauthorized admin guards can be tested without mutation; authenticated saves and a valid submission require a safe test account or owner-approved test record.
