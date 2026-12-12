# Draft PR #9 performance verification

This report records public-safe release checks for the draft branch. Detailed Cloudflare operational telemetry is reviewed privately and is not stored in this public repository.

## Scope

PR #9 is based on the current production main containing PR #10's responsive WebP and private R2 image fixes. It remains a draft. No production merge or deployment, bucket lifecycle change, paid service, database or RLS change, or media deletion has been made for this phase.

The draft narrows public Supabase reads to approved fields, deduplicates concurrent anonymous reads, and caches only exact public settings/page projections and published-course GET responses in private R2 for ten minutes. Authenticated, private, no-store, error, admission and batch-seat responses bypass this cache. Admin revalidation rotates the cache generation; cleanup is confined to the public response-cache prefix. The private R2 media path and its fallback remain unchanged.

The shared site chrome no longer reads live batch seats on every route. The homepage still reads live batch data for the banner. The public YouTube route now reads the small settings chrome projection instead of the full settings row.

## Verification

- Source comparison confirmed the PR #10 responsive image loader, shared image component, course and shop card image behavior, gallery image behavior, R2 media route, fallback and binding are preserved.
- Branch-only tests cover cache admission, private/no-store bypass, cold-request deduplication, expiry, admin invalidation and media-key preservation. Next/OpenNext builds and Wrangler dry-run have passed.
- A low-concurrency public sitemap crawl fetched all 155 published pages successfully. Local mobile and desktop browser checks decoded 37 of 37 visible private-R2 images. These checks are read-only and do not prove that every authenticated function in the undeployed draft works.
- The owner reports that current production admin login, content save and persistence, public refresh, image upload and display, and valid registration all passed with an authorized account. Credentials were not shared.
- The 294 original Supabase media files were matched by name and size to the migration manifest. They remain intact; additional media has since been uploaded. R2 remains private.
- A rollback source branch points to the current PR #10 production main commit. The draft branch's production deploy guard remains enabled.

## Release limits

Public browser navigation tests may observe Cloudflare Speed Brain cache-miss prefetch responses. Those are counted separately from real navigation failures. Private operational review of application errors and Worker CPU-limit errors is still incomplete, so this draft is not ready for production approval.

The owner-provided Supabase Usage values are billing-cycle totals, not matched before-and-after 24-hour billed cached/uncached egress. The 50–60 MB/day uncached target cannot yet be verified. No additional Supabase log queries were needed for this review.

Do not merge or deploy this draft without a completed private error diagnosis, final branch tests and the owner's explicit production approval.
