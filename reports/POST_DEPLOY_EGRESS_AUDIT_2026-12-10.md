# Post-deployment Supabase egress audit — 10 December 2026

## Production state

PR #8 is live on `main` at `0ef4320807227dff02562a68de82c36df185bec7`. The private Cloudflare R2 bucket `shreya-media` has 294 migrated objects (256,142,050 bytes), individually checked by SHA-256 during migration. The Supabase `media` bucket still contains **294 originals and 256,142,050 bytes** as verified again on 10 December. No database records or RLS policies were changed in this audit.

The production Worker configuration has `observability.enabled = true`. The Cloudflare API token available to the read-only audit workflow returned HTTP 403 for both deployment metadata and Observability, so CPU time, runtime exceptions, and historical 500/503 cause cannot yet be verified through that API. The site crawl and Supabase logs below are independent of that API limitation.

## Comparable four-hour Supabase edge-log windows

Pre-cutover: 10 December 2026, 09:26–13:26 UTC. Post-cutover: 13:26–17:26 UTC. These are request counts from Supabase edge logs, **not billed egress bytes**. Traffic and automated tests may differ between windows.

| Endpoint group | Before | After | Change | After 5xx |
| --- | ---: | ---: | ---: | ---: |
| Public Storage media | 357 | 11 | −96.9% | 0 |
| Settings | 704 | 183 | −74.0% | 0 |
| Courses | 603 | 191 | −68.3% | 0 |
| Batches | 466 | 127 | −72.7% | 0 |
| Other PostgREST | 590 | 253 | −57.1% | 0 |

Public Storage cache HITs reported by the edge log: 88 before, 7 after. A few legacy direct Supabase URLs remain indexed externally and can still be requested. Original Supabase media is intentionally preserved.

## Public rendering and remaining work

A low-concurrency production sitemap crawl covered 155 URLs and observed **zero HTTP 500/503 failures**. It found direct Supabase media URLs in HTML attributes on 128 pages: mostly social metadata, plus responsive image variants on the 2027 course landing page. Source-controlled fixes for those references are prepared on `codex/postdeploy-egress-fixes`; they are **not deployed**.

The remaining repeated PostgREST pattern is root-page chrome: anonymous settings, published-course count, and active batch reads. The branch adds a 10-minute response cache in the existing private R2 bucket for only these known public anonymous GETs, with a 512 KB response cap. Authenticated requests, cookies, writes, full `settings.pages` reads, private/no-store responses, and errors bypass it. Admin revalidation bumps a generation key before page purge. R2 failures fall back to Supabase. Unit tests cover hits, expiry, private/no-store bypass, failure fallback, and generation invalidation. This cache has not been exercised on production and needs an approved deployment before a real-world before/after can be measured.

## Verification limits and next measurements

- Signed-in admin upload and live cache invalidation need an admin-controlled session; the owner said the manual test is currently unavailable. No credentials were requested or used.
- Cloudflare API needs Account Workers Metadata Read-Only and Workers Observability Read permissions. The owner plans to update the token; do not expose it.
- A complete post-cutover 24-hour window ends **11 December 2026 about 18:56 IST**. Supabase logs omit reliable response bytes for PostgREST; obtain billed cached and uncached egress from Supabase Usage after 19:00 IST and compare an equally long pre-cutover window. The owner plans to send the dashboard values. The goal of <70 MB/day remains unverified.
- The rollback branch `safety/pre-r2-cutover-2026-12-10` points to the previous stable source. No additional merge or production deploy is authorized for this audit.

## Follow-up safety review — 11 December 2026 IST

- The owner updated the Cloudflare token. Read-only deployment metadata and Observability API calls now return HTTP 200. The active deployment was `d15c5268-40fa-4fe4-b641-ea1b13344ea8`, version `5791dacf-5235-4abb-9847-a8c649f10509`, at 100% traffic. See [API verification run](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48605279611).
- Cloudflare telemetry found 20 HTTP 503 events in the prior 24 hours. All 20 occurred **before** the 10 December cutover, between 11:09 and 13:06 UTC, and had `exceededCpu` outcome. No 500/503 event appears after the 13:21 UTC active deployment in that window. In a four-hour post-cutover sample, 486 invocations were `ok`, 10 `canceled`; average CPU was about 135 ms, p95 502 ms, maximum 1125 ms for the `ok` group. See [telemetry run](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48618496993). These are invocation metrics, not Supabase egress.
- The R2 bucket lifecycle API returned HTTP 200. The bucket currently has only its default multipart-abort rule; **no response-cache expiry rule has been applied**. PR #9 deletes expired response-cache objects on access, strictly under `site-public-data-cache/v1/data/`. Before PR #9 is allowed to serve production traffic, add an R2 lifecycle rule for **that exact prefix only**, expiring objects after one day. Reviewed command: `npx wrangler r2 bucket lifecycle add shreya-media expire-public-data-cache site-public-data-cache/v1/data/ --expire-days 1`. Verify with `npx wrangler r2 bucket lifecycle list shreya-media`. Do not run an unscoped rule; media keys and the generation marker must remain untouched. Cloudflare documents prefix-scoped lifecycle rules and one-day expiration. The rule is a production bucket change and was intentionally **not applied** without approval.
- Cache admission now requires exact anonymous credentials and exact approved settings/course field projections. `customPages` (which can hold unpublished drafts), batch seat queries, writes, authenticated requests, private/no-store/error responses, and unknown columns bypass the cache. The approved settings and course projections were matched exactly against live Supabase PostgREST request logs.
- Database check: 11 published courses, none marked `coming_soon`; zero active future batch rows. Batch seats are never cached in R2, and the only source mutation path is the signed-in batch admin page, which purges public HTML after changes. Admin UI now warns if purge fails. No seat count can be checked against a live active batch until one exists; this change does not create one.
- Supabase `media` bucket still contains all **294 files / 256,142,050 bytes**. No database or RLS migration is part of PR #9.
- The signed-in upload and real admin cache invalidation test remains pending because an admin session is unavailable. A full 24-hour **billed** cached/uncached Supabase egress comparison remains pending until after 11 December 2026, 19:00 IST, when the owner plans to share Usage figures. Neither condition can be inferred from edge request counts.

PR #9 remains draft. No merge, Worker deployment, or R2 lifecycle mutation has been performed for this follow-up.


## Draft PR #9 preparation — 12 December 2026 IST

This section supersedes the older production and release-gate statements above. PR #10 is now live on `main` at `11500d57eb5db60459cf92fa3fe009ddba488fc6`. PR #9 was merged **into its draft branch only** against that exact main commit, preserving the responsive WebP/direct private R2 image hotfix. It remains draft and unmerged. No production deploy, bucket lifecycle change, paid service, database/security change, or media deletion occurred in this phase.

The draft limits R2 response caching to exact anonymous public settings/page projections and published-course queries. It rejects extra fields or filters, sessions/cookies, writes, batch seats, error responses, `Set-Cookie`, `private`/`no-store`/`no-cache`, `Vary: *` or authorization/cookie variance, and `Pragma: no-cache`. Eight concurrent identical cold reads share one origin fetch in the unit test. An admin revalidation rotates the cache generation, and previous-generation keys under `site-public-data-cache/v1/data/` are cleaned in bounded batches; expired keys are removed on read. The private bucket's `media/` objects are outside that prefix. Cleanup is best effort and bounded; unused expired keys may remain until later invalidation or access. No lifecycle setting was changed, and a lifecycle rule is not a prerequisite for public freshness because the generation key prevents stale reads.

The current production browser baseline is [the PR #10 verification run](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48697355896): all 155 sitemap pages rendered on both mobile and desktop with zero image HTTP/network errors and zero navigation errors. The initial bounded decode pass marked 109 of 1,431 visible image elements incomplete, concentrated on 21 pages; a [slower focused recheck](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48823904380) decoded **286/286** images across those 21 pages with zero network failures. Production client navigation in that browser measured /courses 1,005 ms, /shop 1,071 ms, /portfolio 879 ms, /register 453 ms. These are CI browser measurements, not real-user percentiles. In the immediate verification telemetry sample, page/other p95 CPU was 341 ms and RSC p95 CPU was 84 ms. The 18 HTTP 503 events occurred at 02:22–02:23 UTC **before the hotfix Worker became active**; a [later read-only error audit](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48824879533) found no 503 in the post-crawl and quiet windows through 11 December 16:26 UTC. The earlier 503s had outcome `ok` and CPU 0–2 ms, so they are not evidence of an exceeded-CPU exception in the hotfix.

A read-only Supabase log query for 11 December 02:24 UTC through 12 December 02:24 UTC counted **981 PostgREST log entries and 37 Storage log entries**. These counts cannot be converted into billed transfer bytes; the matching pre-period has aged out of the available logs. The Supabase connector does not expose the Usage billing counters. Actual matched 24-hour cached and uncached egress values are still needed from the owner's Supabase dashboard before the <70 MB/day target can be judged. The `media` bucket was rechecked at **294 original files / 256,142,050 bytes**.


The root layout no longer fetches a live batch row for every route. A repository-wide check found that only the homepage `NextBatchBanner` consumes `nextBatchDate`/`nextBatchSeats`; the homepage now reads the batch once per render and continues to display live seat data. The earlier production audit observed 630 identical batch reads in its post-cutover sample, so this removes one origin query from non-home public renders when deployed. The exact request and CPU savings require production measurement; no active future batch exists today for a live seat-count comparison.

The draft CI runs cache security tests, origin projection probes, Next/OpenNext builds, Wrangler dry-run, local media render checks, and mobile/desktop Playwright. A live signed-in admin upload and cache invalidation test still needs an authorized admin session; anonymous authorization boundaries and invalid-input registration checks do not prove successful submission. An attempted draft CI step to print authenticated Cloudflare telemetry was rejected by automatic approval review because operational error paths and timestamps would enter GitHub Actions logs. That step was not installed or run; the unused script was removed. Production telemetry should be reviewed through an approved private channel instead.

[Draft PR #9](https://github.com/Krishnamurari7/shreya_creations/pull/9) remains a review artifact. Do not merge or deploy it until the remaining release gates are completed and the owner gives explicit production approval.


## Owner-verified production checks and final PR #9 safety review — 12 December 2026 IST

The owner reports successful tests using an authorized admin account: admin login, content save and persistence, public content update, cache refresh, image upload and display, and a valid registration submission. These are **owner-verified production results**; the audit did not receive credentials, create an admission, or replay private actions.

A read-only Supabase Storage query found **297** current `media` objects totaling **256,448,828 bytes**. Compared by name and recorded size with the original migration manifest, **all 294 original files / 256,142,050 bytes remain present and unchanged in size**. Three additional files total 306,778 bytes. No objects were deleted or altered by this review. Content hashes of the originals were verified during the earlier migration; this check compares present names and sizes.

PR #9 remains draft against PR #10 production `main` commit `11500d57eb5db60459cf92fa3fe009ddba488fc6`. A rollback source branch, `safety/pre-pr9-2026-12-12`, now points to that same commit. The confirmed PR #10 Worker version is `ba466412-14ac-4d07-820a-2883f7d98c59` from the production verification run. The draft and main trees have identical blobs for the responsive image loader, shared optimized image component, course/shop cards, portfolio gallery and shop browser. The 2027 course page differs only in using the existing media resolver for schema image URLs. Private R2 binding and `media/` route remain unchanged.

Cache review: exact anonymous public field projections only; no sessions, private responses, draft custom pages, admissions or batch-seat reads enter the **public response cache**. The large `customPages` fragment can contain unpublished drafts, so its existing private, server-side Next cache is retained and cleared by the admin `site-content` tag; this prevents a large origin fetch on every homepage render without exposing drafts publicly. Unknown `Vary` headers now fail closed; the live approved PostgREST responses vary only on `Accept-Encoding`. Cache keys are under `site-public-data-cache/v1/data/`, while delivery reads only `media/`. Admin saves rotate the public cache generation before HTML purge. Unit tests cover cold-read deduplication, expiry, invalidation, private/no-store bypass and media-key preservation. [Final branch CI](https://github.com/Krishnamurari7/shreya_creations/actions/runs/48937060306) passed after the policy and private-fragment corrections: 19/19 tests, four live public projection probes, Next/OpenNext builds, Wrangler dry-run, six local render routes, and four Playwright journeys with 37/37 R2 images decoded.

Owner-supplied Supabase Usage totals on 12 December are 3.482 GB uncached and 1.745 GB cached, compared with 3.030 GB and 1.440 GB on 9 December. The increases are 452 MB and 305 MB across a mixed pre/post-cutover period. They do not establish an exact 24-hour billed rate or verify the new **50–60 MB/day uncached** goal. No additional Supabase log queries were run in this review.

A new private Cloudflare telemetry read remains pending. The repository is public; automatic approval review rejected even sanitized aggregate output to GitHub Actions logs because that is not a private review channel. No raw or aggregate Worker telemetry was exported there. The owner has been asked for 24-hour aggregate 400/404/500/503 counts, CPU p95, exceeded-CPU and exception counts without URLs, timestamps or credentials. CI is complete. Fresh private Cloudflare aggregate telemetry and a matched 24-hour billed egress window remain unavailable; those limits must be explicit in the production approval request. No production merge/deploy, bucket lifecycle change, paid service, database/RLS change or media deletion occurred.


## New production health finding — 12 December 2026 IST

The owner supplied **sanitized Cloudflare Observability aggregates for the last 24 hours**: HTTP 404 **235**, HTTP 500 **103**, HTTP 503 **8**, HTTP 401 **4**; HTTP 400 was not listed. Worker CPU p95 was **427 ms**. The outcome query showed **2,060 OK** and **30 canceled** events, with no `exceededCpu` or exceptions observed in the returned sample. Cloudflare warned that the outcome query was incomplete, so zero runtime exceptions **cannot be confirmed**. The 500/503 counts are material and were not present in the previously checked quiet window; their causes and route categories remain unknown from aggregates alone. The owner also observed a “Latest Build Failed” warning, whose failed stage/error is pending. Do not treat draft PR #9 as production-ready or request deployment approval until these are explained.

Automatic approval review rejected writing even sanitized **authenticated** Cloudflare telemetry to this public repository's Actions logs. That method was not run. The owner has been asked for a private, category-only 500/503 breakdown and a sanitized build error. A separate sequential, read-only crawl of the **public sitemap** is running at low concurrency; it emits aggregate HTTP results only, uses no Cloudflare credential, and makes no production changes. Avoid further Supabase log queries.
