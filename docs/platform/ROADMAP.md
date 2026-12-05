# Roadmap

The brief defines phases 0–20. This page tracks their state. A phase is complete only when its acceptance checks pass and the results are recorded in `PROGRESS.md`.

| Phase | Scope (short) | State |
|---|---|---|
| 0 | Audit of the existing repository, migration plan, rules, decisions, risks | Complete |
| 1 | Monorepo foundation, backend removal, tool registry, shared UI, test harness, first tools | **Complete** (2026-12-05). Workspace, backend removal, fake-data removal, registry, home and search, CSP, CI, e2e/axe harness, four tools, IndexedDB storage with backup/restore and the résumé opt-in (F9), i18n (en/te/hi, translations awaiting native review), country preference, settings page. Blocked here: Firefox/WebKit, real devices and screen readers |
| 2 | Universal image and file tools | **Complete** (2026-12-05). Converter for JPG, PNG, WebP, AVIF, BMP, TIFF, GIF, SVG and HEIC/HEIF, with 8 shortcut pages; compressor, resizer, cropper, rotate/flip, metadata viewer and remover, dimensions and DPI checker, file inspector (with ZIP listing and bomb checks). Deferred: collage maker, screenshot editor, batch rename, target-size compression. Blocked here: Firefox/WebKit, Safari's native HEIC, real devices |
| 3 | PDF and document tools, including images to PDF (HEIC, JPG, PNG) and PDF to images | Next |
| 4 | Further everyday and student tools | Not started |
| 5 | CareerKit as `modules/career-kit`; static job-data pipeline (D-007) after the source-terms review (R1); sponsorship filters | Not started |
| 6–13 | Learn (TechVisual as the Learning Academy engine), Create, Move Abroad, Government Applications, Finance, AI (local models only) and the remaining areas from the brief | Not started |
| 14 | Browser extension, with an approval step before any submission (R11) | Not started |
| 15–20 | Hardening, localisation, accessibility audit, performance budgets, deployment preparation | Not started. Any deployment, domain, or store publication needs explicit owner approval |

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
