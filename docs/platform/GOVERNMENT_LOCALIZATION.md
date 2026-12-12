# Government workflow localization

Local implementation on the premium branch. This is draft interface localization, not official translation or government approval. AppDoctor is unchanged. No preview deployment has occurred for this batch.

## Implemented behavior

The existing Passport and Application Photo Maker, Signature Resizer, Upload Requirement Checker and Official Requirements directory use the selected interface language. Explicit source phrases cover controls, help, descriptions, limitations, existing sourced rules, file measurements, crop guidance, validation and results. The shared catalogue now declares 578 phrases, each with Telugu, Hindi, Spanish and Arabic drafts. This count includes preceding workflows; it is not a count of translated tools or a visible-page coverage percentage.

The existing validation and requirement-description functions accept an optional translator. Default English callers and processing constraints remain compatible. Checked file facts and output measurements stay separate from their displayed messages. Language changes relabel checks and results without changing file bytes. Arabic measurement copy explicitly identifies width and height; physical crop coordinates remain LTR. Stored ISO source dates remain intact and display through a locale-aware UTC formatter, avoiding ambiguous RTL numeric dates. The crop slider exposes its actual horizontal range and keeps the existing arrow-key alternative.

The public lazy `@platform/ui/locale-number` input separates the visible draft from the canonical value. Government custom requirements and invoice inputs reuse it. Invoices retain their previous formatter for older saved English-grouped values. No separate numeric parser or application is introduced.

Photo/signature results use shared real-format/byte/download cards, result focus and actual in-memory handoff. Original files and filenames are preserved. Handoff does not save or upload the files. Existing custom-dimension preference keys remain unchanged; no image data or new persistence key is added. A fractional maximum such as 0.1 KB is retained in the JPEG failure explanation instead of being rounded down to 0 KB.

## Preserved policies and remaining limits

- Preset values, permissions, official URLs and checked dates are unchanged by this localization pass. Source titles and authority names remain explicitly labelled English. Do not interpret this work as a new issuer-policy verification.
- The owner's follow-up findings about the US printed-photo wording, signature cleanup caution, Canadian instruction, Australian child exemption and zero-dimension error are still queued for policy/defect review.
- Native-speaker review is pending. The drafts are not official translations. Unknown lower-level technical/parser errors can still fall back to English; operation errors already displayed may retain the language active when raised.
- The complete reconstructed 65-case main-content matrix, measured 90% target, remaining registry/interiors/studios, physical devices and screen-reader sessions remain pending. A source inventory with no missing declared government phrases is not visible-content coverage.

## Verification

The initial combined desktop/mobile Chromium run passed 58 cases: existing government regressions, five-language saved passport/signature outputs and upload checks, and localized invoice output/preservation checks after the numeric-field extraction. The tests independently read downloaded JPEG dimensions/DPI, print-sheet dimensions, signature size bounds/white pixels/visible ink, and actual PDF page counts. They inspect native-script input, actionable invalid values, no sideways page scrolling, axe findings and no file-bearing requests. Invoice tests retain the independently expected total/balance, saved PDF/HTML checks and legacy-value preservation; the previously documented complex-script print-copy limitation remains.

Government 16, invoice 32, i18n seven and web 36 unit checks pass. Non-CLI workspace types, production build and lint pass. Unchanged final gzip budgets pass: first load 233.7/235 KB, entry 203.3/205 KB, stylesheet 17.4/24 KB and largest lazy script 241.7/260 KB. The optional local job-agent TypeScript installation remains outside this typecheck claim.

Ten final follow-ups pass for Arabic measurements, language-switch byte preservation, actual photo-to-converter handoff and fractional-limit failure. Four English/Arabic source-date checks pass, recorded separately in `gov-locale-date-browser.log`. Telugu mobile and Arabic desktop/result screenshots were visually reviewed. Evidence is in `gov-locale-*.log`, `gov-photo-*.jpg`, `gov-signature-*.jpg` and `screenshots-progress/passport-*.png` under the session evidence directory. Screenshots and exported fixtures are synthetic. No native-quality, full WCAG, all-browser or deployment result is claimed.
