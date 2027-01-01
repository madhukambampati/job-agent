# Invoice multilingual output verification

## Current download options, 1 January 2027

Download PDF now adds a selectable Unicode text layer at the positions used for the rendered invoice. Download picture PDF keeps the previous image-only format. Neither file is a tagged PDF. Review copied text, particularly mixed-direction fields. Use the standalone HTML when the original Unicode text and semantic structure are important. Browser printing still uses the browser's own PDF engine.

The direct download tests reopen saved files in PDF.js, check amounts and written text, render the first and last pages and verify that the optional picture copy contains no text. The archived observations below describe the earlier implementation.

## Earlier verification

Local premium implementation, 11 December 2026. This is Chromium lab evidence; other engines, physical devices, real screen readers and native-language quality remain untested.

## Implemented

The existing invoice form, preview and direct local PDF renderer now use explicit language resources for English, Telugu, Hindi, Spanish and Arabic. Currency remains independent of language. Native input digits and separators normalize into exact decimal strings, while existing saved English-grouped values retain their meaning and stored content across language changes. Existing arithmetic, JSON/CSV, opt-in business profile and print layout remain. Malformed English grouping such as `1.23,456` now raises an error instead of becoming a different amount.

Locale number helpers moved unchanged from finance into the existing shared i18n package's public `./numbers` interface. Finance reexports its previous functions. No external package/version or server is introduced. Offline frozen-lockfile validation passes.

Direct PDF output remains picture pages, with its selectable-text/document-accessibility limitation visible. Its labels, dates and numeric display follow the interface locale; Arabic party positions, columns and summary alignment mirror appropriately. Original client descriptions and names are preserved. Saved Telugu and Arabic pages have been visually reviewed; amounts use the independent 104.00 total / 100.00 balance reference from 2 × 50, 10% discount, 10% tax, 5 shipping and 4 paid.

## Confirmed browser print limitation

Initial 16 browser checks passed for arithmetic, unchanged user text, saved PDF rendering, existing multipage/print behavior and locale switches. A deeper independent extraction check then failed six cases: Telugu, Hindi and Arabic printed labels in both desktop/mobile Chromium. Both pdf.js and pypdf read missing Unicode mappings (NUL characters); Arabic also contains presentation-form/order differences. Rendered pages are not proof of correct searchable/copied text.

Evidence: `invoice-localized-print-{te,hi,ar}-{desktop,mobile}-chromium.pdf` and matching `.txt` files under `/private/tmp/toolkit-premium-20261211`; `invoice-locale-print-final.log` records six passes and six failures. A scoped four-font exploratory comparison per script did not establish one safe fix for all scripts. It is an investigation, not three passed functional journeys; see `font-probe-*.json` and `invoice-font-probe-final.log`. No experimental font override is shipped. [Skia's text-extraction issue](https://issues.skia.org/issues/40036604) describes related glyph-to-Unicode mapping challenges; the local files, not that issue, establish this build's observed result.

The UI and registry no longer promise reliable copied complex-script text from browser-printed PDFs. This remains a known output/browser limitation, not a repaired PDF-text claim.

## Unicode-preserving alternative

A real Download HTML action creates a standalone UTF-8 invoice with selectable text, semantic headings/column headers, localized labels and responsive styles. It uses the existing rendered invoice and exact calculated values; it contains no scripts or external resources. An allowlist removes other elements/attributes, logos must pass the existing data-image validator, user copy stays escaped, and the exported file has a restrictive CSP. The saved file can be downloaded again or passed to a compatible tool in memory.

HTML is the text alternative; PDF remains the primary visual document download. The browser's print action remains available with an explicit review warning. This does not claim tagged-PDF accessibility or repair of Chromium's Unicode maps. The HTML/PDF mixed run passed 16 desktop/mobile checks. Final 12 follow-ups pass after correcting the standalone date-grid layout and providing a focusable, locally scrolling table with unbroken monetary text: actual native labels, escaped hostile text, no scripts/external requests, no overflow, unchanged legacy amounts and independent arithmetic are verified. Telugu/Arabic PDF and HTML pixels were reviewed. The six native PDF copy failures remain a disclosed limitation. Invoice 32 / finance 30 / web 36 unit tests and MCP 145 checks pass (three optional SDK checks skipped); non-CLI types, build, lint and unchanged budgets pass.
