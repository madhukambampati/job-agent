# Release validation and launch preparation

Phase 18 (release validation) and Phase 19 (launch, **prepared only**). Nothing in this file has
been done to a production site: a production launch, a domain, or any store listing needs the
owner's explicit approval (AGENTS.md §4). The only approved deployment is the preview,
https://toolkit-preview-7d5.pages.dev (D-009).

## Release gate

### Verified preview links

Use the links in the GitHub Actions summary for the approved development branch. For a local check, first build the intended commit with `pnpm build`, then run `pnpm preview:verify`. Each stable host must return its expected origin and revision in `/preview-build.json`, preview robots metadata, the expected entry path and the same JavaScript bytes as the build. Normal production and local builds omit the marker. A mismatch on the current branch head fails verification. Only a confirmed newer push can supersede a run.

The CI runner reads the deployment ID from the successful Cloudflare Pages check on that commit. It checks the generated Pages hostname separately and withholds its link if verification fails. The run summary records any exception. This optional hostname does not control the health of the two stable previews. To repeat locally, set `TOOLKIT_PAGES_DEPLOYMENT_ID` to the UUID from the Pages deployment. A failed TLS handshake happens before any site redirect can run. Keep certificate checks enabled. For a version-specific alternative, verify the Workers deployment URL from the matching build against the same revision and asset.

A build may go to production only when every line below holds for the exact commit being
released. Results for the current commit are in PROGRESS.md under the latest phase.

| Check | Command or source | Pass condition |
|---|---|---|
| Type check | `pnpm typecheck` | no errors |
| Unit tests | `pnpm test` | all pass |
| Build | `pnpm build` | succeeds; the licence check inside it passes (D-119) |
| Size budgets | `pnpm --filter @platform/web budget` | all within budget (D-117) |
| End-to-end and accessibility | `pnpm e2e` (desktop and mobile Chromium) | no failures; skipped tests are only the documented ones |
| Every page | `tests/e2e/specs/all-pages.spec.ts` (part of `pnpm e2e`) | all built pages start, with no serious axe violation, console error or cross-origin request |
| Dependency advisories | `pnpm audit` | no known vulnerabilities, or each one reviewed and recorded |
| Licences | `dist/licenses/third-party-licenses.txt` | written by the build; nothing outside the allowed list (D-119) |
| Lint | `pnpm lint` | no problems |
| Manual | a real phone (Android Chrome, iOS Safari) and one desktop Firefox and Safari | home, one tool per group, install, offline reload |

## Security review (2026-12-08)

- **Content Security Policy** (D-011, D-146). Verify that the page header and meta both set
  `script-src 'self'`. Check the three decoder responses using their current paths in
  `/sw.js`. Only the HEIC, PDF.js and OCR workers may include `wasm-unsafe-eval`. Each
  worker needs a single enforcing policy. Run the Cloudflare tests in `pwa-seo.spec.ts`
  against the deployed site, plus HEIC conversion, PDF rendering and text recognition.
- **Response headers** (`apps/web/public/_headers`, D-120, D-123): the full Content-Security-Policy
  (filled in from `vite.config.ts` at build time) with `frame-ancestors 'self'` (a `<meta>`
  CSP can't set it), `Strict-Transport-Security: max-age=31536000` (no preload until a domain is chosen), `nosniff`, `no-referrer`, and a Permissions-Policy that turns off
  geolocation, payments and USB, which no page uses. Long caching for hashed assets. These are
  applied by Cloudflare Pages only; the local preview server ignores them, and this environment
  can't fetch the preview site to confirm them (requests to pages.dev are refused here). **Check
  them on the preview with a browser's developer tools before launch.**
- **Injected HTML, reviewed:** Markdown preview (micromark with raw HTML off; unit tests with
  script, `onerror` and `javascript:` payloads), citations (every field escaped), design studio
  SVG (text and attributes escaped; imported projects accept only embedded PNG, JPEG, WebP or
  GIF images). No `eval` or `new Function` in our code. The code playground runs in a sandboxed
  iframe with an opaque origin, and its message handler accepts only messages from that frame.
- **Links to other sites** open with `rel="noreferrer"` (or `noopener noreferrer`).
- **Dependencies:** `pnpm audit` (production and development): no known vulnerabilities.
- **Secrets:** the site has none; it calls no API. The repository's `.env` files are ignored.

## Privacy review · 13 December 2026

Madhu Babu K independently operates Toolkit from Canada. The planned audience is worldwide where local law allows. Review the applicable laws and the actual hosting settings before a broader launch. See the [operator checklist](PREVIEW_COMPLIANCE.md).

- The tested build contains no analytics SDK or advertising script. Page and software requests reach the host. Do not put personal details in links. Tool input stays in the browser on the tested local paths. Optional remote Markdown images, external searches, messages, sponsorship and donations have separate destinations.
- The OCR packages load from this origin after consent. Offline caching can fetch other program assets on a first visit. Recorders require a user action and permission. A stored browser permission may skip the prompt.
- My data and Settings cover supported work and preferences. Clear site data on each origin to remove remaining local copies. Downloads, messages and backups are separate.
- Keep Cloudflare Web Analytics and injected scripts off. The 8 December account check was historical. A clean browser trace does not establish host retention, contracts, billing settings or every optional dashboard feature.
- Use only a dedicated monitored **public** mailbox for `VITE_SUPPORT_EMAIL`. Configure it in the preview build environment and rebuild. Invalid or missing values retain the approved X fallback on /contact, /copyright and /privacy. Check all three links before announcing the change. No message is sent automatically. Never put private mailboxes, access tokens or secrets in Vite variables.
- `VITE_BUSINESS_CONTACT` remains separate for sponsorship. `VITE_SITE_URL` controls production canonical URLs and the public sitemap. The verified Toolkit preview uses `CF_PAGES_URL` solely to recognize this project and build a test map at the stable preview origin. Preview pages retain noindex and omit canonicals. The preview robots file does not advertise the map. Never submit the preview sitemap.
- Check the reporting shortcuts `/dmca` and `/abuse`. They lead to the informal copyright process and abuse contact page. Keep the approved X fallback while there is no monitored public address.
- When redaction is enabled, verify that legacy /redaction-status bookmarks lead to /redact-pdf. Only /redact-pdf appears in the public sitemap.
- While redaction is disabled, `/redact-pdf` leads only to the noindex explanation at `/redaction-status`. Verify no file inputs, exported tool, shortcut, search result or sitemap entry. Other retired routes still end at 404.
- After a preview deployment, compare the stable site's script to the local build, verify its certificate normally, and check the hash-specific hostname separately. A failed TLS handshake happens before Pages redirects can run. Never disable verification to make an alias appear healthy.

## Licensing review · 13 December 2026

- The package gate (D-119) also rejects missing texts. The pinned source and notice inventory is linked from /terms. Keep all /licenses, /fonts and /pdfjs assets accessible on the same origin. No source archive belongs in the service worker's install list.
- Check [dependency licences](DEPENDENCY_LICENSES.md) and [the release checklist](PREVIEW_COMPLIANCE.md) before changing fonts, codecs or OCR data. Use Node, pnpm and a system tar command in the build environment. A successful build covers only technical checks.
- Keep R10 open until qualified review covers patent exposure and library replacement for worldwide distribution. No production release is authorized.

## Cost (2026-12-08)

- Hosting: Cloudflare Pages free plan, static files only. No Functions, no KV, no database.
- No paid API, no subscription, no domain. The built site is 28 MB in 948 files (2026-12-08),
  well within the free plan's limits of 20,000 files and 25 MiB per file; the largest file is
  the 3.9 MB OCR engine. AI model files are served from the same project.
- A custom domain would be the first cost; it needs the owner's approval.

## Launch plan (Phase 19, prepared, not done)

1. The owner approves production, and chooses the address (a pages.dev name or a domain they
   buy).
2. Create a separate Cloudflare Pages project for production, connected to the repository, with
   a protected release branch (for example `release`) as its production branch. Keep
   `toolkit-preview` building the development branch. Build command `pnpm build`, output
   `apps/web/dist`, environment `NODE_VERSION`, `PNPM_VERSION`, and `VITE_SITE_URL` set to the
   chosen https address, so the sitemap and canonical links are written (D-116).
3. Merge the release candidate into the release branch only after the release gate passes on
   that commit.
4. After the first deploy: open the site on a phone and a desktop, check the response headers,
   install it, reload offline, and submit the sitemap to search engines if the owner wants.

## Ecosystem availability

The TechVisual card opens [the standalone site](https://techvisual.pages.dev/) in a new tab. Its live status is independent of the embedded lab switch. CareerKit stays **Coming soon** by default. The local catalogue, sitemap, search and Academy continue to exclude unreleased tools. Learning Academy, the JavaScript playground and data export or deletion stay available.

Use the local Vite development server to work on both products. For a release-style test, set the following environment variables on the build process and the corresponding Playwright run. Only the value `1` opts a production build in. Each variable works independently. An explicit `0` also disables that product on the development server.

| Product | Environment variable |
| --- | --- |
| CareerKit | `TOOLKIT_CAREERKIT_LIVE` |
| Embedded TechVisual labs | `TOOLKIT_TECHVISUAL_LIVE` |

Keep both unset in public deployments until each product is ready to launch. Rebuild after changing a switch. CI exercises an enabled build first and rebuilds with both switches off for the public suite. To verify the external link and the CareerKit placeholder locally, run `pnpm build` and then `pnpm --filter @platform/e2e test ecosystem-release.spec.ts` with both variables unset.

## Rollback

- **Fastest:** in Cloudflare Pages, roll the production project back to the previous successful
  deployment (dashboard "Rollback", or `POST /accounts/{id}/pages/projects/{name}/deployments/{deployment}/rollback`).
  It takes effect in seconds and needs no build.
- **In the repository:** `git revert` the bad commit on the release branch and push; Pages
  rebuilds. Never force-push the release branch.
- **Service worker:** each build has its own cache version (a hash of its file list), so a
  rolled-back build is a new version to the browser: it installs, activates and deletes the
  newer build's caches. Pages are network-first, so visitors get the rolled-back pages on their
  next visit; nothing needs to be cleared by hand.
- **Stored data:** the site keeps data only in the visitor's browser. Backups carry a format
  version, and an older build refuses a newer backup with a message rather than misreading it
  (`packages/storage/src/backup.ts`). Before rolling back over a release that changed what is
  stored, check that the older build still reads it.

## 17 December 2026 · PDF redaction and hosted regression

Every page is rebuilt as an opaque image in a fresh document. No original page objects are copied. The preview and export use the same view with annotations and widgets disabled. Search marks complete text runs. Review all pages, especially split text, scans and unusual fonts. The exported copy loses selectable text, links, form fields, metadata and screen-reader access. Lower resolution or split the file when the rendering limit is reached.

An independent automated review used pypdf 7.2.0 and Ghostscript 10.03.1 alongside real Chrome downloads in two profiles. Synthetic fixtures included raster images, vectors, text, hidden content, layers, crop and rotation, nondefault physical units, transformed text, metadata, attachments, form fields, annotations, thumbnails and incremental history. The initial scaled fixture left 12,832 sensitive pixels visible. The corrected candidate passed all 12 downloads, with zero exposed target pixels in the examined saved images and 144 DPI renders. These checks cannot determine which information the user meant to remove. Verify a new fixture whenever changing the renderer or search geometry.

For the public production run use `TOOLKIT_PRODUCTION_URL=https://toolkit-ondevice.pages.dev pnpm e2e:live`. For Pages preview use `pnpm e2e:live` with neither origin variable set. The hosted suite checks the live sitemap, public canonical and indexing policy even without a local build. Do not configure the preview and production selectors together.
