# Supabase egress optimization report

Pre-deployment audit and local implementation prepared on 1 December 2026. At that point, the production bucket and database references had not been modified or deleted.

## Scope and baseline

The audit covered all 150 public sitemap URLs with a local production-build HTTP smoke test, every compiled admin route, the image and upload call sites in `src`, the `media` bucket inventory, and the last 24 hours of Supabase Storage gateway requests. Authenticated admin editing was not exercised against production because that would write live data.

| Metric | Before |
| --- | ---: |
| User-reported monthly cached egress | 6.02 GB of 5 GB Free Plan allowance |
| `media` bucket | 240 objects, 250.80 decimal MB (239.18 MiB) |
| Images in `media` | 235 objects, 191.62 MiB |
| Images over 500 KB | 66 (71 objects over 500 KB including non-images, per owner audit) |
| Last 24h public `media` GETs | 677 |
| Last 24h cached public `media` bytes | 738.61 MB |
| Last 24h uncached public `media` bytes | 68.72 MB |

The 24-hour request figures are from `edge_logs` for `GET /storage/v1/object/public/media/*`, grouped by path, `cf_cache_status`, and response `content_length`. They are a sample of Storage traffic, not the organization's billing total. The observed 677 requests had no query string, so cache-busting URL parameters were not a measured cause.

| Content type, last 24h | Cached | Uncached | Total |
| --- | ---: | ---: | ---: |
| Video | 412.97 MB | 0 | 412.97 MB |
| Images | 256.64 MB | 41.12 MB | 297.76 MB |
| PDF | 69.00 MB | 27.60 MB | 96.59 MB |
| **Total** | **738.61 MB** | **68.72 MB** | **807.32 MB** |

### Highest observed requests

| Object | GETs | Bytes served in 24h | Action |
| --- | ---: | ---: | --- |
| `home-hero/1796029772060-59ctqn.mp4` | 48 | 412.97 MB | Hero video now starts only after Play; preload disabled |
| `pdfs/1790594929872-vxyxwe-BOUTIQUE-MASTER-COMMANDO-TRAINING-55000_compressedpdfgear.com.pdf` | 9 | 96.59 MB | Existing modal already loads on demand; no automatic PDF preload found |
| `1786290945897-ewbdy9.jpg` | 17 | 43.98 MB | Local optimized WebP prepared; 2.59 MB source to 0.163 MB |
| `1790596034090-wgnogq.png` | 13 | 28.04 MB | Eligible for staged migration |
| `1792546489879-h21y9l.jpeg` | 38 | 21.23 MB | Local optimized WebP prepared; 0.574 MB source to 0.205 MB |
| `1792546249752-ccl6ts.jpeg` | 34 | 18.80 MB | Local optimized WebP prepared; 0.570 MB source to 0.204 MB |

## Changes prepared locally

- New admin image uploads use `browser-image-compression` in the browser, produce WebP full, medium, and thumbnail variants, and target about 250 KB for hero and banner images or 150 KB for normal images where quality allows. The library is imported only when an admin chooses an image. It runs without a CDN worker script.
- Social preview metadata for prepared static images uses compact local JPEGs, preserving the JPEG format expected by major sharing crawlers while avoiding requests for large Supabase originals.
- Versioned public Supabase uploads use `cacheControl: "2592000"` (30 days). New local optimized assets use a matching `Cache-Control` header in `public/_headers`, which Cloudflare Workers applies to static assets. Hashed Next.js build files get a one-year immutable header. Existing Supabase objects retain their current cache metadata until a separately approved migration.
- Homepage video retains its Play, Pause, sound, and slide controls, but does not autoplay or preload. The hero poster remains eager with high fetch priority.
- Below-the-fold cards and gallery images continue to load lazily. Product, store, admin media, award-picker, and small admin previews now request responsive images or generated thumbnails instead of browser-downloading full originals.
- Portfolio and admin media galleries show 24 images initially and offer Load more. The award picker does the same. The full gallery remains available on demand.
- Removed root-layout image preloads that occurred on pages which did not use those images. The hero poster itself retains high priority. Public portfolio reads are cached for one hour and selected columns were narrowed in portfolio, FAQ, trust-stat, media-library, and award-picker queries. Admin editor queries that require full records remain intact.
- No new storage service, hosting change, DNS change, paid feature, Storage image transformation, RLS policy, or admin authorization change was made.

## Measured local image result and expected egress

The read-only migration plan found **129 non-static images totaling 179.30 MB** above the normal or hero targets. It excludes **43 statically referenced images**, which need code-aware handling. These 129 originals are still present and unchanged. No optimized replacement has been uploaded for them yet.

Twelve large static images were downloaded once and converted into local WebP files for the existing website host. Their combined source size was **11.39 MB** and the new files total **1.96 MB**, an **82.8% byte reduction**. Three of the twelve were already served from existing local optimized files, so the incremental set is **nine images: 5.83 MB to 1.56 MB, a 73.2% reduction**. This is a file-size comparison, not a post-deployment traffic measurement.

Twelve matching social-preview JPEGs total **2.18 MB**. They retain a format supported by major sharing crawlers and are served from the existing website host; individual files are at most 250 KB. A local production-build check confirmed `/courses` emits the compact local JPEG as its `og:image`.

If the staged migration replaces the heavily requested database images, image demand stays similar, and image bytes fall by the target **70–85%**, the sampled 297.76 MB/day of image traffic would become approximately **44.66–89.33 MB/day**. That is a scenario, not an observed after value. Video bytes at page load should fall to zero; later visitor Play actions will still serve video, so realized savings depend on play rate. PDF bytes are not included in the image reduction target.

**Actual after-deployment cached and uncached egress remains unmeasured.** Re-run the same Storage log aggregation and compare the same traffic window after deployment and approved reference migration. The monthly 6.02 GB figure cannot be reliably projected from one day of requests.

Supabase currently documents [5 GB cached plus 5 GB uncached egress on the Free Plan](https://supabase.com/docs/guides/storage/serving/bandwidth) and [Storage image resizing on Pro and higher plans](https://supabase.com/docs/guides/storage/serving/image-transformations). The implementation uses uploaded or locally generated WebP variants instead of paid transformations.

## Migration procedure requiring owner approval

The script is [`scripts/migrate-media-images.mjs`](../scripts/migrate-media-images.mjs). It reads the service-role key only from local environment variables. Never put that key in a `NEXT_PUBLIC_` variable or commit it. `.media-migration/` is git-ignored. The script never removes an existing Storage object.

1. `node --env-file=.env.local scripts/migrate-media-images.mjs --plan` lists candidates and static references. This read-only phase was run: 235 images, 129 eligible, 43 static references skipped.
2. `node --env-file=.env.local scripts/migrate-media-images.mjs --prepare` downloads eligible originals and makes local full, medium, and thumbnail WebP variants. This phase was **not** run; its one-time download would itself transfer about 179 MB.
3. Inspect the prepared images and manifest. After owner approval, `--stage --approve-production` uploads only new versioned paths with a 30-day cache lifetime. It verifies hashes and image dimensions.
4. `--verify` downloads the new variants once and verifies hashes, WebP format, and dimensions. Review image appearance before any reference update.
5. After owner approval and visual review, `--apply --approve-production --visual-reviewed` re-verifies variants and updates only exact references in allowlisted database columns. It journals old and new row values for recovery. Static code references are skipped; the prepared local map handles the large static assets.
6. `--rollback --approve-production` restores journaled database references if needed. The old and new Storage files remain available.

The local `--prepare-static` phase was run. It only wrote versioned WebP files under `public/optimized-media/` and `src/lib/static-media-map.json`; it did not upload, alter DNS, or change production.

## Verification performed

- `npm.cmd run build`: passed, including compilation and 74 generated static pages.
- Local HTTP smoke test: all **150 sitemap URLs** returned successful responses. Admin login returned 200; anonymous `/admin/media` redirected to login; anonymous admin upload endpoints returned 401.
- `node --check` on the migration and client image modules: passed.
- `git diff --check`: passed.
- Production `media` inventory and Storage logs were queried read-only during this audit. No production upload, database update, delete, or deployment occurred during preparation.

Authenticated admin upload, edit, delete, and checkout flows still require an authenticated staging or approved production test. The bandwidth target must be checked against real post-deployment logs after approved migration.
