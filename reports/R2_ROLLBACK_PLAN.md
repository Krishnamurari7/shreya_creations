# R2 cutover rollback plan (10 December 2026)

Pre-cutover production source: `38dd1bc545d543ff2306b457ee476537fa6c5ccb`.
Preserved GitHub branch: `safety/pre-r2-cutover-2026-12-10`.

The cutover adds only an R2 bucket binding and a named Worker cache. It does not
add or remove Durable Object classes or migrations. All 294 original Supabase
`media` objects remain in place, so the old Worker can still serve them.

If the live smoke test finds critical 500/503 errors, broken admission/admin
flows, or missing media:

1. In Cloudflare Workers & Pages → `shreyacreations` → Deployments, select
   the last production deployment built from commit `38dd1bc...` and choose
   **Rollback**. Cloudflare serves that prior Worker version again.
2. Verify `/register`, `/courses`, the admin login gate, one image, one video
   and one PDF. Keep the private R2 bucket and Supabase originals intact.
3. Revert PR #8's merge on GitHub `main` so the next connected build does
   not redeploy the R2 cutover. The preserved branch has the exact pre-cutover
   source if GitHub's Revert action is unavailable.
4. Compare new Supabase and Cloudflare error logs before attempting a revised
   cutover.

Cloudflare's rollback depends on the prior deployment remaining in its version
history. No production rollback is executed as part of this plan.
