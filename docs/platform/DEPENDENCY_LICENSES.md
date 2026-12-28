# Dependency licences

Each significant dependency is checked before it is adopted. The checks cover:
- The licence: does it allow commercial use and redistribution?
- Known vulnerabilities (`pnpm audit`).
- Bundle impact.
- Maintenance.
- Browser support.

The versions below are the ones installed on 2026-12-05. `pnpm audit` reported **no known vulnerabilities** across all workspace dependencies on that date.

## Added in Phase 1
| Package | Version | Licence | Where | Shipped to browsers | Notes |
|---|---|---|---|---|---|
| micromark | 4.0.3 | MIT | `modules/everyday-tools` | Yes, only in the Markdown Editor chunk | CommonMark-compliant. Raw HTML and dangerous protocols are off by default (D-010) |
| micromark-extension-gfm | 3.0.0 | MIT | `modules/everyday-tools` | Yes, same chunk | Tables, task lists, strikethrough, autolinks, footnotes |
| @playwright/test, playwright-core | 1.65.2 | Apache-2.0 | `tests/e2e` | No (dev only) | Pinned together for Chromium and WebKit offline service worker tests |
| @axe-core/playwright | 4.14.1 | MPL-2.0 | `tests/e2e` | No (dev only) | MPL-2.0 is file-level copyleft and applies only if we modify and distribute axe's own files. We do neither: it is used unmodified, in tests. Its `playwright-core` peer resolves to 1.65.2 (shared with `tools/job-agent-local`); it is imported for types only |
| fake-indexeddb | 6.2.9 | Apache-2.0 | `packages/storage` | No (dev only) | In-memory IndexedDB for unit tests |
| @fontsource-variable/noto-sans-telugu | 5.3.0 | OFL-1.1 (font), MIT (package) | `apps/web` | Yes, font files only, downloaded only on Telugu pages | SIL Open Font License allows bundling and redistribution; fonts are not sold on their own |
| @fontsource-variable/noto-sans-devanagari | 5.3.0 | OFL-1.1 (font), MIT (package) | `apps/web` | Yes, font files only, downloaded only on Hindi pages | Same as above |
| vitest (in `apps/web`) | 5.x | MIT | `apps/web` | No (dev only) | Catalogue tests |

## Added in Phase 2
| Package | Version | Licence | Where | Shipped to browsers | Notes |
|---|---|---|---|---|---|
| libheif-js | 1.23.7 | LGPL-3.0 (bundles libheif and libde265, both LGPL-3.0) | `modules/image-tools` | Executed when decoding HEIC/HEIF, also eligible for offline program caching: 1.46 MB wasm (490 KB gzipped) and 91 KB glue, as separate unmodified files | Loaded with `importScripts` in a worker, so it can be replaced (D-023). The LGPL text and a notice with the source location ship in `apps/web/public/licenses/`. HEVC patent exposure is an open owner decision (R10) |
| mediabunny | 1.66.5 | MPL-2.0 (file-level copyleft) | `modules/video` | Media tools and offline program cache: 680 kB (177 kB gzipped) in three isolated files `assets/mediabunny-*.js` (Vite `manualChunks`), unchanged apart from minification | Pure TypeScript, no dependencies; uses the browser's WebCodecs. The MPL text and a notice with the source location ship in `apps/web/public/licenses/` (D-078) |
| utif | 3.1.0 | MIT | `modules/image-tools` | Yes, only when a TIFF file is opened or TIFF output is chosen (85 KB, 30 KB gzipped) | Photopea's TIFF decoder and encoder. Depends on pako (MIT) |
| pako | 1.0.11 (via utif) | MIT AND Zlib | `modules/image-tools` | Yes, in the TIFF chunk | Deflate for TIFF |
| @cantoo/pdf-lib | 2.11.1 | MIT | `modules/pdf-tools` | Yes, in the PDF tools' chunk (about 590 KB, 250 KB gzipped, loaded only on PDF pages) | Maintained fork of pdf-lib (D-030). Brings culori 4.0.2 (MIT), node-html-better-parser 1.5.9 (MIT), fflate and tslib (0BSD) |
| pdfjs-dist | 6.5.438 | Apache-2.0 | `modules/pdf-tools` | Yes, loaded on first use (452 KB plus its worker) | Data files are served from `/pdfjs/` with their licences beside them (D-035): character maps (Adobe, BSD-3-Clause), Foxit standard fonts (BSD-3-Clause, PDFium), Liberation Sans (GPL-2.0 with font exception, served unmodified), JBIG2 decoder (BSD-3-Clause, PDFium), OpenJPEG (BSD-2-Clause), qcms (MIT), one ICC profile (CC0). About 3.4 MB in all, fetched only when a PDF needs them. QuickJS is not shipped |
| fflate | 0.8.3 | MIT | `modules/image-tools` | Yes, in the image tools' shared chunk | Writes ZIP files of results (stored, no compression: images are already compressed) |
| jsdom | 27.4.0 | MIT | `apps/web` | No (dev only) | DOM for the error-page unit tests |

`pnpm audit` reported no known vulnerabilities after these were added.

## Removed in Phase 1
The following were removed from the web app:
- convex, @convex-dev/better-auth, better-auth, @better-auth/api-key
- stripe
- @libsql/client, kysely
- remotion, @remotion/bundler
- playwright (runtime copy)
- react-router-dom
- zod
- the Babel dev dependencies and the dependency `overrides` block
- in the clean-up at the end of Phase 1, with the 44 shadcn/ui components that used them: all Radix primitives except `@radix-ui/react-dialog`, @radix-ui/react-slot, recharts, cmdk, vaul, date-fns, react-hook-form, @hookform/resolvers, embla-carousel-react, input-otp, next-themes, react-day-picker, react-resizable-panels, react-icons, class-variance-authority, @tanstack/react-router-devtools

Removing them took the web app from 134 known vulnerabilities at baseline to 0.

## Existing runtime dependencies of the web app (kept)
All MIT except where noted:
- React 19, TanStack Router, @radix-ui/react-dialog, Tailwind CSS 4 (with tailwindcss-animate and tw-animate-css), framer-motion, clsx, tailwind-merge. (TanStack Query and sonner were removed in Phase 17: nothing used them.)
- lucide-react: ISC.
- mammoth: BSD-2-Clause. It reads .docx résumés and loads lazily.
- pdfjs-dist: Apache-2.0. It reads PDF résumés and loads lazily.


## `tools/job-agent-local`
This is a local Node tool and is never shipped to browsers. Its dependencies are unchanged from the baseline audit (see `PHASE0_AUDIT.md`).

### Local QR creation and verification · 12 December 2026

- uqr 0.1.2 (MIT, pinned) encodes bytes as a QR matrix. No transitive runtime dependencies. The lazily loaded generator including its UI measured 5.6 KB gzip. The app draws the PNG on canvas and emits SVG geometry without interpolating private payloads. No network provider. Recheck maintenance, UTF-8 fidelity and license before upgrades.
- jsqr 1.4.0 (Apache-2.0, pinned) decodes QR codes, independent of uqr. First a test-only dependency; since 25 December 2026 it also ships in the lazily loaded QR Code Scanner. The build writes its licence into `licenses/third-party-licenses.txt`.
- The workspace audit reported zero advisories on this date. Both libraries are used with bounded inputs. Desktop and mobile Chrome emulation were tested.

### Sign PDF · 25 December 2026

| Fontsource package | Version | Licence | Shipped asset |
|---|---|---|---|
| @fontsource/great-vibes | 5.3.1 | OFL-1.1 | Regular Latin WOFF2, 42,800 bytes |
| @fontsource/caveat | 5.3.1 | OFL-1.1 | Regular Latin WOFF2, 48,836 bytes |
| @fontsource/pacifico | 5.3.1 | OFL-1.1 | Regular Latin WOFF2, 32,280 bytes |

The Sign PDF module loads the three unmodified font files from this site via the browser's FontFace API. The build includes each package's copyright and licence in the third-party notices. The fonts are bundled with the tool and never sold separately. On updates, check the licence files, asset sizes, browser rendering and offline cache. All three packages were updated in December 2026 and have no runtime dependencies. The 25 December workspace audit listed no advisories for these packages.

### Preview distribution review · 13 December 2026

The build recorded 95 runtime packages, including workers, separately emitted assets and copied data. This count excludes development tools and nested native code. No new runtime dependency or change to the allowed licence set was required. Keep package licences, attribution files and third-party source adjacent to the site's distribution. A text-presence check alone cannot determine licence compatibility.

| Item | Evidence and maintenance rule |
| --- | --- |
| react-remove-scroll-bar 2.3.8 | The pinned npm package has no licence file. Use [the author's MIT text](https://github.com/theKashey/react-remove-scroll-bar/blob/7301c160fda44cb8cf2b9fdfde61efad35736196/LICENSE), also byte-matched against the 2.3.9 package. The fallback applies to 2.3.8 only. |
| pako 1.0.11 and JSZip 3.10.2 | Preserve pako's MIT licence and the Zlib source notice in lib/zlib/deflate.js. Use JSZip's MIT option. |
| OCR language packs | Only the trained data from the three MIT npm containers ships. Verified SHA-256 against [the upstream files](https://github.com/naptha/tessdata/tree/b86746569320a6103cea84cc2b8d9ee74f0f45d3/4.0.0_best_int). Include Apache 2.0 for the integer data. Do not start importing wrapper code without reassessing. |
| OCR engine | OCR-NOTICES.txt records the [nine native build inputs](https://github.com/naptha/tesseract.js-core/tree/acffef2b66eb44a31df297e11d905f4b39001068/third_party) with revisions, copyright and relevant terms. The libjpeg section reproduces LEGAL ISSUES. The zlib section uses the header notice. OpenLibm's LGPL test files are outside this runtime. We have no linker map for the prebuilt binary. |
| PDF.js 6.5.438 | Preserve all ten asset notices including CMaps, CC0 colour profile, Foxit, Liberation Sans, JBIG2, OpenJPEG and QCMS. The four Liberation Sans TTFs identify 1.07.4. Keep GPL v2 and exceptions adjacent to them and the unmodified [font source distribution](https://archive.debian.org/debian/pool/main/f/fonts-liberation/fonts-liberation_1.07.4.orig.tar.gz) under /licenses. SHA-256 checked against [Debian source metadata](https://archive.debian.org/debian/pool/main/f/fonts-liberation/fonts-liberation_1.07.4-11.dsc). |
| Web fonts | Three Fontsource Noto packages include OFL terms. The separate Space Grotesk notice remains at /fonts/space-grotesk-OFL.txt. |
| Mediabunny 1.66.5 | Build the MPL source archive from the same installed package as the separate media chunk. Compare extracted contents against the installed src tree, README, licence and package metadata. Archive timestamps can differ across build machines. |
| libheif-js 1.23.7 | The gate compares the separate JS and WASM byte for byte to npm. WASM also matched the upstream Emscripten build. The packager processes its loader with esbuild. Publish both GNU texts and pinned libheif 1.23.7, libde265 1.0.15, Emscripten and packaging sources in THIRD_PARTY_NOTICES.txt. Recheck availability, usable replacement and patent questions before launch. |

The [1.23.6](https://github.com/strukturag/libheif/releases/tag/v1.23.6) and [1.23.7](https://github.com/strukturag/libheif/releases/tag/v1.23.7) upstream advisories prompted the move from 1.23.5 even though the npm audit reported no matching advisory. The 1.23.7 WASM matched the publisher’s release archive. The upstream packaging script changed only its version pin. Six conversion cases on a temporary copy of the older build passed after replacing just the separate decoder and loader. This verifies one compatible replacement path. It does not settle patent rights.

## Added on 2026-12-25 (D-148 to D-151)
Licences were read in each installed package. All versions are pinned.

| Package | Version | Licence | Where | Shipped to browsers | Notes |
|---|---|---|---|---|---|
| pyodide | 314.0.8 | MPL-2.0; contains CPython 3.14.2 (PSF-2.0) and libffi, zstd, bzip2, zlib, XZ, SQLite | `modules/data-lab` | 13.5 MB in `python/314.0.8/`, unmodified, only after Run | The npm archive has no licence file, so the text of the 314.0.8 tag is in `apps/web/build/attributions/`. Terms of the built-in libraries: `licenses/python-LICENSE.txt` |
| @mediabunny/mp3-encoder | 1.66.5 | MPL-2.0; contains LAME 3.100 (LGPL-2.0-or-later) | `modules/media` | One 387 KB worker file, unmodified (checked at build), only for MP3 output | The build publishes the bridge source; `lame-3.100-source.tar.gz` is checked against its SHA-256 |
| sql.js | 1.17.0 | MIT; contains SQLite (public domain) | `modules/data-lab` | 59 KB worker and 688 KB wasm, on the SQL page and for offline use | |
| fflate, saxen | 0.8.4, 12.1.0 | MIT | `modules/data-lab` | Yes, only when reading Excel files | Already shipped by read-excel-file. Direct imports read workbook visibility and elapsed times. Both licence texts checked in the installed packages. |
| read-excel-file, write-excel-file | 9.3.32, 4.1.23 | MIT | `modules/data-lab` | Yes, only when converting | |
| marked | 18.4.4 | MIT | `modules/pdf-tools` | Yes, only when converting Markdown | |
| jsbarcode | 3.12.3 | MIT | `modules/everyday-tools` | Yes, on the barcode page | |
| @zxing/library | 0.23.0 | Apache-2.0 | `tests/e2e` | No (tests only) | Reads the saved barcodes independently |

## WebP export fallback · 2026-12-27

- [@jsquash/webp 1.5.0](https://www.npmjs.com/package/@jsquash/webp/v/1.5.0) is pinned. The Apache-2.0 wrapper and BSD-3-Clause codec permit commercial redistribution. The build includes both upstream licence files in third-party-licenses.txt and requires review on a version change.
- Browsers with native canvas WebP output keep that path. A local worker covers browsers that substitute PNG. The worker receives bounded canvas pixels and the baseline encoder module from the page, has no network permission and terminates after each image. The offline manifest includes the worker and encoder with Image Converter. The build measured 20,963 bytes of worker code and 281,261 bytes of WebAssembly. The decoder and SIMD variant are excluded.
- This is an older encoder build (libwebp reports 1.1.0). Only the encoder is used, with no file parsing or decoder input. Monitor upstream before any upgrade or change of scope. The 27 December pnpm audit reported no advisories for the added dependency. The workspace had a separate low-severity advisory for hono. Real WebP files, alpha and decoded colours were tested in desktop Chrome and a mobile WebKit profile.
