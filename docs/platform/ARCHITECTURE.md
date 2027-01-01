# Architecture

## Principles
- Static files only. There is no application server, database or paid API.
- Personal data stays in the browser.
- Each tool is a module with its own tests and its own lazily loaded chunk.

## Layout
```
apps/web/                 React 19 + Vite 7 + TanStack Router (file routes, automatic code splitting)
  src/routes/             One file per page; a tool route is a thin wrapper: <ToolPage id> + the module's component
  src/lib/site.ts         Brand, combined tool registry, page titles
  src/i18n/               Message catalogues: en.ts (source), te.ts, hi.ts (drafts, unreviewed)
  src/routes/settings.tsx Language, country, what is stored, backup, restore, delete everything
  src/components/         CareerKit UI (React); shell/ (sidebar, top bar, search, mobile menu), home/ (illustrations,
                          passport widget)
  src/lib/catalog.ts      Tool groups for the home page and All tools page (live and "coming soon")
  src/lib/howto.ts        Numbered "How to use" steps per tool, shown by ToolPage
  src/lib/offline.ts      Service worker registration, offline status, "Download for offline use"
  sw/sw-template.js       Service worker source; vite.config.ts writes dist/sw.js with the build's file list
packages/
  config/                 Brand from environment (VITE_BRAND_NAME): the product name is not hard-coded
  core/                   ToolEntry type, categories, registry validation, tool search
  ui/                     Shared UI and browser helpers: Field, Button, ToolHeader, Limitations,
                          downloadFile, readTextFile (size-limited), printElement, useOptInStorage, usePreference
  storage/                IndexedDB key-value store (memory fallback), encrypted backup/restore, clear all site data
  i18n/                   Locales, translator (fallback, plurals, interpolation), catalogue checker, React LocaleProvider
modules/
  career-kit/             Pure careers logic: résumé parsing, dedupe, estimated match, tailoring, honesty guard,
                          requirement extraction, sponsorship classifier, pipeline scaffold (off) and record validation
  everyday-tools/         Calculator, Regex Tester, Markdown Editor, text tools, dates, percentages, units, passwords
  finance-tools/          Loans, interest, savings, bill splitting, pay and overtime, budget (engine.ts, tools/)
  student-tools/          GPA/CGPA, grades, attendance, Pomodoro, flashcards, citations, sourced resource directory
  file-center/            Invoice Generator
  newcomer-hub/           Canada pilot: sourced official-resource directory, settlement checklist, student work-hours
                          tracker (IRCC rule quoted), scam self-check, Job Bank search link (nothing fetched)
  techvisual/             Simulation engines (request steps, cluster, toy BPE), animation player, quiz, labs,
                          code playground client (talks to apps/web/public/sandbox/ by postMessage)
  media/                  Audio engine (WAV, gain, fades, resampling, EQ, silence, noise gate), multi-track project
                          model and mixer, Ogg Opus writer for WebCodecs output; Audio Studio, Audio Converter,
                          Voice Recorder, Screen Recorder (record/: consent-first MediaRecorder hook)
  video/                  engine/: project model (tracks, clips, keyframes, transitions), frame timing, captions
                          (SRT/VTT), chroma key, GIF encoder (all pure, unit tested); browser/: sources, drawFrame
                          (shared by preview and export), preview engine, WebCodecs export via mediabunny (D-078);
                          studio/: Video Studio UI; quick/: one-step tools on mediabunny's Conversion
  studios/                Design Studio (SVG document model, snapping, history, templates, export), Photo Studio
                          (pixel engine, layers, masks, selections), Collage Maker, shared opt-in asset library
  learning-academy/       Course data (original content), progress engine and opt-in store, course and lesson pages,
                          completion record (not accredited), free resource directory
  image-tools/            Image converter, compressor, resizer, cropper, rotate/flip, metadata, DPI, file inspector
    src/engine/           Pure byte-level code: sniffing, EXIF/HEIF/JPEG/PNG/GIF/BMP/SVG/ZIP readers, metadata
                          stripping, DPI writing, resize geometry, names, BMP encoder (unit tested in Node)
    src/browser/          Decoding (createImageBitmap, utif for TIFF, libheif worker for HEIC), canvas rendering
                          and encoding, ZIP output
    src/components/       File picker (button, drop, paste), batch runner, result list, output options
    src/tools/            One component per tool; the second batch shares mode-driven components
                          (PageTools, StampPdf, LayoutPdf, InspectPdf, PdfText, FlattenPdf, ExtractPdfImages,
                          PdfViewer), each route passing its mode
    src/more-tools.ts     Registry entries for the second batch
  gov-center/             Government Application Center: sourced standards registry, photo maker, signature
                          preparation, upload requirement checker
    src/engine/           Standards (with sources), validation, custom requirements, crop maths, edge statistics,
                          Otsu ink detection, print-sheet layout (unit tested in Node)
  dev-tools/              Developer, data, text, security and utility tools
    src/engine/           Pure functions: encodings, JSON/YAML/TS, CSV, text, numbers and colours, hashes
                          and tokens, XML (unit tested with published vectors)
    src/meta.ts           Names, descriptions, groups, limits, presets (imported by the registry)
    src/specs.ts          Per-tool input, options and engine call (loaded only by tool pages)
    src/TextTool.tsx      The one page component for all of them
  pdf-tools/              Merge, split, organise, images to/from PDF, compress, page numbers, metadata,
                          protect, unlock, redact, text to PDF, and (more.ts) page orders, stamps,
                          N-up/booklet/resize layout, crop, inspection, attachments, image extraction, flatten
    src/engine/           @cantoo/pdf-lib code: open/scan, pick and merge pages (new document, cross-page
                          references cut, garbage collection), numbering, metadata, encryption, images and
                          text to PDF, picture pages (unit tested in Node)
    src/browser/          pdf.js: open for viewing, render, page text, find-text boxes, rasterise with boxes
    src/components/       PDF list (password prompt, signature warning), results, page thumbnails
    src/tools/            One component per tool
tools/job-agent-local/    Optional local Node CLI (user's own API key); never part of the hosted site
tests/e2e/                Playwright + axe, desktop and mobile Chromium, against the production build
```

## MCP server for agents
`apps/mcp-server` (`toolkit-mcp`) offers the tools to AI agents over the Model Context Protocol (D-098 to D-101):

- **Protocol:** our own JSON-RPC 2.0 over stdio, with no runtime dependency. It offers only the `tools` capability.
- **Catalogue (`src/catalog.ts`):**
  - text tools are generated from `dev-tools` META and SPECS, with each option becoming a JSON Schema property
  - hand-written adapters cover the everyday, finance and student engines, the pdf-tools engine (on file paths) and the image-tools engine
  - a PNG codec of our own (`src/png.ts`) runs on the runtime's zlib
- **Shared engines:** a fix to an engine changes the website and the server together. Engines must stay free of DOM APIs to be usable here.
- **Safety:**
  - no network
  - new output files only; inputs are never overwritten
  - argument validation with readable `isError` results
  - a 1,000,000-character result cap
- **Builds (`scripts/build.ts`):**
  - a Node/Bun `.mjs` bundle
  - `bun --compile` standalone binaries for five platforms
  - THIRD_PARTY_NOTICES.txt from the bundle's metafile, with a licence allow-list
  - SHA256SUMS
- **Docs:** `docs/platform/MCP_TOOLS.md` is generated from the catalogue, and a test keeps it current.

## Private AI models
`modules/private-ai` runs models on the device only. Model files are copied at build from pinned npm packages to `/models/` (the build checks each against `src/manifest.ts`) and are never precached by the service worker. A tool's `ModelGate` lists what it needs with sizes and licences and downloads only on the user's click; `manager.ts` streams each file, checks its size and SHA-256, and stores it in the `private-ai-models-v1` cache. Tools read files back through `readFile`, which checks them again. OCR starts tesseract.js from a blob made of the verified worker and engine scripts; language data is served to it from the same cache, so no request leaves the page (D-106 to D-108). The Private AI Models page lists and removes stored models.

## Workspace (Phase 15)
- **Hand-off** (`packages/core/src/handoff.ts`, D-110): `configureHandoff` is called once by the web app with the receiving tools (`apps/web/src/lib/handoff.ts`). `SendTo` in `@platform/ui` offers the receivers that accept the result files and `useHandoff` in a receiving picker takes them. Files stay in memory, are taken once and expire after 5 minutes.
- **Favourites and recents** (`packages/core/src/usage.ts`, D-111): `ToolPage` shows the star and records each visit. Recents are tab-only unless remembered.
- **My data** (`/my-data`): `apps/web/src/lib/my-data.ts` groups IndexedDB and localStorage keys by area for display and deletion.

## Module contract
Each tool has three parts:
- **`engine.ts`:** pure functions with no DOM access. Unit tested with Vitest.
- **A React component:** the default export, loaded lazily by the route.
- **A `ToolEntry`** in the module's `tools` array. It records:
  - category, route and keywords;
  - input and output formats;
  - processing location and privacy class;
  - offline support, browser requirements and dependencies;
  - known limitations and status.

A new tool needs only:
1. a module export;
2. a route file;
3. a registry entry;
4. its tests.

## Data and privacy
- **Personal data** (invoice business details, Markdown drafts) is written to storage only through `useOptInStorage`. It writes only while the user's opt-in is on, and deletes the key when the opt-in is turned off (D-014).
- **Preferences** that are not personal (angle unit, layout) use `usePreference`.
- **Careers workspace** (résumé, drafts, tracker) is held in memory and saved to IndexedDB only while the user's "Remember" option is on (D-017, D-018).
- **Backups:** `/settings` exports one JSON file with all site data, encrypted with a passphrase by default (D-019), and restores it after full validation.
- **Clearing data:** the footer's "Clear all site data" and the settings page remove localStorage, sessionStorage and the IndexedDB database.
- **Untrusted input:**
  - File reads are size-limited.
  - Image files are identified by signature, not extension, and SVG is refused.
  - Imported JSON is validated and sanitised field by field.
  - CSV cells that start with `= + - @` (and tab or CR) are prefixed so spreadsheets do not run them as formulas.
- **Markdown** is rendered with raw HTML disabled (D-010). Remote images are replaced by a placeholder until the user allows them.
- **Regular expressions** run in a Web Worker with a timeout (D-013).
- **Images and other files** (image tools) are read with `File.arrayBuffer()` and never leave the browser. Each file is identified by signature and checked against size, pixel and batch limits from its header before decoding (D-027). Results are offered as downloads made in the browser. Metadata removal verifies its own output (D-026).

## Security
- **Production builds** get a CSP `<meta>` tag (D-011): `default-src 'self'`, `script-src 'self'` (no JavaScript evaluation or WebAssembly compilation in the document, D-146), `worker-src 'self' blob:`, `connect-src 'self'`, `object-src 'none'`, `form-action 'none'`, plus `img-src` for data/blob/https (images the user chose to load) and `media-src 'self' blob:` (playing back audio and video made on the device, D-074).
- **Decoder workers** get their own HTTP policies on the exact hashed files emitted by the build. HEIC and PDF.js use same-origin code and data. The OCR worker accepts a single local blob assembled from SHA-256-checked model files and reads languages from Cache Storage. Its policy blocks network connections. Only these three worker policies include `wasm-unsafe-eval` (D-146).
- **Referrer:** the page sets `no-referrer`.
- **Errors:** router error and not-found pages render inside the site, and an outer boundary catches the rest (D-029).
- **Third-party licences:** `apps/web/public/licenses/` serves the LGPL text and a notice for the HEIC decoder (D-023).
- **E2E guard:** the e2e suite fails on any request to a different origin, and on any console error or CSP violation (D-015).

## Testing
| Layer | Tool | Runs |
|---|---|---|
| Logic | Vitest | `pnpm test` |
| Types | `tsc` per project | `pnpm typecheck` |
| Lint | ESLint (root config reusing apps/web's) | `pnpm lint` |
| Browser behaviour, network isolation, accessibility | Playwright 1.63 + axe-core | `pnpm e2e` (builds must exist: `pnpm build`) |
| Local job agent | Vitest + deterministic evals | `pnpm test:job-agent`, `pnpm eval:job-agent` |

CI runs all of the above on every push and pull request.

## Performance
Route-level code splitting keeps each tool in its own chunk, measured on 2026-12-05 (end of Phase 3):

| Chunk | Minified size |
|---|---|
| Calculator | about 16 KB |
| Regex Tester | about 11 KB |
| Invoice Generator | about 23 KB |
| Markdown Editor, including micromark | about 86 KB |
| Image tool pages (each) | about 3–7 KB, plus a shared image-tools chunk (about 28 KB) and results/ZIP chunk (about 21 KB) |
| TIFF codec (utif + pako) | about 85 KB, only for TIFF |
| HEIC decoder (libheif-js) | 1.46 MB wasm (484 KB gzipped) + 91 KB glue, only for HEIC/HEIF |
| PDF tool pages (each) | a few KB, plus the shared PDF chunk with @cantoo/pdf-lib (about 590 KB, 252 KB gzipped) |
| pdf.js (on first PDF opened) | about 452 KB plus its worker; data files from `/pdfjs/` (3.4 MB in all) only as a PDF needs them |
| Shared entry (includes the en/te/hi shell catalogues and the tool registry) | about 460 KB (144 KB gzipped) |
| Settings page | about 6 KB |
| Noto Sans Telugu / Devanagari (script subset, woff2) | about 124 KB / 121 KB, each downloaded only on pages in that language |

The PDF and .docx résumé parsers load only when they are used.

**Budgets (Phase 17, D-117):** `pnpm --filter @platform/web budget` runs in CI after the build and fails if the first load (entry script, stylesheet, preloaded font) is over 235 KB gzipped, the entry script over 205 KB, the stylesheet over 24 KB, or any later script over 260 KB (the PDF worker is exempt). On 2026-12-08 the entry script was 623 KB (190 KB gzipped) and the first load 221 KB.

## Search and install (Phase 17)
`apps/web/build/pages.ts` runs at build time (D-116). It reads the tool registry (`src/lib/registry.ts`, plain data) and writes `dist/<route>.html` for every available tool and four static pages: the page's own title, description and social tags, and a plain summary in `#root` that the app replaces on start. It also writes `manifest.webmanifest` and `robots.txt`; with `VITE_SITE_URL` set to an https origin it adds `sitemap.xml`, canonical links and `og:url`. `ToolPage` keeps the description in step during in-app navigation. Settings offers "Install as an app" when the browser fires `beforeinstallprompt` (`src/lib/install.ts`). The service worker is unchanged: navigations go to the network first, so online visitors get each page's own file and offline ones get the cached app shell.

## Offline
On a first visit the service worker installs the shell and asks open tabs which build assets they loaded. It saves the matching files before taking control. A tab with Save-Data enabled requests only the shell. Later requests cache additional build assets as used. The complete pack requires an explicit download in Settings. Navigation tries the network first and falls back to the cached shell. Hashed assets use the cache first. A new worker retires previous build caches on activation and open pages refresh their assets. The worker never caches user documents or search terms.

## Languages
- English (`apps/web/src/i18n/en.ts`) is built in; `te`, `hi`, `es` and `ar` are loaded on demand by `loadLocale` (and before the first render for a saved choice). Arabic sets `dir="rtl"`: use logical classes (`ms-`, `pe-`, `start-`, `text-end`, `border-s`) rather than left/right, and keep English content in `lang="en"` elements (D-114).
- `packages/i18n` provides the translator; `apps/web/src/i18n` holds the catalogues. English is the source; a missing key falls back to English.
- Tool-content localization is progressing through explicit source phrases in `scripts/i18n/tool-phrases.json`; `node scripts/i18n/build-tool-catalogues.mjs` generates separate chosen-language JSON chunks under `apps/web/src/i18n/content`. `SourceTextProvider` uses the existing LocaleProvider, loading/cache/version notifications and interpolation helpers. Public `@platform/ui` hooks/components let modules translate interface copy without depending on the host app. Files, filenames and user-written text are never translated or sent to a service. Missing static paragraphs are marked English; unconverted tool interiors keep their English/LTR boundary. Initial four converted interiors follow the interface direction, while numeric text inputs remain LTR. Complete content/metadata/studio coverage and native-language review remain pending.
- The locale comes from the saved choice, else the browser's languages, else English. `<html lang dir>` is set in a layout effect so fonts are chosen correctly on first paint (D-021).

## Code sandbox
`apps/web/public/sandbox/runner/index.html` and `../runner.js` are served as static files and loaded in an `iframe sandbox="allow-scripts"` (opaque origin) with their own strict CSP. The runner builds a Web Worker from the user's code with network and storage APIs removed and relays console output to the parent. The parent gives the runner its own startup timeout and stops execution after 3 seconds by recreating the frame (D-054). Offline, the parent supplies the same fixed bootstrap via `srcdoc` because the opaque frame cannot depend on the site's navigation cache. Only the build-generated script hash can authorize that inline bootstrap (D-169). User code never enters the HTML. The isolated frame retains its own restrictive policy and no same-origin access.

## Manual watermark area repair (D-140)
The three `/image-watermark-remover`, `/pdf-watermark-remover` and `/video-watermark-remover` tools reuse `@platform/image-tools/repair`, a public lazy interface. `engine/repair.ts` validates bounded rectangles and estimates RGBA pixels from four clean edges, or copies a user-selected clean patch. `browser/repair.ts` transfers only the selected area plus a one-pixel boundary to its worker and supports termination/restart; source media stays in memory and is never changed. Selection uses percentages, pointer drawing has equivalent labelled number controls, and touch drawing is explicitly enabled so normal page scrolling remains possible.

Image output is a new PNG. PDF output uses newPdf/savePdf: selected pages are rendered and repaired as lossless images; untouched pages are copied through pickPages. Saved pages are reopened to check page count and absence of underlying text. Video uses the existing mediabunny Conversion process callback, owning each canvas before awaiting the pixel worker, and re-encodes every frame while preserving timing and supported audio. These browser-dependent tools are deliberately absent from MCP. No new dependency, network origin, storage key or backend is introduced.

## Financial display and group precision

The existing finance routes wrap their tool in `FinancialTool`, which supplies the current interface locale and independently chosen initial currency to the module's public `./formatting` provider. Visible numeric input is separated from canonical in-memory values, so changing formatting cannot reinterpret an amount. Numeric locales accept supported native digits and validate grouping rather than deleting invalid text. Display preferences remain in component memory; existing explicit country preferences and opt-in financial workspaces keep their current storage keys.

Finance engine precision arguments are optional and default to the existing two decimals. Version-1 shared-expense files retain that precision. New explicit-precision groups use version 2 with a validated 0–4 decimal `precision`; amounts remain integer minor units. A populated legacy group is never silently rescaled. Older readers reject the new version. PDF exports reuse the existing public PDF engine and do not create a backend.


## Invoice language and portable text output

The file-center invoice uses the public shared `@platform/i18n/numbers` helpers for exact locale input/presentation. Finance retains its previous formatting interface as reexports; amounts remain canonical strings and existing saved grouped values are not reinterpreted on locale changes. Direct invoice PDF export renders localized lines on the device. The same line measurements place a non-painting text layer with a Unicode map over the canvas image. The picture-only export omits that layer. Arabic columns and parties mirror while user-written content is preserved.

Independent saved-print extraction found Unicode mapping failures in Chromium's Telugu/Hindi/Arabic PDFs. No font experiment is shipped. The warning is visible and a standalone HTML export preserves the actual Unicode DOM text, headings, table headers and RTL direction without scripts, remote fonts or other external resources. Its element/attribute allowlist, existing data-logo validation and restrictive exported-file CSP keep user text inert. PDF/HTML results support the existing in-memory handoff. See INVOICE_MULTILINGUAL_OUTPUT.md for evidence and limits.

## Government interface and numeric editing

Government tools reuse the selected source-text catalogue through public UI hooks. Their pure validation/description APIs accept an optional translator with unchanged English defaults. The React tools retain checked file facts and requirements separately from translated check text, so labels can follow language changes without re-reading or changing the files. Existing sourced preset data and check dates are not modified by localization.

The lazy public `@platform/ui/locale-number` subpath shares the visible-draft/canonical-value input between government forms and invoices. It reuses `@platform/i18n/numbers`; invoices pass their existing legacy-value presentation helper. Result files use the established shared output and memory-only handoff APIs. There is no new storage key, processing service or external package.

## Studio interface status and output validation

Photo/asset controls reuse the same source provider and lazy locale-number input. `modules/studios/src/locale.ts` stores interface source/variables separately from user artwork and renders status in the current language. Known `StudioError` payloads keep source/variables; existing lower-level errors retain an English fallback. The shared asset panel explicitly sets its own language/direction when embedded in an unconverted studio. Existing image-library storage keys/defaults remain.

Photo canvas text keeps an explicit physical left anchor independent of interface direction. The shared `canvasBlob` helper checks actual MIME, signature and captured output dimensions before resolving; unsupported canvas format fallback cannot be downloaded under a misleading extension. The still-image importer exposes its existing source animation fact for an honest visible limitation. No processing engine, model, external package or server is introduced.
