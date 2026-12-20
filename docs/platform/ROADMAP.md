# Roadmap

The brief defines phases 0–20. This page tracks their state. A phase is complete only when its acceptance checks pass and the results are recorded in `PROGRESS.md`.

| Phase | Scope (short) | State |
|---|---|---|
| 0 | Audit of the existing repository, migration plan, rules, decisions, risks | Complete |
| 1 | Monorepo foundation, backend removal, tool registry, shared UI, test harness, first tools | **Complete** (2026-12-05). Workspace, backend removal, fake-data removal, registry, home and search, CSP, CI, e2e/axe harness, four tools, IndexedDB storage with backup/restore and the résumé opt-in (F9), i18n (en/te/hi, translations awaiting native review), country preference, settings page. Blocked here: Firefox/WebKit, real devices and screen readers |
| 2 | Universal image and file tools | **Complete** (2026-12-05). Converter for JPG, PNG, WebP, AVIF, BMP, TIFF, GIF, SVG and HEIC/HEIF, with 8 shortcut pages; compressor, resizer, cropper, rotate/flip, metadata viewer and remover, dimensions and DPI checker, file inspector (with ZIP listing and bomb checks). Deferred: collage maker, screenshot editor. Batch rename and checksum grouping shipped in the December 20 update (target-size compression was done in Phase 3). Blocked here: Firefox/WebKit, Safari's native HEIC, real devices |
| 3 | PDF and document tools, including images to PDF (HEIC, JPG, PNG) and PDF to images | **Complete** for the core set (2026-12-05): merge, split/extract, organise (rotate, reorder, remove), images to PDF with JPG/PNG/HEIC pages, PDF to JPG/PNG, compress (with 200 KB and 1 MB pages), page numbers, metadata viewer and remover, protect, authorised unlock, permanent redaction with verification, text to PDF; image compression to a size (20/50/100/200/500 KB pages, minimum with padding). Deferred: PDF annotation, signing (drawn signature), searchable PDF (OCR), Office conversions. Blocked here: Firefox/WebKit, real devices |
| 4 | Government Application Center | **Complete** (2026-12-05): sourced standards registry (US, UK, India passport photos), photo maker (crop/resize only, head guides, background estimate, print sheets), signature preparation, upload requirement checker, custom requirements. Exam requirements are user-entered from notices (no unverified presets). Blocked here: Firefox/WebKit, real devices |
| 5 | CareerKit as `modules/career-kit`; static job-data pipeline (D-007) after the source-terms review (R1); sponsorship filters | Not started |
| 6–13 | Learn (TechVisual as the Learning Academy engine), Create, Move Abroad, Government Applications, Finance, AI (local models only) and the remaining areas from the brief | Not started |
| 14 | Browser extension, with an approval step before any submission (R11) | **On hold** at the owner's request (2026-12-07, D-112) |
| 15 | Unified workspace: hand-off between tools, favourites and recents, My data page | **Complete** (2026-12-07, D-110, D-111) |
| 16 | Global expansion: UK and Australia guides, Canada photo standard, Spanish and Arabic (RTL), lazy languages | **Complete** for what can be verified here (2026-12-08, D-113 to D-115) |
| 17 | PWA, prerendered pages, search metadata, accessibility sweep, size budgets | **Complete** for what can be verified here (2026-12-08, D-116 to D-118) |
| 18 | Release validation: release gate, security, privacy, licensing and cost reviews, licence file, response headers | **Complete** for what can be verified here (2026-12-08, D-119, D-120, `docs/platform/RELEASE.md`) |
| 19 | Production launch | **Prepared only** (launch plan and rollback in RELEASE.md). Needs the owner's approval for production, any domain and any store listing |
| 20 | Growth: feedback, sponsorship information, measurement | **Done where no approval is needed** (D-121): sponsorship page, configurable feedback link. Measurement not enabled (D-122, needs owner); no sponsors activated |

## Tools built so far
See [TOOL_REGISTRY.md](TOOL_REGISTRY.md).
- Invoice Generator
- Markdown Editor
- Regex Tester
- Scientific Calculator Pro
- Job Search and Application Tracker (existing, now local-only)
- Image Converter, with HEIC to JPG, HEIF to JPG, HEIC to PNG, JPG to PNG, PNG to JPG, WebP to JPG, AVIF to JPG and SVG to PNG
- Image Compressor, Image Resizer, Image Cropper, Rotate and Flip Images
- Image Metadata Viewer and Remover, Image Dimensions and DPI Checker, File Inspector
- Compress Image to a Size, with 20, 50, 100, 200 and 500 KB pages
- Merge PDF, Split PDF, Organise PDF Pages, Images to PDF (JPG, PNG, HEIC pages), PDF to Images (JPG, PNG pages)
- Compress PDF (200 KB and 1 MB pages), Add Page Numbers, PDF Metadata Viewer and Remover, Protect PDF, Unlock PDF, Redact PDF, Text to PDF
- Official Photo and Document Requirements, Passport and Application Photo Maker, Signature Resizer for Forms, Upload Requirement Checker
