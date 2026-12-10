# Progress

## Current phase
**Phase 20, Growth: done where no approval is needed** (sponsorship page, configurable feedback link; measurement and sponsors wait for the owner). **Phase 19, Launch: prepared only** (needs the owner's approval). **Phase 18, Release validation: complete for what can be verified here** (`docs/platform/RELEASE.md`). **Phase 17, PWA, SEO and performance: complete for what can be verified here** (installable app, a page file per tool, size budgets, an axe sweep of every page; below). **Phase 16, Global expansion: complete for what can be verified here** (UK and Australia newcomer guides, Canada passport photo standard, Spanish and Arabic drafts with right-to-left layout, lazy-loaded languages; below). **Phase 15, Unified workspace: complete** (hand-off between tools, favourites and recently used tools, My data page; below). **Phase 14, Advanced CareerKit Assistance: on hold at the owner's request (2026-12-07, D-112).** **Phase 13, Private AI: text recognition complete; other AI tools blocked** (3 pages, below). **Tool breadth pass 4, image pages: complete** (17 pages, below). **MCP server for agents: built and tested** (`apps/mcp-server`, 182 tools, below). **Test-report fixes and UI redesign: complete** (2026-12-06, below). **Phase 11, Audio and Recording Studios: complete in this environment** (4 pages, below). **Phase 12, Video Studio: complete in this environment** (2 pages and 14 presets, below). **Tool breadth pass, PDF: complete** (30 more PDF pages, below). **Tool breadth pass, Developer, Data, Text, Security and Utilities: complete** (39 pages, below). **Tool breadth pass 3: complete** (58 more pages, below). Next: the owner decides on launch (Phase 19); Phase 14 stays on hold. Blocked here as before: Firefox/WebKit, real devices and screen readers.

## Completed
### Full regression report fixes (2026-12-09, review branch; validation in progress)
- Validation update (2026-12-10): full local type check, lint (zero findings), shared-module/web unit suite (717 tests), MCP suite (145 passed, 3 optional SDK tests skipped), production build and size budgets pass. Corrected language/regression browser scenarios: 27 passed, 1 skipped using isolated system Chrome desktop/mobile profiles. MCP catalogue documentation was regenerated with the same factory under Node (Bun unavailable) and is unchanged. Earlier CI at `19ce116`: 413 browser tests passed, 10 skipped, five failed from outdated English-only expectations and ambiguous/exact-text selectors; snapshots confirmed the Arabic FAQs and disclaimers rendered correctly. Those tests are corrected. The broader local run was stopped after resource-related timeouts; the final full suite runs in CI. Intended invisible-character matching was checked against all 65,536 BMP code units. No preview deployment is claimed.
- Addressed `Toolkit_Full_Regression_Report.md` against `6696beb`: recorded partial/full repayments with save/open and CSV support; stable near-zero EMI and decimal compound-interest display; negative GPA validation and budget wording; safe CSV transformations and data-independent defaults; current-direction examples; stale copy feedback; minified JSON key sorting; chmod special flags; blank catalogues; domain validation; fraction division; non-Latin NATO text; IBAN country display; idempotent defanging; missing copy/download actions; government disclaimers and invalidation; age-qualified India instructions with a second official source; PDF Escape; global search shortcuts and 404 title. Common search aliases cover the four draft interface languages; Arabic Help has draft translations. Preset image converters now explicitly explain that other supported input formats remain accepted. An unconfigured sitemap serves empty XML instead of the SPA; production URLs still require owner configuration (D-132).
- Local validation: 311 tests passed in 13 suites covering developer, finance, student, government and core modules, page metadata and MCP text-tool regressions. Developer, finance, student, core and video type checks pass. Compound growth also matches 140 independent Python Decimal references. A further loan-schedule check found and fixed negative one-cent interest rows: cumulative allocation now preserves nonnegative interest/principal and exact totals across tiny and high rates. The full install/build/browser suite is blocked locally by disk space (under 200 MB free). CI at `19ce116` passed the full workspace type check, module/MCP tests, production build and budgets; browser tests were still running when this entry was updated. No preview update is claimed. CI keeps its lint gate after functional checks so known lint errors don't suppress other results.
- Still verification work: intermittent repeat-video error was not reproduced in three consecutive resizes of the same MP4 on the existing preview (no console warnings/errors); a same-source regression is also in CI. OCR errors on tiny/rotated text are existing model limits, not an accuracy guarantee; compressor observations lack reproductions; physical devices, screen readers, permission flows and large media limits remain unverified. Markdown tables cannot execute spreadsheet formulas, so Markdown text is preserved; actual CSV exports are protected. Full tool-name/keyword translation and native review of draft translations remain outstanding.

### QA audit fixes (2026-12-08, D-123 to D-129)
- Fixed from `Toolkit_QA_Audit_Report.md`: task-phrase search ("Resize passport photo", "Split bills", "Calculate salary"); Bill Splitter shared expenses with payers and settle-up; UK right to rent share-code wording; transparency kept in PNG/WebP/AVIF/TIFF outputs; DPI tags added to untagged TIFFs; EMI schedule exact to the PMT formula; formula safety on all CSV outputs and SQL duplicate columns and leading zeros; HTML table line breaks; truncated-file warning; "No approval guarantee" on every standard; Indian preset PSK note; Australia passport photo (check-only); unknown visa sponsorship labelled; Content-Security-Policy and HSTS headers; Flashcards edit; Design Studio PDF pages; Asset Library rename, duplicate, search and Video Studio picker; variant breadcrumbs; Indic text kept whole; Arabic language menu; English-only notes for Help and non-Latin search; and the smaller student and developer-tool items.
- Not reproduced: the Australia filter on the Newcomer Hub (works; regression test added).
- Left as is, with reasons: the sitemap needs the production address (owner); "PDF to JPG duplicates its parent" (the parent has only two formats); Help guides and tool names are not translated yet (notices added).
### Phase 20: Growth (2026-12-08, done where no approval is needed)
- **Sponsorship information page** (`/sponsors`, footer; D-121): what the site is (the tool count comes from the registry), who it is for, placement types, and the rules (labelled, never inside tools that handle files, documents, résumés or money, no data to sponsors, no effect on matches, scores or recommendations). No sponsors and no visitor numbers are shown, because there are none. The business contact appears only when the owner sets one.
- **Feedback:** a "Send feedback" footer link appears when the owner sets `VITE_FEEDBACK_URL`; there is no address yet, so none is shown.
- **Measurement** (D-122): not turned on. Cloudflare Web Analytics was checked in Cloudflare's documentation; its beacon is a third-party script that the CSP would block and that would run on sensitive pages, so the recommendation is server-side request counts on a custom domain, which needs the owner.
- **Improvements:** Help no longer calls video, audio and OCR "coming soon" and lists all five languages.
- **Tests:** 1 new config unit test (valid and invalid feedback and contact values); new e2e spec `growth.spec.ts` (sponsorship page, no invented sponsors or numbers, no feedback link by default, axe).
- **Not done (needs the owner):** sponsor activation and prices, a feedback address, a business contact, measurement.
### Phase 18: Release validation (2026-12-08)
- **Release gate and launch plan:** `docs/platform/RELEASE.md` lists every check a release must pass, the security, privacy, licensing and cost reviews, the Phase 19 launch steps (prepared only; production needs the owner) and how to roll back.
- **Licences** (D-119): every build now writes `licenses/third-party-licenses.txt` with the licence text of each of the 94 npm packages the site serves (including those used only in workers, and the copied pdf.js and OCR files), and fails on a licence that isn't allowed. The footer links to the notices on every page.
- **Security** (D-120): response headers for Cloudflare Pages (`frame-ancestors 'self'`, `nosniff`, `no-referrer`, a Permissions-Policy, long caching for hashed files). Not verifiable here; to be checked in a browser on the preview. Code review of every place that inserts HTML, the sandbox's messages and links to other sites found nothing to fix. `pnpm audit`: no known vulnerabilities.
- **Privacy:** no cookies, analytics or third-party requests; Cloudflare web analytics are off (checked through the API).
- **Tests:** 3 new unit tests for the licence file (package lookup through pnpm's layout, allowed licences, real licence text); a new e2e test for the footer link and the licence files. After these changes, the specs they touch were rerun on the new build (every page, site, layout, languages, install and search): 38 passed, 10 skipped, 0 failed. Size budgets pass. **Release gate on the final commit (2026-12-08, including Phase 20):** type check clean; 891 unit tests in 23 suites passed, 0 failed; build and licence check pass; size budgets pass (first load 221 KB, entry 190 KB gzipped); `pnpm audit` finds no known vulnerabilities; lint unchanged (the 16 known problems); full e2e 393 passed, 9 skipped, 0 failed (13.4 minutes). Not covered here: Firefox, Safari, real phones and screen readers, and the response headers on the live host.
### Phase 17: PWA, SEO and performance (2026-12-08)
- **Installable** (D-116): a web app manifest (standalone window, 192 and 512 px icons, a maskable icon), an Apple touch icon and a theme colour. Settings › Offline use shows "Install as an app" when the browser offers to install (Chromium), and otherwise says where to find install in the browser's menu; once installed it says so. Offline use already worked (D-068).
- **A page file for every tool** (D-116): the build writes 310 HTML files (306 tools and the All tools, Help, Settings and My data pages), each with its own title, description and social tags and a short plain summary that the app replaces when it starts. Search engines and link previews read them without running scripts. The description also follows in-app navigation. `robots.txt` allows crawling. A sitemap and canonical links are written only when `VITE_SITE_URL` is set, because they need the production address, which is not approved yet.
- **Bug fixed** (D-118): the app started only if its root element was empty, so a page with the build's summary would never have become interactive. Found while adding the page files; an e2e test covers it.
- **Smaller first load** (D-117): TanStack Query and sonner were loaded on every page but never used, and are removed. The entry script fell from 685 KB (210 KB gzipped) to 623 KB (190 KB gzipped). Size budgets now run in CI after the build.
- **Accessibility:** a new e2e test opens all 311 built pages and fails on any serious axe violation, console error or cross-origin request. All pass. A first run without waiting for animations flagged only mid-fade text on the careers page, which passes once settled.
- **Tests:** 8 new unit tests for the page builder (escaping, canonical only with an address, the site address check, robots, sitemap, manifest icons exist, route shapes). New e2e specs: `pwa-seo.spec.ts` (manifest and icons served, page files carry their title and description, robots.txt, a page file becomes the working tool and the description follows navigation, the install button with a simulated browser event, axe) and `all-pages.spec.ts` (every page, desktop, about 4 minutes). Full e2e run (2026-12-08, Phase 17 build): 388 passed, 8 skipped, 0 failed (13.5 minutes); all unit suites pass.
- **Not done here:** Learn lessons and TechVisual labs have no page files yet (their routes are dynamic); summaries are English only; the install prompt itself was simulated, because headless Chromium doesn't offer installation; Lighthouse scores were not measured.
### Phase 16: Global expansion (2026-12-08)
- **Two more countries** (D-113): **Newcomer Hub: United Kingdom** (8 resources: Student visa, eVisa, National Insurance number, Find a job, registering with a GP, the tenants' guide for England, Citizens Advice, Report Fraud) and **Newcomer Hub: Australia** (9: Student visa, tax file number, Fair Work for visa holders, Workforce Australia, student health cover, Moneysmart banking, renting in NSW and Victoria, Scamwatch). Every page was opened on its official site on 2026-12-08 and the summaries say only what it says. Three addresses had moved and the new ones are used: GOV.UK's "How to rent" now leads to the assured periodic tenancies guide, Action Fraud is now Report Fraud, and Fair Work's migrant page has a new address. Job boards are plain links (their search-address formats weren't verified); no listings, rentals or prices are shown.
- **Canada passport photo standard** (D-115): 50 × 70 mm, face 31–36 mm, from canada.ca. Canada requires a commercial photographer and forbids any alteration, so the tool only checks a copy's shape and never crops. Australia's standard was read but not added: it allows a size range (35–40 × 45–50 mm), which the current fixed-shape check would get wrong.
- **Languages** (D-114): Spanish and Arabic drafts of the site shell (all 239 keys, not yet reviewed by native speakers, like Telugu and Hindi). Arabic switches the page to right to left: 125 left/right layout classes were changed to start/end so they mirror, English tool content stays a left-to-right island, and a self-hosted Noto Sans Arabic face (OFL-1.1) is used. Translations are now separate chunks loaded only when chosen (English pages load none), loaded before the first paint after a reload, with English as the fallback.
- **Tests:** 4 new unit tests for the country guides, 3 more catalogue tests (Spanish and Arabic coverage, lazy loading with fallback, Arabic plurals), 1 more standards check. New e2e tests: English loads no translation files, Arabic sets `dir="rtl"` and loads only its own file, Arabic home and settings pass axe, Spanish search and plurals, 8 Arabic pages don't scroll sideways at 320 px, UK and Australia guides (filters, remembered state, https links, axe). Full e2e run (2026-12-08): 378 passed, 4 skipped, 2 failed; both failures were the standards-list test on each device expecting 4 entries, now 5 with Canada. The test was updated (it also checks the Canada entry) and its spec rerun: 16 passed, 0 failed.
- **Not done here:** native review of Spanish and Arabic; tool pages are still English; Hindi and Telugu blurbs for the Move Abroad group still describe the older wording.
### Phase 15: Unified workspace (2026-12-07)
- **Use a result in another tool** (D-110): image, PDF, OCR and text tools show "Use this result in another tool" under their results. It lists only tools that accept that kind of file (one or many), opens the chosen tool and hands the files over in memory. The receiving page says "X was passed on from Y. Nothing was uploaded." Hand-offs are used once and expire after 5 minutes; nothing is written to storage. 33 receiving tools: 12 image tools, 15 PDF tools and 6 text tools.
- **Favourites and recently used tools** (D-111): a star on every tool page adds it to favourites (kept on this device, because starring is a deliberate choice). Recently used tools are kept only for the current tab unless the user ticks "Remember recently used tools on this device". Only tool ids are stored, never file names. Both lists appear on the home page when they aren't empty.
- **My data page** (`/my-data`, footer link): everything the site keeps on this device, grouped (careers workspace, designs, assets, video projects, learning progress, favourites and recents, preferences, other) with its size and where it is kept; each group can be opened or deleted on its own, after a confirmation. It shows the storage estimate, can ask the browser to keep the data (persistent storage), links to backup and restore in Settings, and deletes everything. "Delete everything" now also removes pending hand-offs and downloaded AI models.
- Backup and restore already existed in Settings (D-019) and now include favourites; downloaded AI models are left out and can be downloaded again.
- **Tests:** 12 new unit tests for favourites and recents, 2 for the My data grouping; a new e2e spec `workspace.spec.ts` (3 tests × 2 devices): star and recents on the home page, remember on and off, deleting one group, a resized image handed to Images to PDF and made into a one-page PDF, the hand-off not coming back after reload, axe on the home page and My data. Full e2e run (2026-12-07): 357 passed, 3 skipped, 16 failed, all from one cause: the new star button's name ("Add Image Compressor to favourites") matched other tests' button lookups such as "Compress". The star now has a fixed name, "Favourite", with its state in `aria-pressed` (the correct toggle pattern) and the longer wording in its tooltip. The four affected spec files were rerun: 142 passed, 0 failed.
- **Not built:** local "projects" grouping files from several tools. The studios already save their own projects; a cross-tool project would need storing user files, which we avoid without an explicit reason (D-111).
- **Phase 14 (CareerKit browser extension and autopilot) is on hold** at the owner's request; nothing was built for it (D-112).
### Phase 13: Private AI Studio (2026-12-07)
- **Model manager** (`modules/private-ai`, D-106): models are served by this site from pinned npm packages, downloaded only after the user presses a button that shows each model's size, licence and source, checked against a pinned SHA-256 (again before every use), kept in one Cache Storage bucket, and removable one by one or all at once on the new **Private AI Models** page, which also shows what the device supports (WebAssembly, SIMD, workers, storage, memory). Free space is checked first; downloads can be cancelled and resume.
- **Text recognition (OCR), on device** (D-107, D-108): **Image to Text** (photos and scans, up to 20 at a time) and **Scanned PDF to Text** (up to 50 pages; pages with text already are copied exactly). English, Hindi and Telugu. Tesseract via tesseract.js 7 (Apache-2.0); a device downloads about 3.8 MB for the engine plus 1.3–2.8 MB per language. Licence notice and the Apache-2.0 text added to `apps/web/public/licenses/`.
- The home page's **Scanner & OCR** and **Private AI Tools** groups are live with these pages.
- **Tests:** full e2e run 367 passed, 3 skipped, 0 failed; all unit suites pass (2026-12-07). 15 new unit tests (download, progress, wrong SHA-256, wrong size, cancel and resume, free-space check, damaged stored copy, removal, engine build choice, manifest matches the npm packages, capability checks). New e2e spec `private-ai.spec.ts`: no model request before consent; sizes and licences shown; real recognition of English text in a picture and of a two-page scanned PDF; the .txt download matches; the model is reused after a reload; Remove all empties the store; axe on every state.
- **Not tested here:** recognition quality for Hindi and Telugu (no Indic fonts in this environment to make test images; the models load, but accuracy is unverified), and real phones.
- **Blocked or not built (D-109):** speech-to-text and automatic subtitles, background removal, upscaling and enhancement, photo restoration, local translation, and AI writing help for résumés and cover letters. Their usual models are on Hugging Face or CDNs, which this environment can't reach, or have licences we can't ship (AGPL). None is listed as available.
### Tool breadth pass 4: image effects and inspection (2026-12-07)
- **17 new image pages** (D-103 to D-105), all local and batch-capable where it makes sense:
  - Effects: Grayscale, Invert, Sepia, Brightness/Contrast/Saturation, Blur, Sharpen, Pixelate, Add Text, Add Border, Make Square, Round Corners, Remove a Background Colour.
  - ZIP outputs: Split Image into a Grid, Favicon Generator (ICO plus PNG sizes and the HTML to paste).
  - Inspection: Image to Base64, Colour Palette, Colour Picker (click, or type a position).
- **Bug fixed:** the colour palette could return a colour that was not in the image (D-105).
- **Tests:** 17 new unit tests for the effect engine (image-tools now 69). Full e2e run: 361 passed, 3 skipped, 0 failed (2026-12-07). A new e2e spec, `image-effects.spec.ts`, 8 tests × 2 devices, checks every page's real output (colours, sizes, transparency, ZIP entry counts, Base64 bytes, exact palette colours, the picker by keyboard and click) and runs axe on all 17 pages.
### AppDoctor link (2026-12-06)
- The owner confirmed https://appdoctor.pages.dev. The home page's Ecosystem panel links to it, opening a new tab (D-102). AppDoctor's repository and deployment were not touched.
- **Tests:** a new e2e test checks the link's address and that it opens in a new tab. Full e2e run: 343 passed, 3 skipped, 2 failed. Both failures were one search test, on each device, expecting 2 results for "regex"; the new String Escaper rightly makes it 3. That test (English and Telugu) was updated and rerun: it passes.

### MCP server for AI agents (2026-12-06)
- **New `apps/mcp-server` (`toolkit-mcp`): 182 tools over the Model Context Protocol on stdio, for Claude Code, Claude Desktop, Cursor or any MCP client** (D-098 to D-101):
  - developer 37, data 19, text 32, security 13, everyday 28, finance 7, student 4, government 4
  - pdf 22: info, merge, split, extract, delete, rotate, reverse, interleave, page numbers, watermark, metadata removal, flatten, n-up, booklet, resize, crop, protect, unlock, attachments, extract images, images to PDF, text to PDF
  - image 16: info, lossless metadata removal and DPI, and PNG effects
- **How:** the same specs and engines as the website, behind a small JSON-RPC layer of our own. The server opens no network connection. Tools never write over their input, or over an existing file unless asked. There is also a shell mode: `toolkit-mcp list` and `toolkit-mcp call <tool> '<json>'`.
- **New code for it:** a PNG decoder and encoder (all colour types and bit depths, interlaced), so image effects work without a browser.
- **Fixed in the shared PDF engine, found by the new tests:** a transparent PNG's alpha mask was extracted as a second image. The website's "Extract images" had the same fault and is fixed too.
- **Size, measured:**
  - The tools bundle to 1.1 MB (`toolkit-mcp.mjs`, for Node 22+ or Bun).
  - Standalone binaries are 86–111 MB (26–41 MB with xz), almost all of it the Bun runtime.
  - **The ~20 MB target was not met** (see D-101 and the server's README).
  - Binaries were built for five platforms. Only linux-x64 was run here; the other four are untested.
- **Not offered, with reasons in the README:** image conversion and JPEG/WebP editing (they need browser codecs), HEIC conversion, audio and video, the studios, the regex tester, and PDF text extraction.
- **Tests:** 146 in the new package, all passing:
  - every text, data and developer tool run on its example, with known answers
  - every PDF tool's output read back with pdf-lib (pages, rotation, encryption, metadata)
  - image tools checked on their pixels and headers
  - the PNG decoder checked against files from other encoders
  - the official MCP SDK client driving the real server process
- **Licences:** 42 bundled packages (40 MIT, 1 ISC, 1 0BSD). The build fails on anything else and writes THIRD_PARTY_NOTICES.txt.

### Tool breadth pass 3 (2026-12-06)
- **41 more developer, text, security and everyday pages** (34 tools, 7 presets) on the shared tool page (D-094 to D-096):
  - Developer: JSON escape/unescape, text↔hex and text↔binary (with decode presets), cron explainer with the next five runs, chmod calculator, CSS minifier and formatter, JSON to XML, HTTP status codes, MIME type lookup, Morse code, Caesar cipher and ROT13.
  - Text: word frequency (CSV download), remove line breaks (keeping paragraphs), add prefix/suffix, join lines, split text, word wrap, extract emails/links/phones/numbers/hashtags/mentions (with email and URL presets), strip HTML tags, fancy Unicode text, upside-down text, text repeater, random picker.
  - Checks: IBAN, GSTIN and ISBN (format and check digits only, stated on each page).
  - Everyday: BMI, tip splitter, discount (stacked), GST/VAT add or remove with CGST/SGST halves, average and statistics, aspect ratio, data sizes (decimal and binary), time zone converter (DST-aware), day of the week.
- **17 more image pages:** PNG/JPG to WebP, WebP to PNG, GIF to JPG/PNG, BMP to JPG/PNG, TIFF to JPG/PNG, ICO to PNG, JPG/PNG to TIFF; compress to 10, 30, 40, 150 and 300 KB.
- **Sidebar:** links to the Developer, Data, Text and Security groups.
- **Found by the new tests and fixed:** word wrap ignored the space between words, so lines could run one character over; stripped HTML left a blank line between every block.
- **Dropped:** a percentage calculator, because one already exists.
- **Tests:** 24 new engine unit tests (dev-tools now 131) plus every new tool run on its example; e2e: every new page loads, works on its example and passes axe, a new behaviour test checks exact results (BMI, GST, time zones, cron, ROT13, IBAN, extraction, line breaks), and each new image shortcut converts a fixture with exact pixels checked (TIFF output: file type checked). A new ICO fixture was added. Full suite before the GIF/ICO tests were added: 337 passed, 3 skipped, 0 failed; the new GIF/ICO tests then passed on both devices.
### Tool breadth pass: Developer, Data, Text, Security and Utilities (2026-12-06)
- **New module `modules/dev-tools`, 39 pages (35 tools, 4 presets), in four new home-page groups plus Everyday Utilities:**
  - Developer: JSON formatter/validator (errors give the line and column) and minifier, JSON to YAML, JSON to TypeScript, XML formatter, Base64 (with encode and decode presets), URL encoder (with a decode preset), HTML entities, JWT decoder, UUID v4/v7, Unix timestamp converter, number bases, URL parser.
  - Data: CSV to JSON, JSON to CSV, separator converter, CSV to Markdown table, CSV to HTML table.
  - Text: case converter, slug generator, sort lines, remove duplicate lines, find and replace, reverse text, line numbers, Unicode inspector, lorem ipsum.
  - Security and privacy: hash generator, file checksum checker (compares with a published value), HMAC, password strength checker, random tokens.
  - Utilities: colour converter with WCAG contrast, Roman numerals, number to words (international or Indian), random numbers.
- **How (D-090 to D-093):** pure engine functions, a spec per tool and one shared page with live results, copy, download, "Try an example" and "Use result as input". No new dependencies; MD5, CSV, YAML writing, XML checking and UUID v7 are our own, verified against published test vectors.
- **Found by the tests and fixed:**
  - The Base64 and URL decode pages offered an example that couldn't be decoded. Presets now have their own examples.
  - The scrollable results table couldn't be reached by keyboard on phones. It now can.
- **Tests:**
  - 66 unit tests, including every tool run on its example.
  - 7 e2e tests on each of the two devices: every page passes axe and works on its example, and exact outputs and downloads are checked.
  - Two older search tests expected one result for "regex", but Find and Replace now matches too. They were updated to expect two.
  - Full suite: 313 passed, 3 skipped, 4 failed. The 4 failures were those two search tests on both devices. After updating them, the i18n and tools specs were rerun on their own: 61 passed.

### Tool breadth pass: PDF (2026-12-06)
- **30 more PDF pages** (22 tools and 8 presets), all on this device with the existing PDF libraries:
  - Page edits: delete pages, rotate (all or chosen pages), reverse, duplicate, extract odd or even pages, and merge front and back scans (with "backs scanned in reverse").
  - Stamps: watermark (diagonal or flat), header and footer (six boxes, with {n}, {total}, {date}, {file}), date stamp, Bates numbering.
  - Layout: 2/4/6/9/16-up, booklet imposition, resize to A3/A4/A5/Letter/Legal/Tabloid, add margins, crop (in mm, or by detecting white margins).
  - Reading: a PDF inspector, with presets for page count, page sizes, version, fonts, attachments (saved on request), colour spaces and a size analyser; PDF to text, PDF to HTML and a word counter; a viewer with zoom, page jump, search with highlights and full-screen presentation.
  - Other: flatten forms, extract images (JPEGs copied as stored), remove metadata.
- **How (D-085 to D-089):** eight shared components, each route passing a mode; new engine code in `modules/pdf-tools/src/engine/more.ts` with 19 unit tests. Real limits are stated on each page, for example: crop hides edges but doesn't delete them; the built-in font can't draw non-Latin scripts; scans have no text layer.
- **Bug found by the new tests and fixed:** a large diagonal watermark on a small page ran off the edge, and its last letters were lost. Stamps now shrink to fit the page.
- **Tests:** 9 new e2e tests × 2 devices check the downloaded files in Node (page text and order, sizes, rotation, stamps, attachments, images, flattened forms). Full suite: 303 passed, 3 skipped, 0 failed. Unit tests: all packages pass (pdf-tools 42).

### Phase 12: Video Studio and video tools (2026-12-06)
- **Video Studio** (`/video-studio`): multi-track timeline (video, overlay and audio tracks, up to 10); import video, audio and pictures; drag to move with snapping, drag edges to trim, split (S), duplicate, delete with ripple, undo and redo; text with fonts, box, shadow and animations (fade, slide up, pop, typewriter); colour cards; position, scale, rotation, opacity, crop, mirror, picture-in-picture preset; keyframes with easing; filters and colour correction; green screen (key colour picked from the frame's edges, tolerance, softness, spill suppression); transitions (fade, crossfade, wipe, slide, zoom); speed 0.25–4×; clip and track volume, mute and hide; background music and voice-overs on audio tracks; captions typed or imported from SRT/VTT, exported as SRT/VTT or burned in; 16:9, 9:16 (Reels, Shorts), 1:1 and 4:5; export MP4 or WebM at 480p–4K (only what the device can encode), no watermark; project file save/open with media relinking and an opt-in recovery copy.
- **Video Quick Tools** (`/video-tools`) and 14 preset pages: trim, split, merge, compress (shows the saving, says when the result isn't smaller), crop (square, 9:16, 16:9, 4:5 or custom), resize, rotate and mirror, mute, MOV→MP4, MP4→WebM, WebM→MP4, extract audio (WAV or Opus), frames to PNG/JPG ZIP, video to GIF.
- **How (D-078 to D-084):** mediabunny (MPL-2.0) on WebCodecs, in its own chunk with its licence notice; one drawing function for preview and export; remux instead of re-encode where possible; our own GIF encoder. Not offered, and said so: reverse playback, automatic captions (Phase 13) and MP3 output.
- The home page's Video studio card, the sidebar and the Video Tools group are now live.

### Phase 11: Audio and Recording Studios (2026-12-06)
- **Audio & Podcast Studio** (`/audio-studio`): multi-track timeline (up to 8 tracks) with waveforms; add files or record from the microphone; drag to move, drag edges to trim, split at the playhead, duplicate, delete, move between tracks; clip gain and fades; track volume, pan, mute and solo; normalize, background-noise reduction (high-pass and gate, described honestly), shortening long pauses, speed; a three-band equaliser and normalize on the mix; ripple-cut a time range from all tracks; undo and redo (100 steps); keyboard shortcuts; export WAV 16/24/32-bit or Opus.
- **Audio Converter** (`/audio-converter`): batch conversion of anything the browser can decode (WAV, MP3, M4A/AAC, Ogg, Opus, FLAC, WebM) to WAV or Opus, with sample rate, mono/stereo, normalize and trimming silent ends; ZIP for several files.
- **Voice Recorder** (`/voice-recorder`): microphone choice, level meter with a too-loud warning, pause and resume, takes kept in the tab, download as recorded or as normalized WAV.
- **Screen Recorder** (`/screen-recorder`): screen, screen with a camera bubble (drawn on a canvas), or camera only; microphone and shared-tab sound mixed; live preview; WebM download. Phones that can't share their screen get camera recording and a clear note.
- **Consent (D-076):** nothing opens the microphone, camera or screen until "Start recording" is pressed; every recorder shows what will happen first and stops the devices as soon as recording ends.
- **Own audio code (D-075):** engine, clip model and an Ogg Opus writer, with no new dependencies. Transcripts and subtitles wait for Phase 13 (local speech model) and are listed as not available.
- The home page's Audio studio card, the sidebar, and the Audio Tools and Recording Tools groups are now live.

### Test report fixes and redesign (2026-12-06)
- **TK-001, offline (fixed, D-068):** a service worker now precaches the whole build, so pages and tools open and work with no connection after one visit (tested: merge two PDFs offline, reload offline, open another tool offline). Settings shows "Ready offline: N of N files" and has a "Download for offline use" button; with Save-Data on, only the shell is cached until the user asks.
- **TK-002, Markdown Editor at 320 px (fixed):** the editor and preview grid no longer overflow; grid children may shrink.
- **TK-003, Web Request lab at 320 px (fixed):** the failure selector and its fieldset wrap instead of overflowing. Fieldsets and selects can no longer force a page wider than the screen anywhere on the site.
- A new e2e test opens every route at 320 px and fails if the page scrolls sideways.
- The five "inconclusive" external links in the report (Job Bank 500, travel.state.gov 403, DFAT timeout) are those sites blocking automated checks; the links are correct and were not changed.
- **New design (D-069 to D-073), following the owner's Creator Studio mockups:** sidebar navigation (mobile: a menu button), search with Ctrl K and a full "All tools" page with group filters, trust badges, studio cards, 12 quick-tool groups with tool counts, a passport-photo standards widget using the sourced registry, a local-workspace panel, an ecosystem panel (CareerKit; AppDoctor waits for its official URL), a sponsor panel, and a Help & Guides page. Studios not built yet say "Coming soon".
- **Clear instructions on every tool page:** numbered "How to use" steps, a breadcrumb, and chips for what is true (nothing uploaded, works offline, no signup, no watermark). New shell text is translated into Telugu and Hindi (drafts, unreviewed).

### Phase 0 (audit)
- Audit: [docs/platform/PHASE0_AUDIT.md](docs/platform/PHASE0_AUDIT.md) (inventory, baseline, findings F1–F10, reuse map)
- Recovery checkpoint: commit `0da096f` on `main`, untouched. The tag `baseline/pre-unified-platform` exists locally only, because the session proxy refused the tag push
- Migration plan: [docs/platform/CAREERKIT_INTEGRATION.md](docs/platform/CAREERKIT_INTEGRATION.md) · Rules: [AGENTS.md](AGENTS.md) · Decisions: [docs/platform/DECISIONS.md](docs/platform/DECISIONS.md) · Risks: [docs/platform/RISK_REGISTER.md](docs/platform/RISK_REGISTER.md)

### Phase 1
- **Monorepo (D-003):** pnpm workspaces. The Node job agent moved to `tools/job-agent-local` with history kept (`git mv`). The web app moved from `apps/shipper` to `apps/web`. New packages and modules:
  - `packages/config`: brand from `VITE_BRAND_NAME`.
  - `packages/core`: tool registry and search.
  - `packages/ui`: shared form, print, download and opt-in storage helpers.
  - `modules/everyday-tools`, `modules/file-center` and `tests/e2e`.
- **Backend removed from the web app (D-004, audit F1):**
  - Convex, better-auth, Stripe, the sign-in/sign-up/reset pages, cloud sync, the live-board action and "Write with AI" are gone. The app is fully local.
  - Unused dependencies removed: React Router, Remotion, Playwright, libSQL, Kysely and others.
- **Fake data removed (audit F2, R7):**
  - The real-company sample listings are replaced by six fictional samples. Company names carry "(fictional sample)" and URLs point to `example.com`.
  - Samples are off by default, behind a labelled checkbox.
  - The Find view says live listings are not available yet.
- **Home page:** the tool directory, grouped by category, with accent- and case-insensitive search. Only tools with status `available` are listed.
- **Four new tools** (details in [docs/platform/TOOL_REGISTRY.md](docs/platform/TOOL_REGISTRY.md)):
  - Scientific Calculator Pro: own parser (no `eval`), degrees and radians, memory, history.
  - Regex Tester: runs in a Web Worker with a 1.5-second timeout, so catastrophic patterns cannot freeze the page. Groups, replace preview, JS literal copy.
  - Markdown Editor: GFM via micromark with raw HTML escaped. Remote images are blocked until the user allows them. Exports .md and standalone HTML, and prints to PDF.
  - Invoice Generator: exact decimal money arithmetic (BigInt minor units), tax grouped by rate, print/PDF, JSON save and open, and formula-safe CSV export. Business details are remembered only when the user opts in.
- **Security and privacy:**
  - A Content Security Policy is injected into production builds: no third-party origins, `connect-src 'self'`, `form-action 'none'`.
  - Every e2e test fails on any request to another origin, and on any console error or CSP violation.
  - A footer button clears all site data.
- **Accessibility:**
  - axe checks (WCAG 2.0/2.1 A and AA, serious and critical impact) run on every page, on desktop and mobile.
  - Fixed during this phase: label-in-name on the calculator and Markdown toolbars, task-list checkbox labels, low contrast in the invoice sheet, and the "Tracker" tab label.
  - The careers workspace now follows the OS reduced-motion setting.
- **Storage, backups and the résumé opt-in (audit F9 fixed):**
  - New `packages/storage`: a versioned IndexedDB key-value store. It falls back to memory when IndexedDB is unavailable (private modes), and repairs a database that lost its object store.
  - The careers workspace (résumé, drafts, tracker) is kept **in memory by default**. It is saved only after the user ticks "Remember my résumé and tracker on this device"; unticking deletes the saved copy (D-017).
  - Workspaces saved by the earlier version in `localStorage` are moved to IndexedDB once, the old key is deleted, and a notice on the Careers page says so and offers "Stop saving and delete it" (D-018).
  - New `/settings` page: what is stored, backup, restore, delete everything. Backups are one JSON file built in the browser, protected by a passphrase by default (PBKDF2-SHA-256 with 600,000 iterations, then AES-256-GCM; D-019). A wrong passphrase or a modified file is reported, never half-restored.
- **Languages (en, te, hi):**
  - New dependency-free `packages/i18n`: English source catalogue with fallback, `{var}` interpolation, plurals through `Intl.PluralRules`, and a catalogue checker for missing keys, unknown keys and placeholder mismatches (D-020).
  - The site shell, home page, Careers storage notices and the settings page are translated into Telugu and Hindi. **These translations are drafts that no native speaker has reviewed yet**, and the settings page says so (R12).
  - Tool pages stay in English for now; their names carry `lang="en"` so screen readers switch voice. Tool search matches English keywords only.
  - The language follows the browser's preference until the user picks one; `<html lang>` is set before first paint.
  - Noto Sans Telugu and Noto Sans Devanagari are self-hosted (OFL-1.1). Each is downloaded only on pages in its language (D-021).
- **Country preference:** a "Country" setting (not set by default, never detected automatically, never sent anywhere). Today it sets the invoice's default currency (D-022). The Careers search's own country field is not linked to it yet.
- **Clean-up:** 44 unused shadcn/ui components and 30 unused dependencies (Radix primitives, recharts, cmdk, vaul, date-fns, react-hook-form and others) removed.
- **Tooling:**
  - Lint covers the app, packages, modules and e2e specs.
  - CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on pnpm: install with a frozen lockfile, typecheck, lint, unit tests, build, e2e on desktop and mobile, job-agent tests, and deterministic evals.

### Phase 10 (Design and Photo Studios)
- **New module `modules/studios`** (category Create), 4 pages, all in the browser:
  - **Design Studio** (`/design-studio`): an SVG canvas editor written for this site (D-060). Text, rectangles, circles, lines and images; drag to move, handles to resize (Shift keeps the ratio; corner handles scale text), marquee and Shift-click selection, snapping to page and element edges and centres with pink guide lines, optional grid with snapping, align (six edges) and space evenly, group/ungroup, bring to front/send to back, duplicate, lock and hide, keyboard nudging and shortcuts (Ctrl+Z/Y/D/A/G, Delete, Escape), undo/redo (100 steps, a drag is one step), multiple pages (add, duplicate, reorder, delete), custom sizes with presets, page background, 8 original colour palettes, 6 system font stacks (D-061).
    - **17 original templates** built from shapes and text, no stock photos, icons or brand assets (D-062): event poster, sale flyer, festival poster, tri-fold brochure, wedding and birthday invitations, two-sided visiting card, logo starter, restaurant menu, product promotion, quote post, 4-slide carousel, video thumbnail, 3-slide presentation, certificate, résumé design, blank square.
    - **Downloads:** PNG, JPG, WebP (half, actual or double size; transparent background for PNG/WebP), SVG, and multi-page PDF (pages as pictures); several pages to images come as a ZIP. Project files (`.design.json`) save and reopen; opened files are validated value by value and may only contain embedded PNG/JPEG/WebP/GIF images, so a file can never make the page fetch anything (D-063).
    - The design is kept only if the user ticks "Keep this design on this device"; unticking deletes it.
  - **Photo Studio** (`/photo-studio`): layers (drawing layers, duplicate, reorder, show/hide, opacity, 8 blend modes), per-layer adjustments that stay editable (brightness, contrast, saturation, exposure, warmth, tint, hue), 8 filters with strength, blur, sharpen, layer masks painted with "Mask: hide/reveal", rectangle and magic-wand selections (tolerance, connected or global; invert, soften edge), brush, eraser, soften brush for retouching, blur/pixelate/auto-enhance/sharpen/fill/delete limited to the selection, plain-background removal and colour backgrounds, crop to selection, resize, rotate, flip, 2× upscaling, compare with original, undo/redo (15 steps), PNG/JPG/WebP download with transparency. Everything is classical image processing and labelled as such: no AI, no restoration, no watermark removal (D-064). A warning says not to alter passport, visa or ID photos. Photos are edited at up to 2500 px (D-065).
  - **Collage Maker** (`/collage-maker`): 10 layouts, 6 sizes (square, portrait, story, landscape, 4 × 6 in print, A4), gap, border, rounded corners, background colour or transparency, per-cell zoom and position, swap cells; exact pixel output.
  - **Asset Library** (`/asset-library`): one library shared by the three studios (images up to 4096 px). In memory by default; saved in this browser only after "Keep my asset library on this device", which shows when the save has finished; unticking deletes the saved copy and says so (D-066).
- Tests: 17 unit tests (adjustments, filters, auto levels, blur/sharpen/pixelate, colour and background selection, masks, dabs, crop/rotate/flip/resize including premultiplied downscaling, collage tiling without overlaps and cover cropping, alignment, distribution, snapping, resize handles, history, groups, pages, scaling, escaped SVG, project validation, every template) and 8 e2e tests per device.

### Phases 8–9 (Learning Academy and TechVisual)
- **New module `modules/techvisual`** (category Learn):
  - **TechVisual labs** (`/techvisual`, `/techvisual/<lab>`): three labs, each with an analogy, explanation, interactive experiment, failure, recovery, quiz, interview questions and references opened on their official pages:
    - *What happens when you open a web page*: a step-by-step animated request (DNS, TCP, TLS, HTTP, render) with cached/HTTPS toggles, two failures (NXDOMAIN, server 503) and recovery. The player starts paused, has play/pause, step, restart, speed and zoom, and a live caption for screen readers.
    - *Load balancing and self-healing*: a **simulated** three-node cluster (labelled "not a real Kubernetes cluster") with round-robin traffic, node failure and recovery, scaling 0–12 replicas, and a controller that can be paused to show what self-healing does (D-055).
    - *How tokenizers split text*: a toy byte-pair encoder trained in the page on a small built-in corpus; a slider shows the tokens after each merge.
  - **Code Playground** (`/code-playground`): JavaScript runs in a Web Worker inside a sandboxed iframe with an opaque origin and its own CSP (`connect-src 'none'`), so code cannot read site storage, reach the network, touch the page, or use `eval`; network, storage and worker APIs are removed in the worker; runs stop after 3 seconds (the worker and frame are destroyed); output is capped (D-054). e2e tests check each of these.
- **New module `modules/learning-academy`**:
  - **Learning Academy** (`/learn`): two original courses written for this site (no copied course material, D-056):
    - *How the Web Works: DNS, HTTP and APIs*: 3 chapters, 6 lessons.
    - *Software Testing Fundamentals*: 3 chapters, 6 lessons (partitions and boundaries, decision tables and states, bug reports, automation).
    - Each course has objectives, prerequisites, lessons with worked examples, knowledge checks, embedded TechVisual labs, coding exercises checked against expected output in the sandbox, chapter quizzes, an 8-question final assessment (pass mark 70%), a guided project with steps, interview questions and references.
    - Lesson pages: bookmarks, private notes (downloadable with the course notes as Markdown), completion, previous/next. The home page shows a weekly goal, streak, bookmarks and history.
    - Progress is kept in memory and saved only after "Remember my progress on this device"; unticking deletes it; "Delete my progress" clears everything (D-057).
    - A printable **completion record** after all lessons and a passed final, stating it is **not accredited** and not a certificate from any institution.
  - **Free Learning Resources** (`/learning-resources`): 9 free resources (MIT OpenCourseWare, MDN, The Python Tutorial, Pro Git, Kubernetes tutorials, freeCodeCamp, Microsoft Learn, AWS Skill Builder, Cisco Networking Academy), each opened on its site and labelled free, free with an account, or mixed free and paid (D-058).
- **In-app links:** plain links inside tool content now navigate inside the app instead of reloading the page, so in-memory state survives (D-059).
- Tests: 10 TechVisual unit tests (request steps and failures, cluster reconcile, failure, scaling, healing, BPE training and tokenizing), 10 Academy unit tests (course structure, every exercise's reference solution produces the expected output and the starter code alone doesn't, progress, certificate rules, notes export), and 10 e2e tests per device.

### Phase 7 (Global Newcomer Hub, Canada pilot)
- **New module `modules/newcomer-hub`** (category Move Abroad), 4 pages, all local:
  - **Newcomer Hub: Canada:** 14 official resources (SIN, IRCC off-campus work rules, Job Bank, FCAC bank accounts, Health Canada health cards, IRCC newcomer services, 211, CMHC renting, Ontario LTB, BC Residential Tenancy Branch, Alberta RTA, Québec TAL, Canadian Anti-Fraud Centre, IRCC fraud), each opened on its own site on 2026-12-05 and labelled government or non-profit. Filter by province (remembered as a non-personal setting) and topic. A **Job Bank search link** builder (only the keyword goes in the link; Job Bank's own filters set city and part time; nothing is fetched). A rental note: no listings, prices or landlords, never contacts anyone (D-051, D-052).
  - **Canada Settlement Checklist:** 12 steps from "before you leave" to "first month", each linked to its official source or a site tool (budget planner, work hours, scams); student-only steps appear when "I'm an international student" is ticked. Progress saved only on opt-in.
  - **Student Work Hours Tracker:** starts from IRCC's rule as read on its page (24 hours per week off campus during regular terms, unlimited during scheduled breaks, students track their own hours, remote work for an employer outside Canada doesn't count; page modified 2026-04-15), quoted with the source. The limit is editable; the user enters their school's break dates; weeks partly in a break are flagged "check the rules" rather than decided (D-053). CSV export with formula guard. Opt-in saving.
  - **Scam Awareness:** rental, job and government-impersonation warning signs as a checklist the user ticks (not a detector, nothing saved), with escalating advice and links to the CAFC and IRCC fraud pages.
- The newcomer budget reuses the existing Monthly Budget Planner (linked from the checklist) instead of a second copy.
- Tests: 12 unit tests (directory sourcing, filters, Job Bank link, week maths including breaks and outside-Canada work, CSV, checklist, scam advice) and 5 e2e tests per device.

### Phase 6 (student and everyday tools)
- **New module `modules/finance-tools`** (6 tools): EMI and loan repayment with schedule, prepayments and CSV; compound and simple interest with deposits; savings goal planner (deposit needed, or months to goal); bill splitter by shares to the exact cent; salary/hourly converter with a user-set overtime rule; monthly budget planner (opt-in saving, CSV). No tax, wage or exchange-rate data is built in (D-046, D-047).
- **New module `modules/student-tools`** (7 tools): GPA and CGPA on an editable grade scale (4-point and 10-point examples) with a user-entered percentage multiplier; weighted grade and mark needed; attendance (classes to attend or that can be missed); Pomodoro timer (clock-based, tab-title countdown, optional sound); flashcards with Leitner spaced repetition, CSV/TSV import and export (opt-in saving); APA 7 and MLA 9 citations for books, articles and web pages; a directory of 8 official scholarship programmes and 6 free learning/software resources, each checked on 2026-12-05 (D-048).
- **`modules/everyday-tools`** gains 7 tools: word and character counter (grapheme- and script-aware), text cleaner and case converter (duplicates, whitespace, sorting), text compare (line diff), age and date calculator, percentage calculator, unit converter with exact definitions, and a secure password generator (Web Crypto, rejection sampling).
- `packages/ui` gains `NumberField`, `toNumber` and `validNumber`: numeric text fields that show an inline error instead of silently clamping.
- Tests: 12 finance, 14 student and 14 utility unit tests; 19 e2e tests per device including one axe sweep over all 20 pages.

### Phase 5 (CareerKit integration)
- **New module `modules/career-kit`** (pure TypeScript, no React, no I/O): résumé sections and skill mentions, cross-portal dedupe, the evidence-based score, search and country filters, tailoring and cover notes. The web app's `lib/match.ts`, `lib/tailor.ts`, `lib/resume-text.ts`, the listing type and the résumé/preference types now re-export from it, so the careers pages run on the module (D-042).
- **Ported from `tools/job-agent-local`:** the requirement extractor (headed bullets, nice-to-have vs must-have, sentence fallback) and the posted-salary reader. The Node tool itself is unchanged.
- **Honesty guard:** the draft editor now flags skills from the posting that the draft claims but the résumé never mentions, as well as numbers not in the résumé (D-043).
- **Visa sponsorship, from the posting's own words (D-044):** each listing is classified as offered / may be possible / no sponsorship / doesn't say, and the sentence it is based on is quoted on the card. Relocation help is ignored. A posting that both offers and restricts is reported by its most restrictive sentence. A new "Visa sponsorship" filter hides roles that say no sponsorship, or shows only roles that offer it. Two fictional samples demonstrate it.
- **Scores are labelled "estimated match"** (card, review header, explanation), never an ATS score.
- **Careers country linked to the site country (D-045):** until the user picks a Careers country, the filter follows the country setting (US, UK, Canada and India have Careers filters); the field says so. Choosing a value, including "Any country", overrides it for Careers only. Workspaces saved before this change keep their stored "Any country".
- **Pipeline scaffold (D-007):** `PIPELINE.enabled` is `false` with no cleared sources, and `validateListing` defines what a pipeline record must satisfy (https URL, ISO date, known source, bounded fields) before the site would show it. Nothing fetches listings.
- Tests: 21 unit tests in the module (sponsorship cases including negation, relocation and mixed statements; dedupe; scoring; tailoring contains only résumé lines; honesty guard; requirements; pipeline validation) and 3 e2e tests per device.

### Phase 4 (Government Application Center)
- **New module `modules/gov-center`**, 4 pages, all local:
  - **Official Photo and Document Requirements:** a registry holding only what was read on official pages on 2026-12-05: US passport photo printed (travel.state.gov: 2 × 2 in, head 25–35 mm, white/off-white) and online renewal (JPG/PNG/HEIC/HEIF, 54 KB–10 MB), UK digital passport photo (GOV.UK: at least 600 × 750 px, 50 KB–10 MB, unaltered), Indian passport printed photo (passportindia.gov.in: 4.5 × 3.5 cm, plain white). Each links to its source (D-037).
  - **Passport and Application Photo Maker:** fixed-shape crop box (drag, arrow keys, size slider), head-size guide lines where the authority states a head size, exact output pixels at 300 DPI, a print sheet (4 × 6, A6, A4) with copies at their exact size, file checks on the downloaded file, and a labelled background estimate. It never retouches (D-038, D-039). For UK digital and US online photos it only checks the original.
  - **Signature Resizer for Forms:** finds the ink, crops to it, optionally whitens the paper (black or blue ink), fits without stretching into the required pixels and KB range (D-040).
  - **Upload Requirement Checker:** up to 20 files against a standard or the user's own requirement: type (from content), KB, exact/minimum pixels, DPI, PDF pages.
  - **Custom requirements** ("My own requirement") in all three tools, for exam notices and forms not in the registry; remembered on the device as non-personal values (D-041).
- **Not built in, on purpose:** exam photo/signature presets (for example SSC). The values found came only from third-party guides and SSC now uses live photo capture, so they would be unverified (D-037).

### Phase 3 (compression and PDF tools)
- **New module `modules/pdf-tools`**: 19 new pages, all running in the browser. No file leaves the device (the e2e guard fails any request to another origin).
  - **Merge PDF**, **Split PDF** (every page, every N pages, custom ranges, or extract chosen pages into one file), **Organise PDF Pages** (thumbnails; rotate, reorder, remove).
  - **Images to PDF** with **JPG, PNG and HEIC to PDF** pages: JPG and PNG are embedded unchanged, camera rotation (EXIF) is applied, page size A4/Letter/Legal/fit, margins.
  - **PDF to Images** with **PDF to JPG** and **PDF to PNG** pages: 72–300 DPI, chosen pages, ZIP download.
  - **Compress PDF** with **200 KB** and **1 MB** pages: lossless clean-up (keeps text; the original is kept if nothing is saved), pages as pictures, or fit a size limit (clean-up first, then the best resolution and quality that fit, D-034).
  - **Add Page Numbers**: six positions, four styles, first number, unnumbered cover pages, correct on rotated pages.
  - **PDF Metadata Viewer and Remover**: shows title, author, software, dates, XMP, earlier saved versions, attachments, forms and scripts. The cleaned file is read back to confirm nothing is left.
  - **Protect PDF** (AES-256, permissions) and **Unlock PDF** (needs the password and a confirmation; D-036). Both check the saved file.
  - **Redact PDF**: find text on every page, or draw boxes (mouse or touch), or black out whole pages. Redacted pages become pictures, so the content is removed, not covered (D-032). The saved file is read back and refused if anything remains.
  - **Text to PDF**: standard fonts, page size, wrapping, form feed for page breaks; other scripts are refused with a list of the characters.
- **Privacy in the PDF engine (D-031):** results are new documents, unreachable objects are removed before saving, and links to pages that aren't copied are cut, so removed pages and earlier versions are not hidden in the output. Unit tests count page objects to prove it.
- **Compress Image to a Size** (Phase 2 deferral done): a maximum and optional minimum in KB (D-033), quality first and dimensions only if needed, JPEG padding to reach a minimum, and pages for 20, 50, 100, 200 and 500 KB.
- **pdf.js data files self-hosted** under `/pdfjs/` with their licences; PDF scripts never run, and the QuickJS engine isn't shipped (D-035).
- **Signed PDFs** get a warning that any change invalidates the signature.
- **Fixed during this phase:**
  - Owner-restricted PDFs (no open password) opened in the viewer but every tool refused them. They now open with the empty password, as in every viewer (found by a unit test).
  - The PDF registry re-exported the engine, which put pdf-lib (about 590 KB) into every page's download. Pages now load it only on PDF tools.
  - Unlocking with the PDF library drops the title and author. This is stated on the page and in the registry rather than hidden.

### Phase 2 (universal image and file tools)
- **New module `modules/image-tools`** (details in [docs/platform/TOOL_REGISTRY.md](docs/platform/TOOL_REGISTRY.md)). Everything runs in the browser; no file leaves the device. There are 16 new pages:
  - **Image Converter:** JPG, PNG, WebP, AVIF, BMP, TIFF, GIF (first frame), SVG and HEIC/HEIF in; JPG, PNG, WebP, AVIF (where the browser can encode it), BMP and TIFF out. Batches of up to 100 files, download one by one or as a ZIP.
  - **Eight converter shortcut pages:** HEIC to JPG, HEIF to JPG, HEIC to PNG, JPG to PNG, PNG to JPG, WebP to JPG, AVIF to JPG and SVG to PNG. They are the converter with a preset output format (registry field `variantOf`, D-028) and appear as links under the converter on the home page.
  - **Image Compressor:** quality and an optional maximum size. It never returns a file bigger than the original: it keeps the original and says so.
  - **Image Resizer:** fit, fill, exact, width, height, longest side and percent. No enlarging unless the user allows it, and a 16,384-pixel limit per side.
  - **Image Cropper:** a drag box with handles, keyboard control (arrows move, Alt+arrows resize), exact pixel fields and aspect presets.
  - **Rotate and Flip Images:** 90° steps and flips, with a live preview, over a batch.
  - **Image Metadata Viewer and Remover:** shows camera, dates, owner and GPS location (with a warning), then removes them. JPG, PNG, WebP and GIF are cleaned without re-compressing (D-026). The orientation and colour profile can be kept. Each cleaned file is read again and offered only if nothing personal remains.
  - **Image Dimensions and DPI Checker:** pixels, megapixels, aspect ratio, DPI and print size for many files. It changes the DPI of JPG, PNG, BMP and TIFF files without re-compressing.
  - **File Inspector:** identifies any file by its content, not its name, and warns when they disagree. It also shows the size and dates, SHA-256 with a copy button, image details, ZIP contents (listed without extracting, with zip-bomb, unsafe-path and encryption warnings), the PDF version and the first bytes.
- **Own parsers instead of libraries (D-025):** format sniffing by signature, and readers for EXIF/TIFF, HEIF boxes, JPEG segments, PNG chunks, WebP, GIF, BMP, SVG sizes and ZIP central directories. All are fuzzed in unit tests with truncated and corrupted input, and none may throw.
- **HEIC/HEIF decoding (D-023):** libheif-js 1.23.5 (LGPL-3.0) runs in a separate worker and loads only when a HEIC or HEIF file is opened: about 1.46 MB of wasm (484 KB gzipped) plus 91 KB of glue. The browser's own decoder is tried first, which only Safari has. The LGPL text and a notice with the source location are served under `/licenses/`.
- **Limits and safety (D-027):** 200 MB per file, 100 megapixels per image and 100 files per batch. Unreadable, damaged and oversized files are flagged as soon as they are added, before any decoding. Two outputs that would share a name are numbered.
- **CSP:** `script-src` now includes `'wasm-unsafe-eval'`, which allows compiling WebAssembly and nothing else (D-024).
- **Error pages (Phase 1 gap fixed, D-029):** a crashing page shows a translated error page inside the site with "Try again" and a link home. Unknown addresses show a "Page not found" page. An outer boundary catches errors outside the router.
- **Fixed during this phase, after screenshots and e2e runs:**
  - HEIC files failed metadata removal because the check counted the standard sRGB profile Chromium writes into re-encoded JPEGs.
  - Thumbnails of formats the browser can't display showed a broken image.
  - PNG and BMP DPI showed as 72.01, which is pixels-per-metre rounding.
  - Megapixels showed "0.00" for small images.
  - The File Inspector had an invalid definition-list structure (axe).
  - The DPI table's horizontal scroll area couldn't be reached by keyboard on mobile (axe).

## Actual test results (2026-12-06, after the test-report fixes and redesign, run in this session)
| Suite | Result |
|---|---|
| `pnpm typecheck` (all workspace projects) | Pass |
| `pnpm lint` (app, packages, modules, e2e) | Pass, 0 problems |
| Unit tests: `packages/core` | 6/6 pass |
| Unit tests: `packages/storage` (IndexedDB via fake-indexeddb, backups) | 10/10 pass |
| Unit tests: `packages/i18n` | 6/6 pass |
| Unit tests: `packages/config` (countries) | 4/4 pass |
| Unit tests: `apps/web` (translation catalogues, error and not-found pages) | 6/6 pass |
| Unit tests: `modules/file-center` (invoice) | 30/30 pass |
| Unit tests: `modules/everyday-tools` (calculator, regex, Markdown, text, dates, units, percentages, passwords) | 100/100 pass |
| Unit tests: `modules/image-tools` (sniffing, all format readers, fuzzing, metadata stripping, DPI, geometry, names, BMP, ZIP, target size) | 52/52 pass |
| Unit tests: `modules/finance-tools` (loan schedules, compounding, savings, bill shares, pay, budget) | 12/12 pass |
| Unit tests: `modules/student-tools` (GPA/CGPA, grades, attendance, Leitner, card import, Pomodoro, APA/MLA) | 14/14 pass |
| Unit tests: `modules/newcomer-hub` (directory, Job Bank link, work-hour weeks and breaks, CSV, checklist, scam advice) | 12/12 pass |
| Unit tests: `modules/techvisual` (request steps, cluster simulation, BPE tokenizer) | 10/10 pass |
| Unit tests: `modules/learning-academy` (course structure, exercise solutions, progress, completion rules, notes) | 10/10 pass |
| Unit tests: `modules/studios` (pixel operations, selections and masks, geometry, collage layouts, design model, snapping, history, SVG, project validation, templates) | 17/17 pass |
| Unit tests: `modules/career-kit` (sponsorship, dedupe, scoring, tailoring, honesty guard, requirements, pipeline validation) | 21/21 pass |
| Unit tests: `modules/media` (WAV read/write, gain, fades, resampling, speed, EQ responses, silence detection and removal, noise gate, multi-track mixing, pan, mute/solo, ripple delete, Ogg pages and CRC) | 18/18 pass |
| Unit tests: `modules/gov-center` (registry sourcing and consistency, validation, custom requirements, crops, edge statistics, ink detection and cleaning, print sheets) | 14/14 pass |
| Unit tests: `modules/pdf-tools` (ranges, open/scan, merge, pick/rotate, removed-page leak, garbage collection, page numbers, metadata, protect/unlock, owner-only passwords, images and text to PDF, registry) | 23/23 pass |
| `pnpm build` (web app) | Pass |
| E2E + axe, desktop Chromium and mobile Chromium (Pixel 7) | 285 pass, 3 skipped (desktop-only tests on the mobile project), 0 failed, after the last code change. Phase 12: 7 tests per device on committed ffmpeg test-pattern fixtures (axe on 4 pages and the studio with media; every quick-tool output probed in Node with mediabunny for container, size, length and codecs: trim, MOV→MP4, WebM→MP4, mute, square crop, rotation, split, merge at 854×480 with sound, compress; WAV decoded, GIF decoded for size, frame count and loop, frame ZIP entries counted; studio import, keyboard split and undo, text overlay, SRT, WebM export probed, project file without media). Phase 11: 6 tests per device with Chromium's fake microphone and camera (axe on all 4 pages and the studio with clips; clips, move between tracks, undo/redo, mute, normalize checked at −1 dB peak in the exported WAV, keyboard move and delete; split at the playhead and a fade starting at silence; recording in the studio and the voice recorder only after Start, pause/resume, WAV download decoded and checked; converter to 16 kHz mono with trimmed ends checked by length and peak, Opus file checked page by page and decoded back by the browser; camera recording downloaded and checked for a WebM header). Also new on 2026-12-06: offline test (service worker, PDF merge offline, offline reload), every route at 320 px with no sideways scroll, home page studios, groups, search and passport widget, All tools filtering, how-to toggle and axe, mobile menu. New in Phase 10: 8 tests per device (axe on all pages and the editor; template, text editing, keyboard nudge, align, undo/redo, grouping, hiding and keyboard delete; mouse drag; PNG at 1× and JPG at 2× checked for exact pixels, SVG without remote references, a two-page PDF; project save and reopen, and a project with a remote image refused; images placed from the shared library; draft kept only on opt-in and deleted when unticked; photo background removal checked for transparent corners and an opaque subject, colour background, exposure undo, rotation; brush strokes, rectangle selection fill and JPG export checked by pixel; a 2 × 2 collage checked cell by cell at 1080 × 1080 and 1920 × 1080; asset library saved only on opt-in and removed from IndexedDB when unticked). Phases 8–9: 10 tests per device (axe on all pages; lesson completion, bookmarks, notes; chapter quiz and final assessment scoring and the non-accredited completion record; opt-in saving and deletion; exercise checking; sandbox isolation: storage, network, parent page and eval blocked, endless loop stopped, errors reported; lab player steps and failure modes; cluster failure and self-healing; tokenizer merges; resource filter). Phase 7: 5 tests per device (axe on all 4 pages; province filter, remembered province, https-only links, Job Bank link; checklist student steps and opt-in saving; work-hour totals, limit validation, breaks, outside-Canada hours, CSV, not saved without opt-in; scam self-check). Phase 6: 19 tests per device (EMI schedule and CSV, compounding, bill shares, pay, budget opt-in, GPA on an edited scale, grades, attendance, flashcards, APA/MLA, directory links, Pomodoro, text, dates, percentages, units, passwords, plus an axe sweep of all 20 pages). Phase 5: 3 tests per device (sponsorship badges, quotes and filter; estimated-match label; country link). Phase 4: 8 tests per device (synthetic portraits and signatures; outputs checked for exact pixels, DPI, KB range and white signature paper). Phase 3: 16 tests per device. Every PDF is generated by the test, and each download is read back in Node with pdf-lib and pdf.js: page text and order, rotation, page count, encryption, metadata, redacted text absent from the bytes, size limits. Phase 2: 22 image-tool tests and 1 site test per device. They download each result and check it: format, pixel size, the colour of each quadrant (rotation, flip, crop and EXIF orientation), metadata gone after removal, DPI written, SHA-256 matching Node's |
| `tools/job-agent-local` tests | 67/67 pass (same as baseline) |
| `tools/job-agent-local` deterministic evals | Exit 0, all floors met (form answers 100%). The committed `evals/RESULTS.md` was left as it was, because it records an earlier `--llm` run |
| `pnpm audit` (all dependencies) | No known vulnerabilities (baseline: 134 in the web app) |
| Font loading check (request log) | English pages load no Indic font; Telugu pages load only Noto Sans Telugu; Hindi pages load only Noto Sans Devanagari |
| Firefox / WebKit | **Blocked:** only Chromium is installed in this environment |
| Safari's native HEIC decoding | **Blocked:** needs Safari. The libheif fallback is what was tested |
| Real devices and screen readers | **Blocked:** needs manual testing |
| Native-speaker review of Telugu and Hindi | **Blocked:** needs reviewers (R12) |
| Paid-API eval suites | Not run (they need paid keys, and the hosted site must not use them) |

## Pending
- Audio: MP3/AAC export (needs an encoder; not offered), project files for the Audio Studio, transcripts and subtitles (Phase 13), automatic screen recording tests (headless Chromium can't pick a screen without a prompt; camera recording is tested).
- Studios: moving and scaling image layers inside the Photo Studio (they are placed centred), curves and levels with a histogram, a pen tool and freehand shapes in the Design Studio, icon and illustration sets (need permissively licensed artwork), self-hosted display fonts (each needs an OFL or similar licence), AI background removal and restoration (would need a local model and validation; not offered).
- Learning Academy: more courses (the brief's catalogue is large; each needs original, reviewed content, so none were added as placeholders), Python and SQL playgrounds (need a local runtime such as Pyodide or sql.js), more TechVisual labs, and translated course content.
- Newcomer Hub: other countries (UK, US, Australia, Germany), the remaining Canadian provinces' tenancy pages, and French versions. Each needs its own official sources checked.
- Student items from section 19 not built yet: timetable, assignment, exam and revision planners; private study notes; typing speed test; aptitude, reasoning, placement and viva practice (need sourced question banks); guided projects and portfolio recommendations; internship and hackathon directories; student discounts; free certifications directory beyond the current list.
- Finance and utility items from section 20 not built yet: rent affordability, currency budgeting, tax estimates (need versioned official rules), time zone converter, countdown and stopwatch, QR and barcode generators (need a vetted encoder), private notes, grocery and checklist makers, colour tools, font preview, teleprompter, meme and sticker makers, caption templates.
- Remaining image items from section 10 of the brief: collage maker, screenshot editor, batch rename.
- Remaining PDF items from the brief: annotation, drawn signatures, searchable PDF (OCR, which needs a large local engine such as Tesseract), Office document conversions, a full PDF viewer. Redaction of scanned text depends on the user drawing boxes until OCR exists (R16).
- Owner review of HEVC patent exposure before any public release that decodes HEIC (R10).
- Colour-managed conversion: wide-gamut photos are converted to sRGB by the browser (R14).
- `docs/platform/JOB_SOURCES.md` and turning on the static job-data pipeline (D-007). The scaffold exists and is off; it waits for the terms review in R1.
- Porting the TF-IDF evidence retriever and the deterministic eval suites from `tools/job-agent-local` to run against `modules/career-kit` (the module currently uses the existing phrase matcher).
- Cross-browser runs (Firefox, WebKit) in CI.
- Native-speaker review of the Telugu and Hindi catalogues.
- Translating tool pages, and localised search keywords.
- The entry script is 623 KB (190 KB gzipped) after Phase 17, mostly React DOM, the router and the tool registry the home page needs; translations already load on demand (Phase 16). Splitting the registry's long text (limitations, keywords) from the data the home page shows is the next candidate.

## Known defects
- **Lint:** the previous 15 errors and one warning were fixed on 2026-12-10; local `pnpm lint` reports zero findings. Character sets are preserved through explicit Unicode escapes/code-point checks; the empty statement, unused directive and untyped schema assertion were cleaned up.
- **Preview deploys (found 2026-12-06):** the preview stopped rebuilding on push after commit 80c2bc0 (Phase 10), although the project is still connected to this branch, so the owner saw an old build. A build of c3a9549 was started by hand through the Cloudflare API and succeeded. Until the GitHub trigger works again, each push is followed by a manual deploy of the preview only.
- `@axe-core/playwright` resolves its `playwright-core` peer to 1.65.2 (the version `tools/job-agent-local` uses), next to the pinned 1.63.0 used by the e2e runner. axe imports it for types only, so there is no runtime effect. Forcing one version would break the job agent's own Playwright, so this is left as is.

## Blockers
None for development. **Preview site (owner-approved, 2026-12-05):** https://toolkit-preview-7d5.pages.dev, a Cloudflare Pages free-plan project that rebuilds on every push to this branch (D-009). Owner approval is still needed for a production launch, any domain, and changes to the GitHub Pages test site.

## Cost implications
None. No services or paid APIs were added. Phase 3 adds about 3.4 MB of pdf.js data files and the PDF chunks, downloaded only on PDF pages and only the parts a PDF needs. Phase 2 adds about 1.6 MB of static files (the HEIC decoder), downloaded only by people who open HEIC files. Removing Convex, Stripe and paid AI took out every recurring-cost dependency in the web app. Everything runs as static files.

## Next implementation task
Owner decisions: approve a production launch and its address (RELEASE.md), a feedback address, a business contact, and whether to measure (D-122). Engineering: finish CI verification, translate tool pages, and resume Phase 14 when the owner asks.
