# PR #8 pre-deployment safety review (10 December 2026)

## Integrity and privacy
- `shreya-media` private R2 bucket: managed public access disabled; zero enabled custom domains.
- Full copy: 294/294 public objects, 256,142,050 bytes, each SHA-256 verified after R2 download. Receipt: GitHub Actions run 48542538208, artifact `r2-private-full-receipt`.
- Read-only Supabase `storage.objects` check after migration: 294 original `media` objects, 256,142,050 bytes. No original was removed.
- Missing R2 object: same-domain route returns HTTP 307 to the retained Supabase original with `Cache-Control: private, no-store`. Local Worker preview run 48551854383 passed the fallback, image SHA-256, image/video byte ranges and PDF response.

## Cache and authorization
- Public Worker gateway tests: 11/11 passed. Auth cookies and Authorization headers bypass named cache; admin pages and registration POST bypass; only HTTP 200 from admin-only revalidation triggers a purge.
- Private, no-store, no-cache, Set-Cookie and sensitive Vary responses keep their original headers and are not promoted to public cache.
- Live anonymous smoke passed once: `/register` HTTP 200 with seven fields, `/admin/employer-staff-requests` HTTP 307, unauthorized `/api/admin/revalidate` HTTP 401, invalid `/api/registrations` HTTP 400.
- A later premerge probe received HTTP 503 on two `/register` attempts. This intermittent error is on the existing production Worker, before PR #8 is deployed. It remains a deployment risk and must be compared against post-deploy 500/503 checks.
- A real authenticated admin session cannot be exercised without an admin test account. The branch tests verify its cache bypass and the existing admin authorization code is unchanged.

## Rollback
- Pre-cutover source commit `38dd1bc545d543ff2306b457ee476537fa6c5ccb` is preserved as branch `safety/pre-r2-cutover-2026-12-10`.
- PR #8 adds no Durable Object migration or lifecycle change, preserving Cloudflare's prior-version rollback path. See `reports/R2_ROLLBACK_PLAN.md`.
- The private R2 bucket and all Supabase originals remain available during rollback.

Production merge and deployment remain pending explicit approval. Supabase egress reduction and any new HTTP 500/503 rate can only be measured after deployment.
