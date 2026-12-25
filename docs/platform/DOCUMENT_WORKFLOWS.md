# Document workflows · Toolkit preview

12 December 2026 · Implementation on `codex/toolkit-document-workflows-20261212` from `02b6da5`. Only the existing Toolkit preview branch is a deployment target. The production release stays on hold.

## Three new direct actions

| Route | What it does | Limits |
|---|---|---|
| /qr-code-generator | Encodes text or a web address in this tab. Offers PNG and SVG. Editing after generation invalidates stale downloads. | Up to 1,024 UTF-8 bytes. A code can contain private information. Anyone with the image may read it. |
| /sign-pdf | Draw a signature or type a name and choose a style. Scroll to a page and tap to place the mark. Drag it to either end of the preview to scroll between pages. Use arrow keys or sliders for fine adjustments, then save a new PDF. The saved preview stays scrollable with the mark locked. Choose Edit signature to remove the previous download and adjust the mark. The browser can warn before a reload while the mark is unsaved. Only one typed or drawn mark is supported per copy. | The mark does not certify identity or digitally sign the file. Changing a signed PDF can invalidate existing signatures. Use only on authorized documents. |
| /scan-document | Takes saved photos or a camera still after explicit permission. Reorder, rotate and crop each page. Save as A4, US Letter or per-image size. Send output to OCR or signing. | 20 photos, 100 MB total. JPEG pages have a maximum 2,400 px long edge. First frame only. The PDF contains pictures. Text extraction is a separate opt-in operation. |

All three use the site's registry, responsive tool frame, theme, search, instructions, local file handling and shared translation catalogues. The inventory is now 242 base tools and 71 shortcut entries. The [earlier validation record](PREVIEW_VALIDATION.md) and [audit dispositions](QA_FOLLOWUP_COYNG55F.md) give the earlier journeys and defect details.

/word-to-pdf (2026-12-25) turns .docx files into PDFs on the device: 50 MB per file, 20 at a time, 2,000 pages. Output can go straight to signing, merging or compression. Layout can differ from Word; see D-151 for scripts drawn as pictures.

/file-to-pdf (2026-12-25) and its pages for EPUB, HTML, Markdown, ODT, RTF, Excel/CSV and CBZ use the same typesetter: 100 MB per file, 20 at a time, 2,000 pages. ODT and RTF keep their own page; the others use the chosen page and text size. Copy-protected books are refused. See D-152.

## Trust and implementation

- The scanner asks for camera video only on activation. Tracks are stopped on cancellation, capture, page hide and unmount. Late permission responses are rejected. Denial leaves the photo picker available. Camera use requires browser support, a secure context and permission.
- Source files remain in memory. The scanner re-encodes the selected visible area. Files handed to another tool are picked up once and expire after five minutes or a reload. No file data is stored in a route or added to recent-tool history.
- A shared mapping from visible crop coordinates to PDF coordinates was corrected for pages rotated 90° and 270°. Unit tests cover all quarter turns with a nonzero crop offset. A rendered second page confirms placement and original text is extracted after export.
- The QR encoder loads with its tool. A separate test-only decoder reads the saved PNG and rasterized SVG. No external QR generation or scanning service is used.
- The [language sample](TOOL_LOCALIZATION.md) reached the 90% diagnostic on each of the 52 non-English page visits. Draft and partial translation disclosures remain. An additional Spanish test checks handoff, PDF generation, localized actions and removal from Recent.
- Mobile navigation uses the built-in browser dialog. Only the open drawer renders the extra sidebar. Keyboard activation, Escape, focus return, dismissal outside and navigation were exercised. The new workflows use operational feedback and no new automatic decorative motion.

## Verification before publish

The earlier revision passed 789 unit tests. The new revision passed 796. The full repository type check, lint, build, budget and generated translation checks passed. The MCP suite passed 145 with three skips. The targeted local Playwright run passed 96 with two deliberate mobile skips for the desktop-only offline and language sweeps. The seven new journeys passed on both desktop and emulated mobile Chrome. Tests use synthetic files, a synthetic video stream for the camera, and local OCR after a model-consent check. The request guard observed no unexpected foreign destination or file upload in the exercised document paths.

The 480p video plus unmuted WAV test reopened both containers and decoded the audio. Chrome produced H.264 with AAC in MP4 and VP9 with Opus in WebM. Codec availability can vary by device. Additional tests check the fallback message and handling of decoding failures.

| Lab measurement | Earlier premium candidate | This revision |
|---|---:|---:|
| Initial gzip budget calculation | 234.2 KB | 221.5 KB |
| Entry script | 203.7 KB | 190.9 KB |
| Median LCP | 176 ms | 144 ms |
| Median sum of unexpected layout shifts | 0 | 0 |
| Median maximum Event Timing interaction | 64 ms | 64 ms |

The lab figures use five fresh desktop Chrome 158 sessions at 1440 × 960 per version, on loopback without throttling or service workers, typing “invoice”. Separate sessions and normal timing variability limit comparison. Field INP, LCP and CLS remain unmeasured. Budgets unchanged. The largest later script is the PDF reader at 242.6 KB gzip.

## Release gates

Keep production on hold for native review, broader localization of remaining English content, physical camera and mobile-browser trials, Firefox and WebKit checks, real screen readers and representative usability and field measurements. The earlier creator library remains a curated starter collection. No usage count, paid dependency, production domain or cross-product change was introduced.
