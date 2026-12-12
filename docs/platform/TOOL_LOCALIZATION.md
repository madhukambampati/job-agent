# Tool-content localization

This extends the existing locale system; it is not a second application. Work is in progress. The full 13-page main-content acceptance target and native-language quality are not yet established.

## Authoring and boundaries

`scripts/i18n/tool-phrases.json` contains rows in English, Telugu, Hindi, Spanish and Arabic order. These are drafts awaiting native review. Run `node scripts/i18n/build-tool-catalogues.mjs` after editing, or `--check` to verify generated files. Build-time checks reject duplicate phrases and missing/changed placeholders. The web unit suite also checks all four generated catalogues against the source.

Use `useToolText()` from the public `@platform/ui` interface for explicit interface copy, with full-sentence templates and variables. `ToolText` marks untranslated static fallback text as English. Do not translate files, user-entered copy, names, URLs, format identifiers, stored values or project contents. Insert names as variables; React renders them as text. Do not build translated sentences by joining word fragments. Localize errors by known source message/code; do not interpret arbitrary parser output as translation instructions. Numeric inputs keep canonical values, and visible formatting must never change those values.

Only the selected non-English language downloads its tool catalogue. English uses source text directly. Loading uses the same locale cache, version notifications, provider and offline behavior as the shell. There is no translation service, model, new storage key or network origin. The UI package adds only the existing workspace i18n dependency; no external package or version is added.

## Current integration

- Shared result metadata, actual compression statistics/statuses, original-primary downloads, numeric validation, file-picker privacy/drop text, result reset, batch status, ZIP actions and next-tool controls use explicit phrases.
- EMI form/results/schedule/help/limitations and PDF merge selection/order/preview/results/help/known password errors follow the chosen locale and Arabic direction. Numeric text inputs retain LTR editing order.
- PDF compression controls/progress/results/material rasterization warnings and image conversion/options/batch results are integrated. Technical errors without a mapped localized source can still fall back to English; these remain follow-up work.
- Tool titles/descriptions, how-to text, known limitations and tool cards now support explicit phrase translations. The initial five tools have metadata translations. Most of the full registry, other tool interiors, studios and help pages still need their own reviewed resources. Invoice UI/preview/direct-PDF labels now use the chosen locale, and standalone HTML preserves Unicode text; complex-script PDF print copying remains explicitly limited (INVOICE_MULTILINGUAL_OUTPUT.md).
- The honest incomplete/draft disclosure remains. Do not call these catalogues a complete multilingual product or claim native quality.

## Coverage and testing

`MULTILINGUAL_MATRIX.json` records the reconstructed 13 × 5 matrix. The owner does not have the external list omitted from the PDF. This reconstruction must remain labelled as such. A source-catalogue test showing 100% of its declared keys is **not** a measurement of visible main-content coverage.

Initial five-language EMI and merge checks independently verify the expected payment, invalid input, actual saved PDF text/order, preserved filenames, preview, no overflow and axe findings on desktop/mobile Chromium. Their first combined run with existing PDF coverage passed 52 cases. The expanded compression/conversion, native-number preservation and image/restore run passed 142 cases. Four final Telugu/Arabic checks pass after the sidebar-wrap change. Full matrix measurements, native review, real screen readers and other engines/devices remain pending.
