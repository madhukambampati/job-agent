# Photo Studio and asset-library localization

Local premium-branch implementation, 12 December 2026. AppDoctor is unchanged. No premium preview deployment or production release is claimed.

## Implemented behavior

Photo Studio and the shared asset library reuse the existing source-text provider. Quick Edit, advanced brushes/masks/layers/filters, text/crop forms, instructions, notices, results, confirmations, metadata and help have explicit draft phrases. The shared catalogue now declares 827 phrases with Telugu, Hindi, Spanish and Arabic drafts across the converted workflows. Eleven actual tool interiors are integrated. This is catalogue scope, not measured whole-product or sampled-page coverage.

Native numeric drafts normalize to canonical values using the shared public locale-number control. Text size/position/outline, crop rectangles and resize fields retain the existing bounds and processing engines. Canvas text has an explicit physical left anchor/LTR coordinate basis; interface direction does not move artwork. New default text/layer labels use the chosen language, while existing user text, asset names and filenames remain unchanged.

Studio status retains source phrases and variables separately and renders them in the current language. Known export errors retain a source/code payload. Unmapped lower-level technical errors can still fall back to English. Asset storage remains off by default, with the existing opt-in keys, deletion behavior and backup integration. Shared panels carry their own language/direction when embedded in a still-English studio. There is no new storage key, external service or external dependency; the module adds only the existing workspace i18n package. Frozen offline lockfile validation passes.

The existing editor is preserved, including undo/redo, layers, masks and output formats. Layer-visibility targets are larger; ranges and asset opt-in controls use the shared teal accent. The page description is shorter after mobile visual review. Animated-input limitations are visible before selection and retained for an opened animation; the original download remains unchanged. Closing a photo also releases its original/exported editing references.

## Confirmed export issue and guard

The canvas API can return PNG when a requested encoder is unsupported. This is documented in [MDN's toBlob reference](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob). A synthetic unsupported-WebP capability reproduced the application defect: the saved file was named `Synthetic-codec-edited.webp` while independent byte inspection identified PNG. Both desktop/mobile reproduction checks failed as expected; the corrected reproduction log and JSON artifacts retain this evidence. An earlier selector-only timeout is not counted as a product reproduction.

The shared Studio canvas export now checks nonempty bytes, actual MIME, signature, width and height before returning the file. Unsupported/mismatched output is blocked with recovery feedback. Photo Studio localizes the structured error. Design and Collage reuse the same guard; their existing actual export regressions remain passing. This capability simulation is not evidence of a failure on a physical unsupported device.

## Verification and limits

- Studio 20 and web 36 unit checks pass. Non-CLI workspace types, production build, lint and unchanged gzip budgets pass: first load 233.7/235 KB, entry 203.3/205 KB, stylesheet 17.4/24 KB and largest later script 241.7/260 KB. The optional local job-agent TypeScript installation remains outside this claim.
- The corrected broad browser run passed 41 of 44 cases. Three real axe label-content/name failures affected translated Remove buttons. The visible action now also appears verbatim in the accessible name. All 12 focused follow-ups pass, including the affected locales on desktop/mobile, updated Telugu/Arabic layouts and English/Spanish unsupported-format recovery. Initial textarea-label test selectors were corrected to use accessible textbox names; output and accessibility assertions were retained.
- Five-language tests independently decode saved PNGs, verify visible ink, native numeric crop dimensions, undo and unchanged original bytes. A language switch preserves both the user's exact text and saved artwork bytes. Actual asset opt-in persists through reload; opting out deletes the saved copy and the next reload is empty. Tests inspect file-bearing requests and original/user text remaining outside default application persistence.
- Two additional animated-GIF cases pass: an actual two-frame input is disclosed before/after opening, produces a valid static PNG and downloads the original byte-for-byte.
- Existing Design/Photo/Collage/asset regressions pass, including saved PNG/JPG/WebP/SVG/PDF formats, actual Design handoff, templates, text overflow, image pixels, brush/selection/background changes, grouping and optional storage. These are functional checks on Chromium, not a native-device or all-browser claim.
- Telugu mobile interface and an independently opened Arabic PNG were visually reviewed. Native wording quality, every advanced function in every language, the reconstructed 65-case visible-content measurement, full WCAG/manual screen-reader validation and physical hardware remain pending. Remaining studios and most other tool interiors/metadata still need localization.

Evidence: `photo-codec-reproduced.log`, `photo-fallback-before-*.json`, `photo-locale-browser-final.log`, `photo-locale-followup.log`, `photo-animation-final.log`, `photo-locale-*.log`, saved `photo-native-*.png` and `screenshots-progress/photo-native-*.png` in the session evidence directory. Fixtures are synthetic. No release-readiness or deployment conclusion is implied.
