# Urgent R2 image and navigation audit — 11 December 2026

## Production scope and safety

Production remains on `main` commit `0ef4320807227dff02562a68de82c36df185bec7`; this audit did not deploy. PR #9 remains draft and unmerged. The private `shreya-media` bucket and its lifecycle were not changed. Supabase `media` still contains **294 originals, 256,142,050 bytes** (read-only check on 11 December). No database records, schema, authentication or RLS policy changed.

The R2 cutover occurred on **10 December 2026 at 18:51:13 IST**. The Cloudflare error window below is **10 December 06:35 IST to 11 December 06:35 IST**. [Read-only Cloudflare audit and full event artifact](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48688723167) contain all 294 events with UTC timestamps, status, method and sanitized URL. Image optimizer URLs retain their exact `url`, `w` and `q` parameters; other query values are redacted to avoid leaking user or tracking data.

| Status | Before cutover | After cutover | Total |
| --- | ---: | ---: | ---: |
| 404 | 46 | 245 | 291 |
| 400 | 2 | 1 | 3 |

**Confirmed image failure:** 193 of the 245 post-cutover 404s were `/_next/image?url=%2Fr2-media%2F...`. Example: `https://shreyacreation.com/_next/image?url=%2Fr2-media%2F1783527114529-jmf764.jpeg&w=1080&q=80` returned 404, while `/r2-media/1783527114529-jmf764.jpeg` returned 200 with `image/jpeg` and 113,723 bytes. A second direct R2 image returned 200 with 132,467 bytes. This isolates the failure to passing Worker-served R2 media through the Next/OpenNext image optimizer; the copied objects are present. The first image optimizer 404 in the window was 10 December 19:06:45.724 IST; the last sampled one was 11 December 04:15:44.924 IST. [Direct path probes](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48692790078) reproduce 200 versus 404.

Seven post-cutover 404s requested hashed `/_next/static/` JS/CSS files. The logs prove those URLs were unavailable at those request times; they do not establish whether an older open tab, stale HTML or a current asset mismatch supplied the references. The remaining 45 post-cutover 404s include missing legacy URLs and automated probes. Before cutover, eight 404s were the `r2-cutover-2026-12-10.txt` probe, with other missing legacy URLs including `/favicon.ico` and `/contact-us`.

All three 400s were `POST https://shreyacreation.com/api/registrations`: **10 December 18:34:27.953 IST**, **18:41:15.679 IST** (before cutover) and **18:51:40.148 IST** (after cutover). The route returns 400 for malformed JSON or invalid form values. Cloudflare did not log request bodies or the response error text, so the exact invalid field cannot be reconstructed. These were handled responses, with no logged runtime exception.

## Production browser baseline

[Playwright evidence and screenshots](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48690574082) cover all **155 sitemap pages on mobile Chromium** and 10 key desktop pages. The test scrolled visible images, waited for decoding or a six-second bound, checked `naturalWidth`, collected image network failures and measured client navigation. All 165 page loads returned 200 and none had a navigation error, but that was insufficient to establish image correctness.

| Browser metric | Current production |
| --- | ---: |
| Visible image elements inspected | 883 |
| Decoded within check | 576 |
| Failed or still undecoded | 307 |
| Pages with at least one undecoded image | 86 |
| Pages with image HTTP/network failure | 82 |
| Median / p95 page check elapsed | 1,853 / 9,468 ms |
| Median / p95 HTML response end | 818 / 2,058 ms |

Of the 263 mobile image elements flagged, 220 were `/_next/image` R2 URLs, six were direct Supabase-source optimizer URLs on the 2027 course landing, and 37 were local `/optimized-media/` optimizer URLs still undecoded at the bound. The latter 37 had no recorded HTTP error and are classified as slow or incomplete, rather than confirmed 404s. The desktop crawl found another 44 failed or undecoded elements.

Measured desktop client navigation in the production browser: `/courses` 1,840 ms with eight RSC responses, `/shop` 2,009 ms with one, `/portfolio` 1,876 ms with ten, and `/register` 466 ms with one. These are CI-browser timings, not Patna-user latency. Page check elapsed includes image scrolling and decoding, so it is not a pure navigation metric.

## Worker CPU and repeated data requests

A complete four-hour [Cloudflare CPU audit](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48690246026) returned 647 Worker events from 10 December 18:56–22:56 IST. Among events with CPU measurements, 169 page/other requests averaged 212.6 ms (p95 645 ms), 211 RSC requests averaged 67.3 ms (p95 259 ms), and 203 image optimizer requests averaged 1.0 ms (p95 4 ms). Rendering and RSC, not the failing image endpoint's CPU, are the main measured Worker CPU costs.

Supabase edge logs for the post-cutover portion of the 24-hour window show **640 identical settings chrome projections**, **639 identical `courses?select=is_addon` reads**, and **630 identical active-batch seat reads**. These server-side requests originate from `supabase-js-node`; they are not browser-side duplicate calls. The current root layout reads these values for page chrome, so each uncached render can cause three PostgREST requests. PR #9's public-response cache remains draft as instructed; batch seat counts must stay current. Supabase edge-log `content_length` is absent for most PostgREST responses, so these counts cannot be converted into billed bytes. The separate 24-hour billed egress comparison remains pending owner usage data.

## Draft hotfix and local after-check

[Draft PR #10](https://github.com/Krishnamurari7/shreya_creations/pull/10) is independent of PR #9. It:

- Sends legacy R2 images directly through the private Worker route, bypassing the broken Next optimizer.
- Uses `-thumb.webp` up to 400 px, `-medium.webp` up to 800 px and `-full.webp` above 800 px for versioned uploads. The Supabase audit found all **18** `-full.webp` objects have both companions. Direct R2 probes of one set returned 200 for 37,798, 89,326 and 139,618 bytes.
- Serves already compressed local WebP assets directly; a 201,224-byte example returned 200 from `/optimized-media/`.
- Routes the 2027 course landing images and portfolio lightbox through the same media resolver.
- Limits automatic RSC prefetch to the first two visible course cards and first four shop/portfolio cards; main navigation links retain their current behavior.

[Final OpenNext build, responsive-loader test and local Playwright run](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48693008151) passed on commit `c2094457b97802f119b48022986f430c5e9e2700`; the report-only follow-up commit does not alter application code. Six local seed pages emitted **44 direct R2 image tags** and **20 direct prepared WebP tags**, with no `/_next/image` URL for either class. On four local mobile/desktop journeys, **37/37 images at `/r2-media/` URLs decoded**, three prepared WebP images decoded, and no R2 optimizer URL or image network error was observed. The local Next server has no R2 binding and its existing media route redirects missing objects to Supabase with HTTP 307; these local decodes prove direct URL generation and browser rendering, not that the local bytes came from R2. The production direct-R2 probes above separately prove that representative objects exist and are served from the private bucket. The final local mobile visits completed in 1,250 ms for `/courses/basic-boutique-course` (two RSC responses) and 3,464 ms for `/courses` (three RSC responses). Desktop `/shop` completed in 1,883 ms (five RSC responses) and `/portfolio` in 1,824 ms (six RSC responses). Production has different data and geography, so these are functional evidence rather than a percentage improvement claim.

| Comparison | Production before | Hotfix in local browser | Production after |
| --- | --- | --- | --- |
| Confirmed R2 optimizer failures | 193 in the inspected 24 h | 0 emitted; 37/37 tested `/r2-media/` images decoded locally through fallback | Pending approved deployment |
| Prepared WebP delivery | Several images undecoded within six seconds | Direct URLs; 3/3 tested decoded | Pending approved deployment |
| Client navigation | 466–2,009 ms in four selected journeys | Local page checks 1,250–3,464 ms (different environment) | Pending approved deployment |
| Worker CPU / Supabase egress | Baseline above | Cannot be inferred from local Node/Playwright | Pending approved deployment and 24 h observation |

The 2027 landing requires a live course record and therefore was not renderable in the seed-only local server; the production browser baseline identified its direct `next/image` URLs, and the PR changes those call sites to the shared R2-aware image component. Signed-in admin upload/cache invalidation were not repeated because owner credentials were unavailable. These remain required post-deployment checks.

**Deployment gate:** No merge or deployment has been performed. After explicit approval, verify all 155 pages again in a real browser, the 2027 landing, registration and authenticated admin flows; compare 404/500/503 and CPU telemetry; then collect a full 24-hour billed Supabase cached/uncached egress sample. Roll back to production version `5791dacf-5235-4abb-9847-a8c649f10509` if critical errors increase.
