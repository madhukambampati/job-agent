# Toolkit analytics coverage

This is an implementation and test inventory. Production D1 counts only opted-in success, failure, download and support events. Open and page view signals stay local and are visible only in the isolated hook tests. The Chrome and WebKit columns below describe the isolated hook suite, not Cloudflare observations. The separate [D1 browser tests](tests/e2e/privacy/daily.spec.ts) exercise opt-in, JSON results, cross-tab revocation, PDF generation and download.

| Scope | Count |
| --- | ---: |
| Available registry entries | 393 |
| Primary tools / shortcut IDs | 306 / 87 |
| Categories / category memberships | 19 / 395 |
| Static open hooks | 393 |
| Defined success / failure hooks | 383 / 356 |
| Success only / open only | 27 / 10 |
| Unique paths exercised in each browser | 393 |
| Tools with explicit browser success checks | 20 |
| Tools with explicit browser failure checks | 4 |

## Reading the evidence

The [test build](tests/privacy/build.mjs) reads available entries from [the web registry](apps/web/src/lib/registry.ts), using the production catalogue switches. The category predicates come from [catalog.ts](apps/web/src/lib/catalog.ts). Password Generator and MP3 Converter are cross-listed. Shortcuts keep their own IDs. For an inventory with parent IDs, see the generated local file `test-results/privacy-catalogue.json`. The two paths that differ from their ID are `/learn` and `/learning-resources`. No external products or retired tools are included.

The [browser spec](tests/e2e/privacy/tracking.spec.ts) verifies a static view and one open per tool on a direct visit with a synthetic query and fragment, plus no immediate implied success. Each browser writes its own ID list after the payload checks pass. The Chrome and WebKit column lists only asserted events in both desktop Google Chrome and Playwright WebKit using the iPhone 13 profile. The test covers 18 categories with operations and the sole AI model management page with status and open checks. No physical iPhone or microphone was used. Twenty scenarios per engine include the catalogue sweep, privacy and opt-out cases, a blocked transport, offline use, a support click, synthetic media, PDF, OCR, calendar and sandbox exercises. Successful downloads of a merged two-page PDF and a collage were checked separately, including PDF text and order. No Cloud receipt or dashboard statistics were tested.

Success and failure columns describe implemented code paths. The test column distinguishes them from asserted browser events. A dash means no usable signal. Other paths and variants remain unverified. An unsupported outcome is unknown. Tool opens are not conversions. Reconcile this table and repeat the sweep when the registry changes.

## Counting rules

- Only resolved known paths become visits. The event router ignores rerenders and same-path query or fragment changes. A return after navigating away is another visit. In-memory operation tokens settle once. Late work for another visit is discarded. Each new explicit attempt receives a fresh token. One batch can produce several files.
- **Settled engine result** means the current engine produced text, rows, a populated table, a meter or a swatch after a user edit or explicit regeneration. A prompt or note alone is insufficient. Debounced paths wait 1.2 seconds after the relevant result. An edit during this window cancels the earlier event. Longer pauses can count separate calculations. Engine validity is not human assessment of usefulness.
- Errors count only on the paths indicated. User cancellation, abandoned work, unsupported operations and many preflight checks are excluded. A tool may reject bad inputs with no event. An explicit code execution that writes an error line counts as failure.
- Shared download initiation is separate from successful processing. The site cannot know whether the browser persisted a file. Direct print, unsupported custom exports and native sharing are outside this signal. The shared share-event API is unit tested only. No existing share control was found. A coffee event records a support link activation only.
- The [privacy review](ANALYTICS_PRIVACY.md) explains the opt-in policy and separate footer counter. See [setup](ANALYTICS_SETUP.md) for test and reporting instructions.

## Per-tool matrix

| Tool | ID | Path | Groups | Open | Success condition | Failure condition | Chrome + WebKit | Limitations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ad Metrics Calculator | ad-metrics-calculator | /ad-metrics-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Add Border to Image | add-border-to-image | /add-border-to-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Add Date to PDF | add-date-to-pdf | /add-date-to-pdf | pdf | Yes | Saved nonempty PDF | Save error | open | Outcome paths untested here. |
| Add Logo to Images | add-logo-to-image | /add-logo-to-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Add Prefix and Suffix to Lines | add-prefix-suffix | /add-prefix-suffix | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Add Text to Image | add-text-to-image | /add-text-to-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Brightness, Contrast and Saturation | adjust-image | /adjust-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Private AI Models | ai-models | /ai-models | ai | Yes | — | — | open | Model inventory only. No inferred use or installation event. |
| Annotate PDF | annotate-pdf | /annotate-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| ASCII Table | ascii-table | /ascii-table | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Aspect Ratio Calculator | aspect-ratio-calculator | /aspect-ratio-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Asset Library | asset-library | /asset-library | create | Yes | All selected assets added on library page | Import error | open | Outcome paths untested here. |
| Attendance Calculator | attendance-calculator | /attendance-calculator | students | Yes | Valid attendance percentage | Attended classes exceed classes held | open, success | Other outcomes untested. |
| Audio Converter | audio-converter | /audio-converter | audio | Yes | All audio files exported | Any failed or empty conversion | open, success | Other outcomes untested. |
| Audio & Podcast Studio | audio-studio | /audio-studio | audio | Yes | Nonempty recording or positive-duration mix exported | Recording or mix export error | open | Outcome paths untested here. |
| AVIF to JPG | avif-to-jpg | /avif-to-jpg | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Barcode Generator | barcode-generator | /barcode-generator | everyday | Yes | All submitted barcodes have nonempty PNG and SVG outputs | Incomplete barcode batch or encoding error | open | Outcome paths untested here. |
| Base32 Encoder and Decoder | base32 | /base32 | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Base64 Encoder and Decoder | base64 | /base64 | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Base64 Decode | base64-decode | /base64-decode | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Base64 Encode | base64-encode | /base64-encode | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Batch File Renamer | batch-file-renamer | /batch-file-renamer | image | Yes | Nonempty ZIP created | Archive worker error or empty output | open | Outcome paths untested here. |
| Bates Numbering for PDF | bates-numbering | /bates-numbering | pdf | Yes | Saved nonempty PDF | Save error | open | Outcome paths untested here. |
| Bill Splitter | bill-splitter | /bill-splitter | finance | Yes | One bill with valid total and finite shares after editing total, tip or shares | — | open | No discrete failure signal. |
| Binary to Text | binary-to-text | /binary-to-text | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Marriage Biodata Maker | biodata-maker | /biodata-maker | documents | Yes | Nonempty PDF export | Document generation error | open | Outcome paths untested here. |
| Blur Image | blur-image | /blur-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| BMI Calculator | bmi-calculator | /bmi-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| BMP to JPG | bmp-to-jpg | /bmp-to-jpg | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| BMP to PNG | bmp-to-png | /bmp-to-png | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Break-Even Calculator | break-even-calculator | /break-even-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Monthly Budget Planner | budget-planner | /budget-planner | finance | Yes | New amount with valid budget totals | — | open | No discrete failure signal. |
| Caesar Cipher and ROT13 | caesar-cipher | /caesar-cipher | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CAGR and ROI Calculator | cagr-calculator | /cagr-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Calendar Event Generator | calendar-event-generator | /calendar-event-generator | everyday | Yes | Validated nonempty calendar file with completed event | Calendar validation or file creation error | open, success, failure | Other outcomes untested. |
| Calorie Needs Calculator | calorie-calculator | /calorie-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Case Converter | case-converter | /case-converter | text | Yes | Settled engine result | Engine or worker error | open, success | Blocked delivery. Attempt observed, offline attempt suppressed. |
| CBZ to PDF | cbz-to-pdf | /cbz-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| SSL Certificate Decoder | certificate-decoder | /certificate-decoder | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Change PDF Password | change-pdf-password | /change-pdf-password | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Character Code Converter | char-code-converter | /char-code-converter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| WhatsApp Chat to PDF | chat-to-pdf | /chat-to-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Chmod Calculator | chmod-calculator | /chmod-calculator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Citation Generator (APA and MLA) | citation-generator | /citation-generator | students | Yes | Settled formatted reference with all required fields | Settled date error | open | Outcome paths untested here. |
| JavaScript Playground | code-playground | /code-playground | learn | Yes | Standalone run with output and no error line | Error line or runner timeout | open, success, failure | Local HTTP rejection. No code or exception sent. |
| Collage Maker | collage-maker | /collage-maker | create | Yes | Non-empty file export | Export exception | open, success, download | Export only. No asset-library action. |
| Colour Converter and Contrast Checker | color-converter | /color-converter | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Colour Palette Generator | color-palette-generator | /color-palette-generator | developer | Yes | Generated code changed after an option edit | — | open | No discrete failure signal. |
| Compare PDFs | compare-pdf | /compare-pdf | pdf | Yes | All pages compared and preview ready | Full comparison error | open | Outcome paths untested here. |
| Compress Image to 100 KB | compress-image-to-100kb | /compress-image-to-100kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 10 KB | compress-image-to-10kb | /compress-image-to-10kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 150 KB | compress-image-to-150kb | /compress-image-to-150kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 200 KB | compress-image-to-200kb | /compress-image-to-200kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 20 KB | compress-image-to-20kb | /compress-image-to-20kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 300 KB | compress-image-to-300kb | /compress-image-to-300kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 30 KB | compress-image-to-30kb | /compress-image-to-30kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 40 KB | compress-image-to-40kb | /compress-image-to-40kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 500 KB | compress-image-to-500kb | /compress-image-to-500kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to 50 KB | compress-image-to-50kb | /compress-image-to-50kb | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress Image to a Size | compress-image-to-size | /compress-image-to-size | image | Yes | All processed files meet size limits | Processing error or unmet size target | open | Outcome paths untested here. |
| Compress PDF | compress-pdf | /compress-pdf | pdf | Yes | Verified output within target if set, including valid unchanged output | Compression error or unmet size target | open | Outcome paths untested here. |
| Compress PDF to 1 MB | compress-pdf-to-1mb | /compress-pdf-to-1mb | pdf | Yes | Verified output within target if set, including valid unchanged output | Compression error or unmet size target | open | Outcome paths untested here. |
| Compress PDF to 200 KB | compress-pdf-to-200kb | /compress-pdf-to-200kb | pdf | Yes | Verified output within target if set, including valid unchanged output | Compression error or unmet size target | open | Outcome paths untested here. |
| Compress Video | compress-video | /compress-video | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Contact QR Code | contact-qr-code | /contact-qr-code | everyday | Yes | QR generation produced a nonempty PNG and SVG | Encoder exception or invalid export | open | Outcome paths untested here. |
| Countdown Timer | countdown-timer | /countdown-timer | everyday | Yes | User-started timer reaches zero, excluding date display | — | open | No discrete failure signal. |
| Create ZIP | create-zip | /create-zip | documents | Yes | Nonempty archive created | Archive error or empty output | open | Outcome paths untested here. |
| Creator Hub | creator-hub | /creator-hub | create | Yes | — | — | open | Reference or directory. No verified completion. |
| Credit Note Generator | credit-note-generator | /credit-note-generator | documents | Yes | Nonempty PDF generated with pages | PDF generation error or invalid output | open | Outcome paths untested here. |
| Cron Expression Explainer | cron-explainer | /cron-explainer | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Crop PDF | crop-pdf | /crop-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Crop Video | crop-video | /crop-video | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| CSS Border Radius Generator | css-border-radius-generator | /css-border-radius-generator | developer | Yes | Generated code changed after an option edit | — | open | No discrete failure signal. |
| CSS Button Generator | css-button-generator | /css-button-generator | developer | Yes | Generated code changed after an option edit | — | open | No discrete failure signal. |
| CSS Formatter | css-formatter | /css-formatter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CSS Glass Effect Generator | css-glass-generator | /css-glass-generator | developer | Yes | Generated code changed after an option edit | — | open | No discrete failure signal. |
| CSS Gradient Generator | css-gradient-generator | /css-gradient-generator | developer | Yes | Generated code changed after an option edit | — | open | No discrete failure signal. |
| CSS Grid Generator | css-grid-generator | /css-grid-generator | developer | Yes | Generated code changed after an option edit | — | open | No discrete failure signal. |
| CSS Minifier and Formatter | css-minifier | /css-minifier | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CSS Box Shadow Generator | css-shadow-generator | /css-shadow-generator | developer | Yes | Generated code changed after an option edit | — | open | No discrete failure signal. |
| CSS Text Shadow Generator | css-text-shadow-generator | /css-text-shadow-generator | developer | Yes | Generated code changed after an option edit | — | open | No discrete failure signal. |
| CSV Column Picker | csv-columns | /csv-columns | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CSV Separator Converter | csv-delimiter-converter | /csv-delimiter-converter | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Filter CSV Rows | csv-filter | /csv-filter | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Remove Duplicate CSV Rows | csv-remove-duplicates | /csv-remove-duplicates | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Sort CSV by Column | csv-sort | /csv-sort | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CSV Column Summary | csv-summary | /csv-summary | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CSV to Excel | csv-to-excel | /csv-to-excel | data | Yes | All selected files generated | Conversion exception | open | Outcome paths untested here. |
| CSV to HTML Table | csv-to-html-table | /csv-to-html-table | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CSV to JSON | csv-to-json | /csv-to-json | data | Yes | Settled engine result | Engine or worker error | open, success | Other outcomes untested. |
| CSV to Markdown Table | csv-to-markdown | /csv-to-markdown | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CSV to SQL INSERT | csv-to-sql | /csv-to-sql | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| CSV to TSV | csv-to-tsv | /csv-to-tsv | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Transpose CSV | csv-transpose | /csv-transpose | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| cURL Converter | curl-converter | /curl-converter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Data Size Converter | data-size-converter | /data-size-converter | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Age and Date Calculator | date-calculator | /date-calculator | everyday | Yes | Valid age, interval or shifted date | Date of birth is later than the selected reference date | open | Outcome paths untested here. |
| Day of the Week Finder | day-of-week-calculator | /day-of-week-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Delete Blank PDF Pages | delete-blank-pdf-pages | /delete-blank-pdf-pages | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Delete PDF Pages | delete-pdf-pages | /delete-pdf-pages | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Design Studio | design-studio | /design-studio | create | Yes | Non-empty file export | Export exception | open | Outcome paths untested here. |
| Dice Roller and Coin Flip | dice-roller | /dice-roller | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Discount Calculator | discount-calculator | /discount-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Upload Requirement Checker | document-checker | /document-checker | government | Yes | Current file inspection completed with facts | Unreadable input | open, success | Other outcomes untested. |
| Duplicate PDF Pages | duplicate-pdf-pages | /duplicate-pdf-pages | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Electricity Cost Calculator | electricity-cost-calculator | /electricity-cost-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| EMI and Loan Repayment Calculator | emi-calculator | /emi-calculator | finance | Yes | Loan schedule with finite interest and total paid | — | open, success | No discrete failure signal. |
| .env to JSON | env-to-json | /env-to-json | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| EPUB to PDF | epub-to-pdf | /epub-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| Exam Seating Plan | exam-seating-plan | /exam-seating-plan | students | Yes | Nonempty PDF export | Document generation error | open | Outcome paths untested here. |
| Excel Converter | excel-converter | /excel-converter | data | Yes | All selected files generated | Conversion exception | open | Outcome paths untested here. |
| Excel to CSV | excel-to-csv | /excel-to-csv | data | Yes | All selected files generated | Conversion exception | open | Outcome paths untested here. |
| Excel to PDF | excel-to-pdf | /excel-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| Extract Audio from Video | extract-audio-from-video | /extract-audio-from-video | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Email Extractor | extract-emails | /extract-emails | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Extract Emails, Links and Numbers | extract-from-text | /extract-from-text | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Extract Odd or Even Pages | extract-odd-even-pages | /extract-odd-even-pages | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Extract Images from PDF | extract-pdf-images | /extract-pdf-images | pdf | Yes | At least one image exported, unsupported images may be skipped | Extraction error | open | Outcome paths untested here. |
| URL Extractor | extract-urls | /extract-urls | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Extract ZIP | extract-zip | /extract-zip | documents | Yes | Selected entry extracted at expected size | Extraction error or size mismatch | open | Outcome paths untested here. |
| Fancy Text Generator | fancy-text | /fancy-text | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Favicon Generator | favicon-generator | /favicon-generator | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| FD Calculator | fd-calculator | /fd-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| File Checksum Checker | file-checksum | /file-checksum | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| File Inspector | file-inspector | /file-inspector | image | Yes | Selected files inspected, checksums optional | Any file read failed | open | Outcome paths untested here. |
| File Locker | file-locker | /file-locker | documents | Yes | Local locking or unlocking complete | Lock or unlock error | open | Outcome paths untested here. |
| File to PDF | file-to-pdf | /file-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| Fill PDF Form | fill-pdf-form | /fill-pdf-form | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Filter Lines | filter-lines | /filter-lines | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Find and Replace | find-and-replace | /find-and-replace | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Flashcards | flashcards | /flashcards | students | Yes | New card or last card in clean import reaches the deck | Unreadable, empty, invalid or over-limit import | open | Outcome paths untested here. |
| Flatten PDF Form | flatten-pdf | /flatten-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Fraction Calculator | fraction-calculator | /fraction-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Free Learning Resources | free-learning-resources | /learning-resources | learn | Yes | — | — | open | Reference or directory. No verified completion. |
| Freelance Rate Calculator | freelance-rate-calculator | /freelance-rate-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Fuel Cost Calculator | fuel-cost-calculator | /fuel-cost-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| GCD and LCM Calculator | gcd-lcm-calculator | /gcd-lcm-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| GIF to JPG | gif-to-jpg | /gif-to-jpg | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| GIF to PNG | gif-to-png | /gif-to-png | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| .gitignore Generator | gitignore-generator | /gitignore-generator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Gold Price Calculator | gold-price-calculator | /gold-price-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Official Photo and Document Requirements | government-standards | /government-standards | government | Yes | — | — | open | Reference or directory. No verified completion. |
| GPA and CGPA Calculator | gpa-calculator | /gpa-calculator | students | Yes | Finite GPA or CGPA with all entered grades or terms included | — | open | No discrete failure signal. |
| Grade Calculator | grade-calculator | /grade-calculator | students | Yes | Finite weighted average after editing a graded row | — | open | No discrete failure signal. |
| Black and White Image | grayscale-image | /grayscale-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| GST and VAT Calculator | gst-calculator | /gst-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| GSTIN Checker | gstin-validator | /gstin-validator | government | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Hash Generator | hash-generator | /hash-generator | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Hash Identifier | hash-identifier | /hash-identifier | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| HEIC to JPG | heic-to-jpg | /heic-to-jpg | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| HEIC to PDF | heic-to-pdf | /heic-to-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| HEIC to PNG | heic-to-png | /heic-to-png | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| HEIF to JPG | heif-to-jpg | /heif-to-jpg | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Hex to Text | hex-to-text | /hex-to-text | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| HMAC Generator | hmac-generator | /hmac-generator | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| HTML Entity Encoder and Decoder | html-entities | /html-entities | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| HTML Table to CSV | html-table-to-csv | /html-table-to-csv | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| HTML to Markdown | html-to-markdown | /html-to-markdown | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| HTML to PDF | html-to-pdf | /html-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| HTTP Status Codes | http-status-codes | /http-status-codes | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| IBAN Checker | iban-validator | /iban-validator | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| ICO to PNG | ico-to-png | /ico-to-png | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Image Colour Palette | image-color-palette | /image-color-palette | image | Yes | Palette returned once per image | Processing error or empty result | open | Outcome paths untested here. |
| Image Colour Picker | image-color-picker | /image-color-picker | image | Yes | Pixel sampled on each explicit pick | Image read error | open | Outcome paths untested here. |
| Image Compressor | image-compressor | /image-compressor | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Image Converter | image-converter | /image-converter | image | Yes | All readable inputs exported in one run | Processing error or missing output | open, success | Other outcomes untested. |
| Image Cropper | image-cropper | /image-cropper | image | Yes | Nonempty crop committed with dimensions | Crop encoding error or invalid result | open | Outcome paths untested here. |
| Image Dimensions and DPI Checker | image-dimensions-dpi | /image-dimensions-dpi | image | Yes | All readable inputs exported after DPI write | DPI write error or missing output | open | Outcome paths untested here. |
| Image Metadata Viewer and Remover | image-metadata | /image-metadata | image | Yes | All readable inputs exported after metadata removal | Removal error or missing output | open | Outcome paths untested here. |
| Image Resizer | image-resizer | /image-resizer | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Image to ASCII Art | image-to-ascii | /image-to-ascii | image | Yes | ASCII art returned once per image | Processing error or empty result | open | Outcome paths untested here. |
| Image to Base64 | image-to-base64 | /image-to-base64 | image | Yes | Base64 returned once per image | Processing error or empty result | open | Outcome paths untested here. |
| Image to Text (OCR) | image-to-text | /image-to-text | ocr | Yes | Full batch with non-empty text | Engine or file error | open | Outcome paths untested here. |
| Images to PDF | images-to-pdf | /images-to-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Inflation Calculator | inflation-calculator | /inflation-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| PDF Inspector | inspect-pdf | /inspect-pdf | pdf | Yes | PDF report generated with expected pages | Initial read or inspection error | open | Outcome paths untested here. |
| Compound and Simple Interest Calculator | interest-calculator | /interest-calculator | finance | Yes | Finite compound balance or simple total | — | open | No discrete failure signal. |
| Merge Front and Back Scans | interleave-pdf | /interleave-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Invert Image Colours | invert-image | /invert-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Invitation Card Maker | invitation-maker | /invitation-maker | documents | Yes | PNG and PDF exported | Export error | open | Outcome paths untested here. |
| Invoice Generator | invoice-generator | /invoice-generator | documents | Yes | Nonempty PDF generated with pages | PDF generation error or invalid output | open | PDF generation only. Print and HTML are excluded. |
| IP Range to CIDR | ip-range-to-cidr | /ip-range-to-cidr | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| IPv6 Calculator | ipv6-calculator | /ipv6-calculator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| ISBN Checker and Converter | isbn-validator | /isbn-validator | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Join Lines | join-lines | /join-lines | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JPG to PDF | jpg-to-pdf | /jpg-to-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| JPG to PNG | jpg-to-png | /jpg-to-png | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| JPG to TIFF | jpg-to-tiff | /jpg-to-tiff | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| JPG to WebP | jpg-to-webp | /jpg-to-webp | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| JSON Compare | json-diff | /json-diff | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON Escape and Unescape | json-escape | /json-escape | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON Flatten and Unflatten | json-flatten | /json-flatten | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON Formatter and Validator | json-formatter | /json-formatter | developer | Yes | Settled engine result | Engine or worker error | open, success, failure | Other outcomes untested. |
| JSON Lines Converter | json-lines | /json-lines | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON Minifier | json-minifier | /json-minifier | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON Path Query | json-query | /json-query | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON Schema Generator | json-schema-generator | /json-schema-generator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON to CSV | json-to-csv | /json-to-csv | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON to SQL | json-to-sql | /json-to-sql | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON to TypeScript | json-to-typescript | /json-to-typescript | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON to XML | json-to-xml | /json-to-xml | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JSON to YAML | json-to-yaml | /json-to-yaml | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JWT Decoder | jwt-decoder | /jwt-decoder | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| JWT Generator | jwt-generator | /jwt-generator | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Key Pair Generator | key-pair-generator | /key-pair-generator | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Land Area Converter | land-area-converter | /land-area-converter | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Learning Academy | learning-academy | /learn | learn | Yes | — | — | open | Directory only. Reading or launching a course is not a completion. |
| Letter Writer | letter-writer | /letter-writer | documents | Yes | Nonempty PDF export | Document generation error | open | Outcome paths untested here. |
| Add or Remove Line Numbers | line-numbers | /line-numbers | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Compare Two Lists | list-compare | /list-compare | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Lorem Ipsum Generator | lorem-ipsum-generator | /lorem-ipsum-generator | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Markdown Editor | markdown-editor | /markdown-editor | documents | Yes | HTML export of non-demo source with a nonempty rendered body | — | open | No discrete failure signal. |
| Markdown Table to CSV | markdown-table-to-csv | /markdown-table-to-csv | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Markdown to PDF | markdown-to-pdf | /markdown-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| Medicine Schedule | medicine-schedule | /medicine-schedule | documents | Yes | Nonempty PDF export | Document generation error | open | Outcome paths untested here. |
| Meme Maker | meme-maker | /meme-maker | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Merge PDF | merge-pdf | /merge-pdf | pdf | Yes | Merged PDF reopened with expected page count | Merge or verification error | open, success, download | Other outcomes untested. |
| Merge Videos | merge-videos | /merge-videos | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Metronome | metronome | /metronome | audio | Yes | First beat ended in running audio context per start | Audio resume rejected | open | Outcome paths untested here. |
| MIME Type Lookup | mime-type-lookup | /mime-type-lookup | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Test Data Generator | mock-data-generator | /mock-data-generator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Morse Code Translator | morse-code | /morse-code | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| MOV to MP4 | mov-to-mp4 | /mov-to-mp4 | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| MP3 Converter | mp3-converter | /mp3-converter | create, audio | Yes | All audio files exported | Any failed or empty conversion | open | Outcome paths untested here. |
| MP4 to WebM | mp4-to-webm | /mp4-to-webm | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Mute Video | mute-video | /mute-video | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Several Pages per Sheet (N-up) | n-up-pdf | /n-up-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Nano ID Generator | nanoid-generator | /nanoid-generator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| NATO Phonetic Alphabet | nato-alphabet | /nato-alphabet | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Newcomer Hub: Australia | newcomer-australia | /newcomer-australia | abroad | Yes | — | — | open | Reference or directory. No verified completion. |
| Newcomer Hub: Canada | newcomer-canada | /newcomer-canada | abroad | Yes | — | — | open | Reference or directory. No verified completion. |
| Newcomer Hub: United Kingdom | newcomer-uk | /newcomer-uk | abroad | Yes | — | — | open | Reference or directory. No verified completion. |
| White, Pink and Brown Noise | noise-generator | /noise-generator | audio | Yes | WAV encoded with audio samples | WAV encoding error or missing samples | open | Outcome paths untested here. |
| Number Base Converter | number-base-converter | /number-base-converter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Number Formatter | number-formatter | /number-formatter | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Number to Words | number-to-words | /number-to-words | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| ODT to PDF | odt-to-pdf | /odt-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| Organise PDF Pages | organize-pdf | /organize-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Passport and Application Photo Maker | passport-photo | /passport-photo | government | Yes | Prepared photo and any requested sheet | Preparation failed | open | Outcome paths untested here. |
| Secure Password Generator | password-generator | /password-generator | security, everyday | Yes | Explicit generation returns a complete batch of requested length, excluding initial list | — | open, success | Only explicit generation counts. No failure signal. |
| Password Strength Checker | password-strength-checker | /password-strength-checker | security | Yes | Settled engine result | Engine or worker error | open, success | Other outcomes untested. |
| PDF Attachment Extractor | pdf-attachments | /pdf-attachments | pdf | Yes | PDF report generated with expected pages | Initial read or inspection error | open | Outcome paths untested here. |
| Make PDF Booklet | pdf-booklet | /pdf-booklet | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| PDF Colour Space Checker | pdf-color-check | /pdf-color-check | pdf | Yes | PDF report generated with expected pages | Initial read or inspection error | open | Outcome paths untested here. |
| PDF Font Checker | pdf-fonts | /pdf-fonts | pdf | Yes | PDF report generated with expected pages | Initial read or inspection error | open | Outcome paths untested here. |
| Add Header and Footer to PDF | pdf-header-footer | /pdf-header-footer | pdf | Yes | Saved nonempty PDF | Save error | open | Outcome paths untested here. |
| Add Margins to PDF | pdf-margins | /pdf-margins | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| PDF Metadata Viewer and Remover | pdf-metadata | /pdf-metadata | pdf | Yes | Metadata removal verified after re-open | Removal or verification error | open | Outcome paths untested here. |
| Scanned PDF to Text (OCR) | pdf-ocr | /pdf-ocr | ocr | Yes | Every page read and some text extracted | PDF read or OCR error | open, success | Test used selectable text. No recognition accuracy claim. |
| PDF Page Counter | pdf-page-counter | /pdf-page-counter | pdf | Yes | PDF report generated with expected pages | Initial read or inspection error | open | Outcome paths untested here. |
| Add Page Numbers to PDF | pdf-page-numbers | /pdf-page-numbers | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| PDF Page Size Checker | pdf-page-size | /pdf-page-size | pdf | Yes | PDF report generated with expected pages | Initial read or inspection error | open | Outcome paths untested here. |
| PDF Size Analyser | pdf-size-analyzer | /pdf-size-analyzer | pdf | Yes | PDF report generated with expected pages | Initial read or inspection error | open | Outcome paths untested here. |
| PDF to HTML | pdf-to-html | /pdf-to-html | pdf | Yes | Nonblank text exported | Text processing error | open | Outcome paths untested here. |
| PDF to Images | pdf-to-images | /pdf-to-images | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| PDF to JPG | pdf-to-jpg | /pdf-to-jpg | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| PDF to PNG | pdf-to-png | /pdf-to-png | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| PDF to Text | pdf-to-text | /pdf-to-text | pdf | Yes | Nonblank text exported | Text processing error | open | Outcome paths untested here. |
| PDF Version Checker | pdf-version-checker | /pdf-version-checker | pdf | Yes | PDF report generated with expected pages | Initial read or inspection error | open | Outcome paths untested here. |
| PDF Viewer | pdf-viewer | /pdf-viewer | pdf | Yes | First page rendered and displayed | File read error or empty first canvas | open | Outcome paths untested here. |
| PDF Word Counter | pdf-word-counter | /pdf-word-counter | pdf | Yes | Nonblank text read and counted | Text processing error | open | Outcome paths untested here. |
| Percentage Calculator | percentage-calculator | /percentage-calculator | everyday | Yes | Finite calculation on a changed row | Undefined or nonfinite calculation for two numbers | open | Outcome paths untested here. |
| Photo Filters | photo-filters | /photo-filters | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Photo Studio | photo-studio | /photo-studio | create | Yes | Non-empty file export | Export exception | open | Outcome paths untested here. |
| Pixelate Image | pixelate-image | /pixelate-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| PNG to JPG | png-to-jpg | /png-to-jpg | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| PNG to PDF | png-to-pdf | /png-to-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| PNG to TIFF | png-to-tiff | /png-to-tiff | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| PNG to WebP | png-to-webp | /png-to-webp | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Pomodoro Focus Timer | pomodoro-timer | /pomodoro-timer | students | Yes | Manually started focus reaches deadline, excluding automatic cycles and skips | — | open | No discrete failure signal. |
| PowerPoint to PDF | powerpoint-to-pdf | /powerpoint-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| PPF Calculator | ppf-calculator | /ppf-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Prime Factorisation | prime-factorization | /prime-factorization | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Profit Margin Calculator | profit-margin-calculator | /profit-margin-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Protect PDF with a Password | protect-pdf | /protect-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Punycode Converter | punycode-converter | /punycode-converter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Purchase Order Generator | purchase-order-generator | /purchase-order-generator | documents | Yes | Nonempty PDF generated with pages | PDF generation error or invalid output | open | Outcome paths untested here. |
| Python Playground | python-playground | /python-playground | learn | Yes | Python worker reports done | Worker error or output limit | open | Outcome paths untested here. |
| QR Code Generator | qr-code-generator | /qr-code-generator | everyday | Yes | QR generation produced a nonempty PNG and SVG | Encoder exception or invalid export | open | Outcome paths untested here. |
| QR Code Scanner | qr-code-scanner | /qr-code-scanner | everyday | Yes | Nonempty QR decoded from current camera or image request | Camera or image error, or no code after all image attempts | open | Outcome paths untested here. |
| Quadratic Equation Solver | quadratic-solver | /quadratic-solver | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Query String to JSON | query-string-converter | /query-string-converter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Quotation Generator | quotation-generator | /quotation-generator | documents | Yes | Nonempty PDF generated with pages | PDF generation error or invalid output | open | Outcome paths untested here. |
| Random Picker | random-line-picker | /random-line-picker | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Random Number Generator | random-number-generator | /random-number-generator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Random Token Generator | random-token-generator | /random-token-generator | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Ratio Calculator | ratio-calculator | /ratio-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| RD Calculator | rd-calculator | /rd-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Readability Checker | readability-checker | /readability-checker | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Receipt Generator | receipt-generator | /receipt-generator | documents | Yes | Nonempty PDF generated with pages | PDF generation error or invalid output | open | Outcome paths untested here. |
| Redact PDF | redact-pdf | /redact-pdf | pdf | Yes | Saved nonempty PDF | Save error | open | Outcome paths untested here. |
| Regex Tester | regex-tester | /regex-tester | documents | Yes | Settled non-demo expression and text with untruncated worker result, including zero matches | Settled current worker error or timeout | open | Outcome paths untested here. |
| Remove Accents | remove-accents | /remove-accents | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Remove a Background Colour | remove-background-color | /remove-background-color | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Remove Duplicate Lines | remove-duplicate-lines | /remove-duplicate-lines | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Remove Invisible Characters | remove-invisible-characters | /remove-invisible-characters | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Remove Line Breaks | remove-line-breaks | /remove-line-breaks | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Remove PDF Metadata | remove-pdf-metadata | /remove-pdf-metadata | pdf | Yes | Metadata removal verified after re-open | Removal or verification error | open | Outcome paths untested here. |
| Remove Punctuation | remove-punctuation | /remove-punctuation | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Rental Agreement Draft | rental-agreement-generator | /rental-agreement-generator | documents | Yes | Nonempty PDF export | Document generation error | open | Outcome paths untested here. |
| Resize PDF Pages | resize-pdf | /resize-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Resize Video | resize-video | /resize-video | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Reverse PDF Page Order | reverse-pdf | /reverse-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Roman Numeral Converter | roman-numeral-converter | /roman-numeral-converter | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| ROT13 | rot13 | /rot13 | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Rotate and Flip Images | rotate-flip-image | /rotate-flip-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Rotate PDF | rotate-pdf | /rotate-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Rotate Video | rotate-video | /rotate-video | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Round Image Corners | round-image-corners | /round-image-corners | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| RTF to PDF | rtf-to-pdf | /rtf-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| Savings Goal Planner | savings-planner | /savings-planner | finance | Yes | Finite monthly amount or time to goal | — | open | No discrete failure signal. |
| Scam Awareness for Newcomers | scam-awareness | /scam-awareness | abroad | Yes | — | — | open | Reference or directory. No verified completion. |
| Scan Document | scan-document | /scan-document | pdf | Yes | Saved nonempty PDF | Save error | open | Outcome paths untested here. |
| Scientific Calculator Pro | scientific-calculator | /scientific-calculator | everyday | Yes | Explicit evaluation with finite result | Evaluation exception or nonfinite result | open | Outcome paths untested here. |
| Screen Recorder | screen-recorder | /screen-recorder | recording | Yes | Nonempty recording finalized | Recorder start or finalization error after permission | open | Outcome paths untested here. |
| Semantic Version Sorter | semver-sorter | /semver-sorter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Sepia Filter | sepia-image | /sepia-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Canada Settlement Checklist | settlement-planner | /settlement-planner | abroad | Yes | Checklist completed by final tick | — | open, success | Final tick only. No deadline or progress data. No failure signal. |
| Sharpen Image | sharpen-image | /sharpen-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Sign PDF | sign-pdf | /sign-pdf | pdf | Yes | Saved nonempty PDF | Save error | open | Outcome paths untested here. |
| Signature Resizer for Forms | signature-resizer | /signature-resizer | government | Yes | JPEG prepared and inspected | Current generation throws | open | Outcome paths untested here. |
| SIP Calculator | sip-calculator | /sip-calculator | finance | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Slug Generator | slug-generator | /slug-generator | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Smart Quotes Converter | smart-quotes | /smart-quotes | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Sort Lines | sort-lines | /sort-lines | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Speed, Distance and Time | speed-distance-time | /speed-distance-time | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Split Image into a Grid | split-image-grid | /split-image-grid | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Split PDF | split-pdf | /split-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Split Text into Lines | split-text | /split-text | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Split Video | split-video | /split-video | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| SQL Formatter | sql-formatter | /sql-formatter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| SQL Playground | sql-playground | /sql-playground | learn | Yes | Statement returns a result or changes rows | Statement or worker failed | open, success, failure | Other outcomes untested. |
| Make Image Square | square-image | /square-image | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Average and Statistics Calculator | statistics-calculator | /statistics-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Stopwatch | stopwatch | /stopwatch | everyday | Yes | Stop produces at least one centisecond of additional elapsed time | — | open | No discrete failure signal. |
| String Escaper | string-escaper | /string-escaper | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Strip HTML Tags | strip-html-tags | /strip-html-tags | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Scholarships and Free Student Resources | student-resources | /student-resources | students | Yes | — | — | open | Reference or directory. No verified completion. |
| IP Subnet Calculator | subnet-calculator | /subnet-calculator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| SVG Optimizer | svg-optimizer | /svg-optimizer | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| SVG to PNG | svg-to-png | /svg-to-png | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Text Cleaner and Case Converter | text-cleaner | /text-cleaner | documents | Yes | Explicit cleanup or case conversion changes text to a nonempty result | — | open | No discrete failure signal. |
| Text Compare (Diff) | text-compare | /text-compare | documents | Yes | Completed comparison with content | Comparison exception | open | Outcome paths untested here. |
| Text Locker | text-encryptor | /text-encryptor | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Text Repeater | text-repeater | /text-repeater | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Reverse Text | text-reverser | /text-reverser | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Text to Binary Converter | text-to-binary | /text-to-binary | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Text to Hex Converter | text-to-hex | /text-to-hex | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| TIFF to JPG | tiff-to-jpg | /tiff-to-jpg | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| TIFF to PNG | tiff-to-png | /tiff-to-png | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Time Duration Calculator | time-duration-calculator | /time-duration-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Time Zone Converter | time-zone-converter | /time-zone-converter | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Unix Timestamp Converter | timestamp-converter | /timestamp-converter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Tip and Bill Splitter | tip-calculator | /tip-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Tone Generator | tone-generator | /tone-generator | audio | Yes | WAV encoded with audio samples | WAV encoding error or missing samples | open | Outcome paths untested here. |
| Trim Video | trim-video | /trim-video | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open, success | Other outcomes untested. |
| TSV to CSV | tsv-to-csv | /tsv-to-csv | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Text to PDF | txt-to-pdf | /txt-to-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| Typing Speed Test | typing-speed-test | /typing-speed-test | students | Yes | Finished passage with finite speed and accuracy | — | open | No discrete failure signal. |
| ULID Generator | ulid-generator | /ulid-generator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Unicode Escape and Unescape | unicode-escape | /unicode-escape | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Unicode Character Inspector | unicode-inspector | /unicode-inspector | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Unit Converter | unit-converter | /unit-converter | everyday | Yes | Finite conversion between different units at or above absolute zero | — | open | No discrete failure signal. |
| Unit Price Calculator | unit-price-calculator | /unit-price-calculator | everyday | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Unlock PDF | unlock-pdf | /unlock-pdf | pdf | Yes | Nonempty file export committed | Processing error | open | Outcome paths untested here. |
| UPI Payment QR Code | upi-qr-code | /upi-qr-code | everyday | Yes | QR generation produced a nonempty PNG and SVG | Encoder exception or invalid export | open | Outcome paths untested here. |
| Upside Down Text | upside-down-text | /upside-down-text | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Link Cleaner | url-cleaner | /url-cleaner | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| URL Decode | url-decode | /url-decode | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| URL Defanger | url-defang | /url-defang | security | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| URL Encoder and Decoder | url-encoder | /url-encoder | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| URL Parser | url-parser | /url-parser | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| UTM Link Builder | utm-builder | /utm-builder | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| UUID Generator | uuid-generator | /uuid-generator | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Video Studio | video-studio | /video-studio | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Extract Frames from Video | video-to-frames | /video-to-frames | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Video to GIF | video-to-gif | /video-to-gif | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Video Quick Tools | video-tools | /video-tools | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| Voice Recorder | voice-recorder | /voice-recorder | recording | Yes | Nonempty recording finalized | Recorder start or finalization error after permission | open, success | Synthetic stream. No hardware permission test. |
| Salary, Hourly Wage and Overtime Calculator | wage-calculator | /wage-calculator | finance | Yes | Finite converted pay or overtime total | — | open | No discrete failure signal. |
| Add Watermark to PDF | watermark-pdf | /watermark-pdf | pdf | Yes | Saved nonempty PDF | Save error | open | Outcome paths untested here. |
| WebM to MP4 | webm-to-mp4 | /webm-to-mp4 | video | Yes | Nonempty video tool export | Export error or missing output, excludes cancellation and codec prompts | open | Outcome paths untested here. |
| WebP to JPG | webp-to-jpg | /webp-to-jpg | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| WebP to PNG | webp-to-png | /webp-to-png | image | Yes | All readable inputs exported in one run | Processing error or missing output | open | Outcome paths untested here. |
| Wi-Fi QR Code | wifi-qr-code | /wifi-qr-code | everyday | Yes | QR generation produced a nonempty PNG and SVG | Encoder exception or invalid export | open | Outcome paths untested here. |
| Word and Character Counter | word-counter | /word-counter | documents | Yes | Computed counts for nonblank text | — | open, success | No discrete failure signal. |
| Word Frequency Counter | word-frequency | /word-frequency | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Word to PDF | word-to-pdf | /word-to-pdf | pdf | Yes | Entire conversion batch exported | Any conversion failed, including partial batches | open | Outcome paths untested here. |
| Word Wrap | word-wrap | /word-wrap | text | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| Student Work Hours Tracker (Canada) | work-hours-tracker | /work-hours-tracker | abroad | Yes | Shift added to committed ledger | — | open | No discrete failure signal. |
| XML Formatter | xml-formatter | /xml-formatter | developer | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| XML to JSON | xml-to-json | /xml-to-json | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
| YAML to JSON | yaml-to-json | /yaml-to-json | data | Yes | Settled engine result | Engine or worker error | open | Outcome paths untested here. |
