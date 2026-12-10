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
