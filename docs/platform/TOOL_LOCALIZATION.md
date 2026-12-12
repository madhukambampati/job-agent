# Tool-content localization

The shared locale system supports five languages. Draft translations still need native review.

## Document workflows sample on 12 December 2026

The content packs contain 1,867 English source phrases with Telugu, Hindi, Spanish and Arabic translations. The latest set includes new document workflows, transfer notices, Recent names and removal labels, search alternatives, directory descriptions and Video Studio audio and export limits. A separate browser test follows a photo through Spanish file selection, PDF output, localized signing option and history removal.

We ran the [reconstructed list](MULTILINGUAL_MATRIX.json) in local desktop Chrome. The original 13 URLs were unavailable. The table aggregates visible main-content text nodes with letters across 13 pages per locale. Each node is compared against the English set for that page. Directory cards contribute many of these nodes.

Locale | Visible | Unchanged | Different | Minimum | Directory | Video Studio | Overflow
---|---:|---:|---:|---:|---:|---:|---:
te | 1761 | 123 | 93.0% | 90.2% | 91% | 93.1% | 0
hi | 1761 | 123 | 93.0% | 90.2% | 91% | 93.1% | 0
es | 1765 | 127 | 92.8% | 90.2% | 91% | 90.8% | 0
ar | 1762 | 123 | 93.0% | 90.2% | 91% | 93.1% | 0

Every non-English page reached 90% in this diagnostic. It counts unchanged units, proper names and keyboard labels against the result and cannot measure meaning or detect missing messages. This sample excludes many dialogs, errors, generated outputs and editor states. Some directory descriptions, learning content, creator resources and advanced controls still use English. The disclosure remains visible.

## Earlier implementation notes

## Authoring and boundaries

`scripts/i18n/tool-phrases.json` contains rows in English, Telugu, Hindi, Spanish and Arabic order. These are drafts awaiting native review. Run `node scripts/i18n/build-tool-catalogues.mjs` after editing, or `--check` to verify generated files. Build-time checks reject duplicate phrases and missing/changed placeholders. The web unit suite also checks all four generated catalogues against the source.

Use `useToolText()` from the public `@platform/ui` interface for explicit interface copy, with full-sentence templates and variables. `ToolText` marks untranslated static fallback text as English. Do not translate files, user-entered copy, names, URLs, format identifiers, stored values or project contents. Insert names as variables; React renders them as text. Do not build translated sentences by joining word fragments. Localize errors by known source message/code; do not interpret arbitrary parser output as translation instructions. Numeric inputs keep canonical values, and visible formatting must never change those values.

Only the selected non-English language downloads its tool catalogue. English uses source text directly. Loading uses the same locale cache, version notifications, provider and offline behavior as the shell. There is no translation service, model, new storage key or network origin. The UI package adds only the existing workspace i18n dependency; no external package or version is added.

## Current integration

- Shared result metadata, actual compression statistics/statuses, original-primary downloads, numeric validation, file-picker privacy/drop text, result reset, batch status, ZIP actions and next-tool controls use explicit phrases.
- EMI form/results/schedule/help/limitations and PDF merge selection/order/preview/results/help/known password errors follow the chosen locale and Arabic direction. Numeric text inputs retain LTR editing order.
- PDF compression controls/progress/results/material rasterization warnings and image conversion/options/batch results are integrated. Technical errors without a mapped localized source can still fall back to English; these remain follow-up work.
- Tool titles/descriptions, how-to text, known limitations and tool cards support explicit phrase translations. Eleven tool interiors now use this integration, including the four government workflows, Photo Studio and the asset library. Most of the full registry, other interiors, studios and help pages still need their own resources. Invoice UI/preview/direct-PDF labels use the chosen locale, and standalone HTML preserves Unicode text; complex-script PDF print copying remains explicitly limited (INVOICE_MULTILINGUAL_OUTPUT.md).
- Passport preparation, signature preparation, upload checking and sourced standards include explicit instructions, check details, material warnings, metadata/help and existing preset rules. Official source titles/authority names remain labelled English; source URLs, check dates and preset policies are unchanged. Government validation takes an optional translator while retaining English engine defaults. Checked facts and output measurements are kept separately from interface text, so switching language can relabel them without processing the file again. See GOVERNMENT_LOCALIZATION.md.
- `@platform/ui/locale-number` is a lazy public subpath shared by government forms and invoices. It reuses the existing exact number helpers; the invoice passes its existing legacy-value formatter. Visible native-script drafts and stored canonical values stay separate. No new external dependency is introduced.
- The honest incomplete/draft disclosure remains. Do not call these catalogues a complete multilingual product or claim native quality.
- Photo Studio's native text/crop/resize inputs, quick/advanced controls, presets, errors and asset-library interactions are integrated. Source/variable status records relabel without changing user text or artwork. Shared panels have their own locale/direction; physical canvas coordinates stay LTR. The shared Studio export validates MIME/signature/dimensions and blocks a confirmed unsupported-encoder fallback mislabel. See PHOTO_LOCALIZATION.md for real failed/passed checks and remaining limits.

## Coverage and testing

`MULTILINGUAL_MATRIX.json` records the reconstructed 13 × 5 matrix. The owner does not have the external list omitted from the PDF. This reconstruction must remain labelled as such. A source-catalogue test showing 100% of its declared keys is **not** a measurement of visible main-content coverage.

Initial five-language EMI and merge checks independently verify the expected payment, invalid input, actual saved PDF text/order, preserved filenames, preview, no overflow and axe findings on desktop/mobile Chromium. Their first combined run with existing PDF coverage passed 52 cases. The expanded compression/conversion, native-number preservation and image/restore run passed 142 cases. Four final Telugu/Arabic checks pass after the sidebar-wrap change. Full matrix measurements, native review, real screen readers and other engines/devices remain pending.

The government/invoice batch passes 58 combined browser cases, plus ten final government measurement/handoff/failure checks. Downloaded JPEG/DPI/print sheets, signature ink/white pixels, byte bounds and real PDF counts are independently inspected. A language switch preserves the exact saved photo bytes; the receiving converter makes an actual same-dimension PNG without selecting the file again. Source-date display has separate English/Arabic checks. See GOVERNMENT_LOCALIZATION.md for commands, evidence and remaining policy findings.

### Design Studio
The source catalogue now has 1,009 messages. The editor and template choices use the shared provider. Sample artwork remains in English and is identified as such. Fonts and colours affect user art independently of the interface. Low-level validation messages and several advanced numeric fields still require work. Desktop and mobile Chromium tests verify native-digit custom sizes, document text, two-page PDF dimensions and draft isolation. This is separate from the 65-page-language measurement.

### Video and repair
1,233 source messages after the video and repair changes. Video Studio and the three repair routes use the selected locale. Localized manual selection controls, keyboard alternatives, comparison, fixed-region and PDF rasterization warnings are included. The video timeline keeps time flowing left-to-right even in Arabic. Technical error paths, some caption, codec, help and limitation strings remain English. The 58 passing Chromium tests are focused behavior checks and do not establish a whole-site translation percentage.

### Reconstructed sample, 12 December 2026

The original 13 routes were unavailable. The replacement Playwright check (visible-content.spec.ts) visited each page in each language, verified document direction, language, visible heading and horizontal fit, and compared visible main-content text nodes with the English page. All 65 initial views loaded. Counts include product names, sample content and shared terms. A changed node can still contain English. This is a triage measure, not a word-level translation score or a language review. Results predate the additional signature and passport warnings.

| Route | Telugu | Hindi | Spanish | Arabic |
|---|---:|---:|---:|---:|
| / | 76.1% | 76.1% | 76.1% | 76.1% |
| /tools | 51.3% | 51.3% | 51.3% | 51.3% |
| /settings | 100% | 100% | 100% | 100% |
| /merge-pdf | 100% | 100% | 100% | 100% |
| /compress-pdf | 100% | 100% | 100% | 100% |
| /image-converter | 100% | 100% | 100% | 100% |
| /invoice-generator | 98.8% | 98.8% | 96.6% | 98.9% |
| /passport-photo | 92.7% | 92.7% | 92.7% | 92.7% |
| /emi-calculator | 100% | 100% | 100% | 100% |
| /photo-studio | 100% | 100% | 100% | 100% |
| /design-studio | 90.2% | 90.2% | 90.2% | 90.2% |
| /video-studio | 82.8% | 82.8% | 80.5% | 82.8% |
| /image-watermark-remover | 85.7% | 85.7% | 85.7% | 85.7% |

Approximately 66% of the counted nodes differ overall for each language. The directory contributes most of the unchanged text. At this earlier stage the sample was below 90%. Keep the incomplete-translation notice. Review remaining titles, descriptions, help, dynamic errors and buttons with native speakers before removing it.

### Preview candidate, 12 December 2026

After translating the registered names, another 108 descriptions and selected discovery, passport and repair text, the repeat covered all 65 initial views with no horizontal overflow. Each cell estimates how often a visible main-content node differs from the English version. The last row counts all nodes together, so the long directory has a large influence.

| Route | Telugu | Hindi | Spanish | Arabic |
|---|---:|---:|---:|---:|
| / | 94.7% | 94.7% | 94.7% | 94.7% |
| /tools | 89% | 89% | 89% | 89% |
| /settings | 100% | 100% | 100% | 100% |
| /merge-pdf | 100% | 100% | 100% | 100% |
| /compress-pdf | 100% | 100% | 100% | 100% |
| /image-converter | 100% | 100% | 100% | 100% |
| /invoice-generator | 98.8% | 98.8% | 96.6% | 98.9% |
| /passport-photo | 92.7% | 92.7% | 92.7% | 92.7% |
| /emi-calculator | 100% | 100% | 100% | 100% |
| /photo-studio | 100% | 100% | 100% | 100% |
| /design-studio | 90.2% | 90.2% | 90.2% | 90.2% |
| /video-studio | 82.8% | 82.8% | 80.5% | 82.8% |
| /image-watermark-remover | 100% | 100% | 100% | 100% |
| All nodes | 91.3% | 91.3% | 91.1% | 91.3% |

The aggregate diagnostic exceeds 90% in each language. Individual pages still fall short and mixed strings, repeated fragments and loanwords limit this measure. Translation quality, unaided task completion, user-generated outputs, assistive names, failure states and technical help remain separate checks. Do not infer site-wide coverage or remove the incomplete language disclosure from this result. Prioritize Video Studio and remaining tool interiors for native-language review.
