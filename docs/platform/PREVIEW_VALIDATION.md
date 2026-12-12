# Toolkit preview validation · 12 December 2026

For the later 313-entry build, see [document workflows](DOCUMENT_WORKFLOWS.md) and the [new language sample](TOOL_LOCALIZATION.md). Measurements below describe the earlier revision.

**Recommendation — release to the existing preview for owner testing. Hold production.** The preview branch starts from afc85d6 (index-COYNg55F.js). The measured deployment used index-DhWSer78.js. The narrow-screen follow-up uses index-B7Iy0iZk.js. This report covers development and local validation. The deployment receipt and hosted checks are recorded separately with the owner's evidence.

The [implementation ledger](PREMIUM_UX_IMPLEMENTATION.md) maps the brief to code and outstanding work. The [follow-up audit](QA_FOLLOWUP_COYNG55F.md) records a disposition for each issue on the old build, including the cases that already worked. The original 309 entries were 238 tools plus 71 shortcuts. Creator Hub brings the registry to 239 tools and 71 shortcuts. No independent AppDoctor, production, billing or account changes are part of this release.

## Ten original journeys

The following checks used synthetic fixtures and automated actions in installed Chrome. They establish behavior on the exercised paths. First-time success rates, task timings and subjective results still need representative people.

| Journey | What was exercised | What remains |
|---|---|---|
| 1 · Authorized watermark repair | Image, PDF and fixed video regions, zoom, comparison, keyboard selection, retry, visible limitations and saved files | Manual patching can leave artifacts on large or diagonal marks. PDF rasterization loses document features. No AI claim. |
| 2 · Photo Studio | Explicit crop, editable text styling, comparison, undo, PNG export and Design handoff | Retest long mobile editing sessions on hardware. |
| 3 · Design Studio | Template selection, click-to-edit guidance, overflow and fit, collision warning, layers and export | Geometry warnings cannot judge every visual overlap. |
| 4 · Invoice | Quick and advanced controls, currency, totals, saved client PDF, print regression and localized first and last pages | Direct PDF uses rendered pages. Prefer HTML for selectable text. Copying complex scripts from browser-printed PDFs can vary. |
| 5 · Passport | Earlier picker, source guidance, check-only flows and new signature safeguards | Official requirements can change. Recheck before each release. |
| 6 · Merge and compress | File handoff, page order, previews, downloads, reopened page counts, actual bytes, growth, missed target and original recovery | Lossy processing stays explicit. Some optimized files cannot shrink. |
| 7 · EMI | Reference arithmetic, currency independent of language, Indian grouping, Spanish separators and invalid input | Additional countries and assistive input need human review. |
| 8 · Mobile | 390 px repair, result focus and download, responsive layout checks | Chrome emulation cannot validate Safari's moving toolbar, safe areas or real touch input. |
| 9 · Search | Task aliases, typo handling, immediate matches, translated titles and keyboard navigation | No measured five-to-ten-second user study. |
| 10 · Returning user | Recents, favorites, removal, optional retention, plain and encrypted backup, invalid passphrase, corrupt and unsupported backup, review and fresh-profile restore | Cross-tab writes are outside the restore transaction. |

## Regression record

* Baseline was 728 unit passes and 73 focused browser passes with one skip. Final unit run passed 789. Lint, web build, license and unchanged bundle budgets passed. Workspace type checks excluding the separate job-agent CLI passed during development. Its optional native type-check binary was unavailable.
* First broad desktop/mobile run used an earlier candidate and three workers. Of 722 cases, 693 passed, 17 failed and 12 skipped. These counts remain in the archive. Failures included an actual Regex Tester contrast defect, changed copy and locale-loading expectations, a developer example timing race, the narrow-layout sweep timeout and cancelled mobile downloads. The contrast defect was fixed. Tests now check the rendered locale, real tool labels, actual byte/quality warnings and interactive state. Narrow-page checks run in ten smaller groups.
* The corrected intermediate build passed all 318 top-level route startup and serious/critical axe checks on desktop, including tool shortcuts, plus the ten 320 px batches. During follow-up the runner stopped after a mobile PDF failure. Subsequent final-build serial runs passed PDF compression, video conversion and Photo Studio export twice each. Another 34 checks passed, two intentional mobile skips, covering the rebuilt language sample, desktop visual capture, localized search, navigation, motion, file drop, passport and contrast. These are scoped reruns. A full clean broad run on the final revision remains outstanding.
* Additional checks covered B-D1 redaction, COORD-D1 printing, OCR on scanned PDF, PDF and image-repair offline use, private model boundaries, media and studio imports, downloads and Creator Hub. Launching a route alone gives no guarantee about each of its inputs and exports. Microphones, screens and cameras on physical devices are unverified.
* A synthetic video and an unmuted WAV on Audio 1 produced two-channel 480p exports. Reopened MP4 reported AVC/AAC and WebM reported VP9/Opus. Both decoded to non-silent audio, RMS about 0.276. The exact reported case worked with these inputs even on the older build. An independent loss of embedded audio when the primary decoder was unavailable was reproduced and fixed. A fallback uses native decoding or asks for explicit silent export. AAC availability still varies by device. The reporter's original files and device were unavailable.
* The shared browser fixture records unexpected cross-origin requests, console errors and exceptions. Selected synthetic handoff and export workflows also check for filename and request-body leakage. No external upload was observed on the passing paths. Files are handed off in memory. Reload loses unpersisted work. This sample does not audit all possible requests or browser extensions.

## Hosted checks and CI follow-up

The existing alias served the measured build with a byte-identical entry script. The 81 passing hosted checks and single desktop skip covered fresh restore, file handoff, PDFs and invoice, creator workflows, multilingual navigation, audio, sponsorship, video and three repair formats. The phone navigation case passed on mobile emulation. The macOS audio reader independently confirmed both MP4s contained two-channel 48 kHz AAC. The two direct invoice samples were both single-page A4 PDFs.

The Linux workflow on dfd05ed passed build, unit, focused regression and repeated PDF viewer checks. The 744-case full run had 718 passes, 23 skips and three failures. Two static learning tests still expected preview pages to allow indexing. They now require noindex with no canonical for preview and check the declared canonical origin for a configured build. One 320 px desktop reduced-motion failure was reproduced with wide font metrics at 323 px. The static discovery links can now wrap at word boundaries or within a long unbroken name. Normal, blocked and wider font probes all stayed at 320 px on retest. A new test uses an intentionally wide label. See the hosted release receipt for the last revision.

## Accessibility, visual review and performance

The theme and layout checks use light and dark variants and widths from 320 to 1920 px. Checks include visible focus, keyboard alternatives, Arabic direction, reduced motion and pausing the ticker. [Design tokens](DESIGN_SYSTEM.md) and [motion behavior](MOTION_IMPLEMENTATION.md) document the palette and motion budget. The optional motion controller measured 418 gzip bytes. No WCAG certification, real-user performance, frame-rate or support claim for other browsers follows from Chrome automation.

The reviewed gallery contains 21 actual baseline views and all 28 current views. The file drop, action suggestions and five Creator views did not previously exist. These seven views have no invented baseline. Search and file selection now lead the homepage, with sponsor links below core tasks. The RTL mobile capture wraps long text. Dense studio controls merit more device testing. Inspected captures and verified all 49 linked images. No physical screen reader or moderated usability sessions were run.

| Median on local desktop Chrome 158 | Baseline | Preview candidate |
|---|---:|---:|
| LCP | 148 ms | 176 ms |
| Sum of unexpected layout shifts | 0 | 0 |
| Longest measured interaction per visit | 48 ms | 64 ms |
| First-load transfer budget calculation | 228.8 KB | 234.2 KB |
| Entry script | 197.2 KB | 203.7 KB |

Five alternating fresh-context runs per version used the same local machine at 1440 × 960, unthrottled with service workers blocked. Typing “invoice” provided the interaction sample. The metric is a lab Event Timing proxy. Field INP, CLS and LCP remain unknown. An early candidate's 256 ms interaction median prompted a search optimization. The last build leaves only 0.8 KB first-load headroom. Keep further modules lazy.

## Release gates and scope

1. Repeat the entire browser suite against one final revision, monitor parallel download cancellations, and test Firefox, WebKit, physical iOS and mid-range Android including orientation changes, large text, real keyboard and assistive technology.
2. Review [language diagnostics](TOOL_LOCALIZATION.md) for the reconstructed 65 cases. The English comparison exceeds 90% in aggregate, with Video Studio below 83%. Help, technical errors, some editor controls and creator content still need translation and native review.
3. Extend the [creator library](CREATOR_HUB.md) beyond 38 original hooks and ten scripts with editorial review. The seven working modules share local drafts. Recording, editing and design use existing tools. No automatic publishing, paid dependency or usage count.
4. Separate signing, QR generation and document capture were absent from the original inventory and were implemented in the subsequent document-workflows batch. Test additional mixed formats and uncommon devices. Exact alpha preservation is limited to the PNG cases identified in the audit.
5. Keep preview pages excluded from indexing. The configured build can generate public canonical routes including lessons. Production indexing and field validation require a confirmed production origin and a separate owner decision.
