# Tool registry

## December 20 additions

| Route | Tool | Local processing | Coverage |
|---|---|---|---|
| /batch-file-renamer | Batch File Renamer | Renamed copies in a ZIP | Archive contents, names, safety, duplicate names, desktop and mobile |
| /compare-pdf | Compare PDFs | Visual page comparison on this device | Revision, unchanged page, added page, screen-only and hidden annotations, highlight toggle and reset |
| /calendar-event-generator | Calendar Event Generator | Timed and all-day iCalendar files | Date validation, skipped and repeated local times, escaping, Unicode folding and calendar downloads |
| /file-inspector | File Inspector enhancement | Group by size and SHA-256 | Selection IDs, repeated names, conservative storage estimates and distinct content of identical length |

## Preview inventory on 12 December 2026

The verified registry contains 233 base tools and 71 shortcut routes, for 304 distinct entries. Four former tools were removed and five are gated by packages/core/src/release.ts. Disabled tools have no public routes. The [document tools](DOCUMENT_WORKFLOWS.md) add Scan Document, Sign PDF and QR Code Generator. Creator Hub was added in the earlier preview. The homepage count excludes shortcut variants.

## Earlier checkpoints

The tools offered to AI agents through the MCP server, with their arguments, are listed in [MCP_TOOLS.md](MCP_TOOLS.md).

Original premium baseline inventory: 309 available routes, comprising 238 base tools and 71 shortcut pages. Category groups overlap and must not be added together as a unique-tool total. The previous 235-tool report predates the three manual watermark repair tools.

Premium localization now integrates the four existing government workflows, Photo Studio and the asset library alongside five previously converted tools (eleven interiors). Tool/route counts are unchanged. Actual saved-output checks and remaining policy/translation limitations are recorded in [GOVERNMENT_LOCALIZATION.md](GOVERNMENT_LOCALIZATION.md) and [PHOTO_LOCALIZATION.md](PHOTO_LOCALIZATION.md).

The source of truth is code. Each module exports `tools: ToolEntry[]` (see `packages/core/src/index.ts`), and `apps/web/src/lib/site.ts` combines them. In development, `validateRegistry` checks for duplicate IDs and routes and for missing fields. This page summarises the registry for people. Update it whenever a module's `tools` array changes.

A tool is listed on the home page only when its status is `available`, which requires:
- Unit tests for its logic.
- E2E tests on desktop and mobile.
- A passing axe check.
- Its known limitations written down. They appear on the tool page.

| ID | Name | Route | Module | Privacy | Offline | Status | Tests |
|---|---|---|---|---|---|---|---|
| `image-watermark-remover` | Image Watermark Repair | `/image-watermark-remover` | `modules/image-tools` | Local only | Yes | Available | Shared repair unit tests; saved PNG pixels/dimensions, clean patch, invalid input, axe, desktop/mobile |
| `pdf-watermark-remover` | PDF Watermark Repair | `/pdf-watermark-remover` | `modules/pdf-tools` | Local only | Yes | Available | Shared repair unit tests; downloaded PDF pixels/text/page count and current/all-page scope, axe, desktop/mobile |
| `video-watermark-remover` | Video Watermark Repair | `/video-watermark-remover` | `modules/video` | Local only | Yes | Available | Shared repair unit tests; actual exported frame pixels, timing, dimensions, MP4 codec/audio, axe, desktop/mobile |
| `invoice-generator` | Invoice Generator | `/invoice-generator` | `modules/file-center` | Local only | Yes | Available | 32 arithmetic/locale unit checks; direct PDF, Unicode HTML, currency, persistence and multipage browser checks; complex-script print-copy limitation disclosed |
| `markdown-editor` | Markdown Editor | `/markdown-editor` | `modules/everyday-tools` | Local only | Yes | Available | Markdown unit suite, 5 e2e × 2 |
| `regex-tester` | Regex Tester | `/regex-tester` | `modules/everyday-tools` | Local only | Yes | Available | Regex unit suite, 4 e2e × 2 |
| `scientific-calculator` | Scientific Calculator Pro | `/scientific-calculator` | `modules/everyday-tools` | Local only | Yes | Available | Calculator unit suite, 4 e2e × 2 |
| `image-converter` | Image Converter | `/image-converter` | `modules/image-tools` | Local only | Yes | Available | Engine suite (47 unit), 9 e2e × 2 (with the presets) |
| `heic-to-jpg`, `heif-to-jpg`, `heic-to-png`, `jpg-to-png`, `png-to-jpg`, `webp-to-jpg`, `avif-to-jpg`, `svg-to-png` | HEIC to JPG, … (8 shortcut pages, `variantOf: image-converter`) | `/heic-to-jpg`, … | `modules/image-tools` | Local only | Yes | Available | 1 conversion e2e each × 2, checking format, size and pixels |
| `png-to-webp`, `jpg-to-webp`, `webp-to-png`, `bmp-to-jpg`, `bmp-to-png`, `tiff-to-jpg`, `tiff-to-png`, `gif-to-jpg`, `gif-to-png`, `ico-to-png` | PNG to WebP, … (10 shortcut pages, `variantOf: image-converter`) | `/png-to-webp`, … | `modules/image-tools` | Local only | Yes | Available | 1 conversion e2e each × 2, checking format, size and pixels |
| `jpg-to-tiff`, `png-to-tiff` | JPG to TIFF, PNG to TIFF (`variantOf: image-converter`) | `/jpg-to-tiff`, `/png-to-tiff` | `modules/image-tools` | Local only | Yes | Available | 1 e2e each × 2 checking the output is TIFF (browsers can't decode TIFF to compare pixels) |
| `image-compressor` | Image Compressor | `/image-compressor` | `modules/image-tools` | Local only | Yes | Available | Lossless full-pixel/orientation/original checks, explicit lossy growth, size handoff and saved outputs |
| `image-resizer` | Image Resizer | `/image-resizer` | `modules/image-tools` | Local only | Yes | Available | Geometry unit tests, 2 e2e × 2 |
| `image-cropper` | Image Cropper | `/image-cropper` | `modules/image-tools` | Local only | Yes | Available | Geometry unit tests, 1 e2e × 2 |
| `rotate-flip-image` | Rotate and Flip Images | `/rotate-flip-image` | `modules/image-tools` | Local only | Yes | Available | Transform unit tests, 2 e2e × 2 |
| `image-metadata` | Image Metadata Viewer and Remover | `/image-metadata` | `modules/image-tools` | Local only | Yes | Available | Stripping unit tests, 1 e2e × 2 (re-reads the downloaded files) |
| `image-dimensions-dpi` | Image Dimensions and DPI Checker | `/image-dimensions-dpi` | `modules/image-tools` | Local only | Yes | Available | DPI unit tests, 1 e2e × 2 |
| `file-inspector` | File Inspector | `/file-inspector` | `modules/image-tools` | Local only | Yes | Available | Sniffing and ZIP unit tests, 1 e2e × 2 |
| `compress-image-to-size` | Compress Image to a Size | `/compress-image-to-size` | `modules/image-tools` | Local only | Yes | Available | Target-size unit tests (search, padding, KB counting) |
| `compress-image-to-20kb`, `-50kb`, `-100kb`, `-200kb`, `-500kb`; `-10kb`, `-30kb`, `-40kb`, `-150kb`, `-300kb` (page load and axe) | Compress Image to 20 KB, … (`variantOf: compress-image-to-size`) | `/compress-image-to-20kb`, … | `modules/image-tools` | Local only | Yes | Available | 1 e2e × 2 (under 20 KB with a 15 KB minimum, padded) |
| `grayscale-image`, `invert-image`, `sepia-image`, `adjust-image`, `blur-image`, `sharpen-image`, `pixelate-image`, `add-text-to-image` | Grayscale, Invert, Sepia, Brightness/Contrast/Saturation, Blur, Sharpen, Pixelate, Add Text | `/grayscale-image`, … | `modules/image-tools` | Local only | Yes | Available | Effects unit tests (17), 1 e2e × 2 checking colours and size, axe on each page |
| `add-border-to-image`, `square-image`, `round-image-corners`, `remove-background-color` | Add Border, Make Square, Round Corners, Remove a Background Colour | `/add-border-to-image`, … | `modules/image-tools` | Local only | Yes | Available | Unit tests; 1 e2e × 2 checking size and transparency |
| `split-image-grid`, `favicon-generator` | Split Image into a Grid, Favicon Generator (ZIP downloads; ICO written by our own encoder) | `/split-image-grid`, `/favicon-generator` | `modules/image-tools` | Local only | Yes | Available | Grid and ICO unit tests; 1 e2e × 2 counting ZIP entries |
| `image-to-base64`, `image-color-palette`, `image-color-picker` | Image to Base64, Colour Palette, Colour Picker (click, or type a position for keyboard users) | `/image-to-base64`, … | `modules/image-tools` | Local only | Yes | Available | Palette unit tests; 3 e2e × 2 (Base64 decodes to the original bytes, palette colours exact, picker by keyboard and click) |
| `image-to-text` | Image to Text (OCR) | `/image-to-text` | `modules/private-ai` | Local only (model downloaded from this site after consent) | Yes, once the model is stored | Available | Model-manager unit tests (15); e2e × 2: no download before consent, sizes shown, English text read from a picture, .txt download, model kept after reload |
| `pdf-ocr` | Scanned PDF to Text (OCR) | `/pdf-ocr` | `modules/private-ai` | Local only (as above) | Yes, once the model is stored | Available | e2e × 2: a two-page scanned PDF read page by page |
| `my-data` (site page, not a catalogue tool) | My data on this device | `/my-data` | `apps/web` | Local only | Yes | Available | Grouping unit tests (2); e2e × 2: remember recents on and off, delete one group, axe empty and filled |
| `ai-models` | Private AI Models | `/ai-models` | `modules/private-ai` | Local only | Yes | Available | e2e × 2: stored models listed, Remove all empties the store and tools ask again |
| `merge-pdf` | Merge PDF | `/merge-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Engine suite (23 unit), 1 e2e × 2 (text order read back) |
| `split-pdf` | Split PDF | `/split-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Range and page-leak unit tests, 1 e2e × 2 |
| `organize-pdf` | Organise PDF Pages | `/organize-pdf` | `modules/pdf-tools` | Local only | Yes | Available | 1 e2e × 2 (removal and rotation read back) |
| `images-to-pdf` | Images to PDF | `/images-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Orientation unit tests, 1 e2e × 2 |
| `jpg-to-pdf`, `png-to-pdf`, `heic-to-pdf` | JPG/PNG/HEIC to PDF (`variantOf: images-to-pdf`) | `/jpg-to-pdf`, … | `modules/pdf-tools` | Local only | Yes | Available | JPG e2e checks the original JPEG bytes are embedded |
| `pdf-to-images` | PDF to Images | `/pdf-to-images` | `modules/pdf-tools` | Local only | Yes | Available | 1 e2e × 2 (via PDF to PNG) |
| `pdf-to-jpg`, `pdf-to-png` | PDF to JPG/PNG (`variantOf: pdf-to-images`) | `/pdf-to-jpg`, … | `modules/pdf-tools` | Local only | Yes | Available | Page size checked |
| `compress-pdf` | Compress PDF | `/compress-pdf` | `modules/pdf-tools` | Local only | Yes | Available | 1 e2e × 2 (clean-up keeps text; 200 KB limit met) |
| `compress-pdf-to-200kb`, `compress-pdf-to-1mb` | Compress PDF to 200 KB / 1 MB (`variantOf: compress-pdf`) | `/compress-pdf-to-200kb`, … | `modules/pdf-tools` | Local only | Yes | Available | Covered by the compress e2e |
| `pdf-page-numbers` | Add Page Numbers to PDF | `/pdf-page-numbers` | `modules/pdf-tools` | Local only | Yes | Available | Label and rotation unit tests, 1 e2e × 2 |
| `pdf-metadata` | PDF Metadata Viewer and Remover | `/pdf-metadata` | `modules/pdf-tools` | Local only | Yes | Available | Strip unit tests, 1 e2e × 2 (no author bytes left) |
| `protect-pdf` | Protect PDF with a Password | `/protect-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Encryption unit test, 1 e2e × 2 |
| `unlock-pdf` | Unlock PDF | `/unlock-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Owner-password unit test, 1 e2e × 2 (wrong password refused) |
| `redact-pdf` | Redact PDF | `/redact-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Desktop and mobile checks cover search, manual marks, physical units, variable glyphs, hidden data and stale downloads |
| `txt-to-pdf` | Text to PDF | `/txt-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Wrapping unit tests, 1 e2e × 2 |
| `delete-pdf-pages` | Delete PDF Pages | `/delete-pdf-pages` | `modules/pdf-tools` | Local only | Yes | Available | Page-order unit tests, e2e × 2 |
| `rotate-pdf` | Rotate PDF | `/rotate-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Page-order unit tests, e2e × 2 |
| `reverse-pdf` | Reverse PDF Page Order | `/reverse-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Page-order unit tests, e2e × 2 |
| `duplicate-pdf-pages` | Duplicate PDF Pages | `/duplicate-pdf-pages` | `modules/pdf-tools` | Local only | Yes | Available | Page-order unit tests, e2e × 2 |
| `extract-odd-even-pages` | Extract Odd or Even Pages | `/extract-odd-even-pages` | `modules/pdf-tools` | Local only | Yes | Available | Page-order unit tests, e2e × 2 |
| `interleave-pdf` | Merge Front and Back Scans | `/interleave-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Page-order unit tests, e2e × 2 |
| `watermark-pdf` | Add Watermark to PDF | `/watermark-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Stamp unit tests (rotated pages, Bates, font refusal, fit), e2e × 2 |
| `pdf-header-footer` | Add Header and Footer to PDF | `/pdf-header-footer` | `modules/pdf-tools` | Local only | Yes | Available | Stamp unit tests (rotated pages, Bates, font refusal, fit), e2e × 2 |
| `add-date-to-pdf` | Add Date to PDF | `/add-date-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Stamp unit tests (rotated pages, Bates, font refusal, fit), e2e × 2 |
| `bates-numbering` | Bates Numbering for PDF | `/bates-numbering` | `modules/pdf-tools` | Local only | Yes | Available | Stamp unit tests (rotated pages, Bates, font refusal, fit), e2e × 2 |
| `n-up-pdf` | Several Pages per Sheet (N-up) | `/n-up-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Layout unit tests, e2e × 2 |
| `pdf-booklet` | Make PDF Booklet | `/pdf-booklet` | `modules/pdf-tools` | Local only | Yes | Available | Layout unit tests, e2e × 2 |
| `resize-pdf` | Resize PDF Pages | `/resize-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Layout unit tests, e2e × 2 |
| `pdf-margins` | Add Margins to PDF | `/pdf-margins` | `modules/pdf-tools` | Local only | Yes | Available | Layout unit tests, e2e × 2 |
| `crop-pdf` | Crop PDF | `/crop-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Layout unit tests, e2e × 2 |
| `inspect-pdf` | PDF Inspector | `/inspect-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Inspection unit tests, e2e × 2 |
| `pdf-page-counter` | PDF Page Counter | `/pdf-page-counter` | `modules/pdf-tools` | Local only | Yes | Available | Inspection unit tests, e2e × 2 (preset of `inspect-pdf`) |
| `pdf-page-size` | PDF Page Size Checker | `/pdf-page-size` | `modules/pdf-tools` | Local only | Yes | Available | Inspection unit tests, e2e × 2 (preset of `inspect-pdf`) |
| `pdf-version-checker` | PDF Version Checker | `/pdf-version-checker` | `modules/pdf-tools` | Local only | Yes | Available | Inspection unit tests, e2e × 2 (preset of `inspect-pdf`) |
| `pdf-fonts` | PDF Font Checker | `/pdf-fonts` | `modules/pdf-tools` | Local only | Yes | Available | Inspection unit tests, e2e × 2 (preset of `inspect-pdf`) |
| `pdf-attachments` | PDF Attachment Extractor | `/pdf-attachments` | `modules/pdf-tools` | Local only | Yes | Available | Inspection unit tests, e2e × 2 (preset of `inspect-pdf`) |
| `pdf-color-check` | PDF Colour Space Checker | `/pdf-color-check` | `modules/pdf-tools` | Local only | Yes | Available | Inspection unit tests, e2e × 2 (preset of `inspect-pdf`) |
| `pdf-size-analyzer` | PDF Size Analyser | `/pdf-size-analyzer` | `modules/pdf-tools` | Local only | Yes | Available | Inspection unit tests, e2e × 2 (preset of `inspect-pdf`) |
| `pdf-to-text` | PDF to Text | `/pdf-to-text` | `modules/pdf-tools` | Local only | Yes | Available | e2e × 2 (text read back) |
| `pdf-word-counter` | PDF Word Counter | `/pdf-word-counter` | `modules/pdf-tools` | Local only | Yes | Available | e2e × 2 (text read back) |
| `pdf-to-html` | PDF to HTML | `/pdf-to-html` | `modules/pdf-tools` | Local only | Yes | Available | e2e × 2 (text read back) |
| `flatten-pdf` | Flatten PDF Form | `/flatten-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Flatten unit test, e2e × 2 |
| `extract-pdf-images` | Extract Images from PDF | `/extract-pdf-images` | `modules/pdf-tools` | Local only | Yes | Available | Extraction unit test, e2e × 2 |
| `pdf-viewer` | PDF Viewer | `/pdf-viewer` | `modules/pdf-tools` | Local only | Yes | Available | e2e × 2 (search highlights) |
| `remove-pdf-metadata` | Remove PDF Metadata | `/remove-pdf-metadata` | `modules/pdf-tools` | Local only | Yes | Available | Shares the metadata tool's tests; page load and axe e2e × 2 (preset of `pdf-metadata`) |
| `json-formatter` | JSON Formatter and Validator | `/json-formatter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `json-minifier` | JSON Minifier | `/json-minifier` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `json-formatter`) |
| `json-to-yaml` | JSON to YAML | `/json-to-yaml` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `json-to-typescript` | JSON to TypeScript | `/json-to-typescript` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `xml-formatter` | XML Formatter | `/xml-formatter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `base64` | Base64 Encoder and Decoder | `/base64` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `base64-encode` | Base64 Encode | `/base64-encode` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `base64`) |
| `base64-decode` | Base64 Decode | `/base64-decode` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `base64`) |
| `url-encoder` | URL Encoder and Decoder | `/url-encoder` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `url-decode` | URL Decode | `/url-decode` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `url-encoder`) |
| `html-entities` | HTML Entity Encoder and Decoder | `/html-entities` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `jwt-decoder` | JWT Decoder | `/jwt-decoder` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `uuid-generator` | UUID Generator | `/uuid-generator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `timestamp-converter` | Unix Timestamp Converter | `/timestamp-converter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `number-base-converter` | Number Base Converter | `/number-base-converter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `url-parser` | URL Parser | `/url-parser` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `csv-to-json` | CSV to JSON | `/csv-to-json` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `json-to-csv` | JSON to CSV | `/json-to-csv` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `csv-delimiter-converter` | CSV Separator Converter | `/csv-delimiter-converter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `csv-to-markdown` | CSV to Markdown Table | `/csv-to-markdown` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `csv-to-html-table` | CSV to HTML Table | `/csv-to-html-table` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `case-converter` | Case Converter | `/case-converter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `slug-generator` | Slug Generator | `/slug-generator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `sort-lines` | Sort Lines | `/sort-lines` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `remove-duplicate-lines` | Remove Duplicate Lines | `/remove-duplicate-lines` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `find-and-replace` | Find and Replace | `/find-and-replace` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `text-reverser` | Reverse Text | `/text-reverser` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `line-numbers` | Add or Remove Line Numbers | `/line-numbers` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `unicode-inspector` | Unicode Character Inspector | `/unicode-inspector` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `lorem-ipsum-generator` | Lorem Ipsum Generator | `/lorem-ipsum-generator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `hash-generator` | Hash Generator | `/hash-generator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `file-checksum` | File Checksum Checker | `/file-checksum` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `hmac-generator` | HMAC Generator | `/hmac-generator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `password-strength-checker` | Password Strength Checker | `/password-strength-checker` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `random-token-generator` | Random Token Generator | `/random-token-generator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `color-converter` | Colour Converter and Contrast Checker | `/color-converter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `roman-numeral-converter` | Roman Numeral Converter | `/roman-numeral-converter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `number-to-words` | Number to Words | `/number-to-words` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `random-number-generator` | Random Number Generator | `/random-number-generator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `json-escape` | JSON Escape and Unescape | `/json-escape` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `text-to-hex` | Text to Hex Converter | `/text-to-hex` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `hex-to-text` | Hex to Text | `/hex-to-text` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `text-to-hex`) |
| `text-to-binary` | Text to Binary Converter | `/text-to-binary` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `binary-to-text` | Binary to Text | `/binary-to-text` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `text-to-binary`) |
| `cron-explainer` | Cron Expression Explainer | `/cron-explainer` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `chmod-calculator` | Chmod Calculator | `/chmod-calculator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `css-minifier` | CSS Minifier and Formatter | `/css-minifier` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `css-formatter` | CSS Formatter | `/css-formatter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `css-minifier`) |
| `json-to-xml` | JSON to XML | `/json-to-xml` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `http-status-codes` | HTTP Status Codes | `/http-status-codes` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `mime-type-lookup` | MIME Type Lookup | `/mime-type-lookup` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `morse-code` | Morse Code Translator | `/morse-code` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `caesar-cipher` | Caesar Cipher and ROT13 | `/caesar-cipher` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `rot13` | ROT13 | `/rot13` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `caesar-cipher`) |
| `word-frequency` | Word Frequency Counter | `/word-frequency` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `remove-line-breaks` | Remove Line Breaks | `/remove-line-breaks` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `add-prefix-suffix` | Add Prefix and Suffix to Lines | `/add-prefix-suffix` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `join-lines` | Join Lines | `/join-lines` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `split-text` | Split Text into Lines | `/split-text` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `word-wrap` | Word Wrap | `/word-wrap` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `extract-from-text` | Extract Emails, Links and Numbers | `/extract-from-text` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `extract-emails` | Email Extractor | `/extract-emails` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `extract-from-text`) |
| `extract-urls` | URL Extractor | `/extract-urls` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe (preset of `extract-from-text`) |
| `strip-html-tags` | Strip HTML Tags | `/strip-html-tags` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `fancy-text` | Fancy Text Generator | `/fancy-text` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `upside-down-text` | Upside Down Text | `/upside-down-text` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `text-repeater` | Text Repeater | `/text-repeater` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `random-line-picker` | Random Picker | `/random-line-picker` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `iban-validator` | IBAN Checker | `/iban-validator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `gstin-validator` | GSTIN Checker | `/gstin-validator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `isbn-validator` | ISBN Checker and Converter | `/isbn-validator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `bmi-calculator` | BMI Calculator | `/bmi-calculator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `tip-calculator` | Tip and Bill Splitter | `/tip-calculator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `discount-calculator` | Discount Calculator | `/discount-calculator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `gst-calculator` | GST and VAT Calculator | `/gst-calculator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `statistics-calculator` | Average and Statistics Calculator | `/statistics-calculator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `aspect-ratio-calculator` | Aspect Ratio Calculator | `/aspect-ratio-calculator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `data-size-converter` | Data Size Converter | `/data-size-converter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `time-zone-converter` | Time Zone Converter | `/time-zone-converter` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `day-of-week-calculator` | Day of the Week Finder | `/day-of-week-calculator` | `modules/dev-tools` | Local only | Yes | Available | Engine unit tests, runs on its example (unit and e2e × 2), axe |
| `government-standards` | Official Photo and Document Requirements | `/government-standards` | `modules/gov-center` | Local only | Yes | Available | Registry unit tests (sourced, consistent), 1 e2e × 2 |
| `passport-photo` | Passport and Application Photo Maker | `/passport-photo` | `modules/gov-center` | Local only | Yes | Available | Crop, sheet and validation unit tests, 4 e2e × 2 (India 413 × 531 at 300 DPI plus sheet; US 602 × 602 with head guides and dark-background warning; UK check-only; custom pixels and KB range) |
| `signature-resizer` | Signature Resizer for Forms | `/signature-resizer` | `modules/gov-center` | Local only | Yes | Available | Ink-detection unit tests, 1 e2e × 2 (exact size, KB range, white corners) |
| `document-checker` | Upload Requirement Checker | `/document-checker` | `modules/gov-center` | Local only | Yes | Available | Validation unit tests, 1 e2e × 2 (type, size, PDF pages) |
| `job-search` | Job Search and Application Tracker | `/careers` | `apps/web` UI on `modules/career-kit` logic | Local only | Yes | Available | 21 unit; 5 e2e × 2, plus 3 storage e2e × 2 |
| `emi-calculator` | EMI and Loan Repayment Calculator | `/emi-calculator` | `modules/finance-tools` | Local only | Yes | Available | Schedule-to-zero/prepayment and currency precision unit checks; five numeric locales, CSV and safe format-switch browser checks |
| `interest-calculator` | Compound and Simple Interest Calculator | `/interest-calculator` | `modules/finance-tools` | Local only | Yes | Available | Annuity-formula unit tests, 1 e2e × 2 |
| `savings-planner` | Savings Goal Planner | `/savings-planner` | `modules/finance-tools` | Local only | Yes | Available | Deposit/months agreement unit tests; axe e2e |
| `bill-splitter` | Bill Splitter | `/bill-splitter` | `modules/finance-tools` | Local only | Yes | Available | Minor-unit allocation, locale input and versioned/legacy group unit and saved-output browser checks |
| `wage-calculator` | Salary, Hourly Wage and Overtime Calculator | `/wage-calculator` | `modules/finance-tools` | Local only | Yes | Available | Unit tests, 1 e2e × 2 |
| `budget-planner` | Monthly Budget Planner | `/budget-planner` | `modules/finance-tools` | Local only | Yes | Available | Totals and invalid-amount unit tests, 1 e2e × 2 (not saved unless asked) |
| `gpa-calculator` | GPA and CGPA Calculator | `/gpa-calculator` | `modules/student-tools` | Local only | Yes | Available | Unit tests, 1 e2e × 2 (editable scale changes the result) |
| `grade-calculator` | Grade Calculator | `/grade-calculator` | `modules/student-tools` | Local only | Yes | Available | Unit tests, 1 e2e × 2 |
| `attendance-calculator` | Attendance Calculator | `/attendance-calculator` | `modules/student-tools` | Local only | Yes | Available | Unit tests, 1 e2e × 2 |
| `pomodoro-timer` | Pomodoro Focus Timer | `/pomodoro-timer` | `modules/student-tools` | Local only | Yes | Available | Phase-sequence unit tests, 1 e2e × 2 (a 6-second session completes) |
| `flashcards` | Flashcards | `/flashcards` | `modules/student-tools` | Local only | Yes | Available | Leitner and import unit tests, 1 e2e × 2 |
| `citation-generator` | Citation Generator (APA and MLA) | `/citation-generator` | `modules/student-tools` | Local only | Yes | Available | APA 7 and MLA 9 unit tests per source type, 1 e2e × 2 |
| `student-resources` | Scholarships and Free Student Resources | `/student-resources` | `modules/student-tools` | Local only | Yes | Available | 1 e2e × 2 (filters, official links, check dates) |
| `newcomer-canada` | Newcomer Hub: Canada | `/newcomer-canada` | `modules/newcomer-hub` | Local only | Yes | Available | Directory and link unit tests, 1 e2e × 2 (province filter, https links, Job Bank link) |
| `newcomer-uk`, `newcomer-australia` | Newcomer Hub: United Kingdom, Australia | `/newcomer-uk`, `/newcomer-australia` | `modules/newcomer-hub` | Local only (links to official sites) | Yes | Available | Country-guide unit tests (4); e2e × 2: filters, remembered region, https links, axe |
| `settlement-planner` | Canada Settlement Checklist | `/settlement-planner` | `modules/newcomer-hub` | Local only | Yes | Available | Progress unit test, 1 e2e × 2 (student steps, opt-in saving) |
| `work-hours-tracker` | Student Work Hours Tracker (Canada) | `/work-hours-tracker` | `modules/newcomer-hub` | Local only | Yes | Available | Week, break and CSV unit tests, 1 e2e × 2 |
| `scam-awareness` | Scam Awareness for Newcomers | `/scam-awareness` | `modules/newcomer-hub` | Local only | Yes | Available | Advice unit test, 1 e2e × 2 |
| `learning-academy` | Learning Academy | `/learn` | `modules/learning-academy` | Local only | Yes | Available | Course, exercise, progress and completion unit tests, 5 e2e × 2 |
| `free-learning-resources` | Free Learning Resources | `/learning-resources` | `modules/learning-academy` | Local only | Yes | Available | Resource sourcing unit test, 1 e2e × 2 |
| `techvisual` | TechVisual Labs | `/techvisual` | `modules/techvisual` | Local only | Yes | Available | Simulation unit tests, 3 e2e × 2 |
| `design-studio` | Design Studio | `/design-studio` | `modules/studios` | Local only | Yes | Available | Model, snapping, history, SVG, template and text-fit/collision unit tests; saved-output and handoff browser checks |
| `photo-studio` | Photo Studio | `/photo-studio` | `modules/studios` | Local only | Yes | Available | Pixel/selection/geometry unit tests; Quick Edit text/crop/undo, original bytes and Design handoff browser checks |
| `collage-maker` | Collage Maker | `/collage-maker` | `modules/studios` | Local only | Yes | Available | Layout unit tests, 1 e2e × 2 |
| `asset-library` | Asset Library | `/asset-library` | `modules/studios` | Local only (opt-in saving) | Yes | Available | 1 e2e × 2 (opt-in saving and deletion) |
| `audio-studio` | Audio & Podcast Studio | `/audio-studio` | `modules/media` | Local only | Yes | Available | Engine, clip model, mixer and Ogg unit tests, 4 e2e × 2 (fake microphone) |
| `audio-converter` | Audio Converter | `/audio-converter` | `modules/media` | Local only | Yes | Available | Engine unit tests, 1 e2e × 2 (WAV and Opus outputs decoded) |
| `voice-recorder` | Voice Recorder | `/voice-recorder` | `modules/media` | Local only (recording only after Start) | Yes | Available | 1 e2e × 2 (fake microphone) |
| `screen-recorder` | Screen Recorder | `/screen-recorder` | `modules/media` | Local only (recording only after Start) | Yes | Available | 1 e2e × 2 (fake camera; screen capture not automatable headless) |
| `video-studio` | Video Studio | `/video-studio` | `modules/video` | Local only (opt-in recovery copy of edits) | Yes | Available | Project model, timing, captions, chroma key and GIF unit tests, 1 e2e × 2 (import, split, text, undo, captions, WebM export probed, project file) |
| `video-tools` | Video Quick Tools (+ 14 presets: trim, split, merge, compress, crop, resize, rotate, mute, MOV→MP4, MP4→WebM, WebM→MP4, extract audio, frames, GIF) | `/video-tools`, `/trim-video` … | `modules/video` | Local only | Yes | Available | 5 e2e × 2: each output probed with mediabunny in Node (format, size, length, codecs), GIF decoded, WAV decoded, ZIP entries counted |
| `code-playground` | Code Playground (JavaScript) | `/code-playground` | `modules/techvisual` | Local only (sandboxed) | Yes | Available | 1 e2e × 2 (isolation, timeout, errors) |
| `word-counter` | Word and Character Counter | `/word-counter` | `modules/everyday-tools` | Local only | Yes | Available | Grapheme and multi-script unit tests, 1 e2e × 2 |
| `text-cleaner` | Text Cleaner and Case Converter | `/text-cleaner` | `modules/everyday-tools` | Local only | Yes | Available | Unit tests, 1 e2e × 2 |
| `text-compare` | Text Compare (Diff) | `/text-compare` | `modules/everyday-tools` | Local only | Yes | Available | Unit tests incl. size limit, 1 e2e × 2 |
| `date-calculator` | Age and Date Calculator | `/date-calculator` | `modules/everyday-tools` | Local only | Yes | Available | Leap-day and month-end unit tests, 1 e2e × 2 |
| `percentage-calculator` | Percentage Calculator | `/percentage-calculator` | `modules/everyday-tools` | Local only | Yes | Available | Unit tests, 1 e2e × 2 |
| `unit-converter` | Unit Converter | `/unit-converter` | `modules/everyday-tools` | Local only | Yes | Available | Exact-definition unit tests, 1 e2e × 2 |
| `password-generator` | Secure Password Generator | `/password-generator` | `modules/everyday-tools` | Local only | Yes | Available | Bias and coverage unit tests, 1 e2e × 2 |

All 19 PDF pages get an axe check with no file chosen, and the metadata, merge and redaction pages are checked again with a file loaded. A digitally signed PDF is tested to show its warning. All image-tool pages also get an axe check with no file chosen (one e2e per device covering all 16 pages).

"Offline: Yes" means the tool works without a network connection after the site has been visited once: the service worker (D-068) caches every page and tool. Tested end to end in `tests/e2e/specs/offline.spec.ts`.

Every tool page shows numbered "How to use" steps from `apps/web/src/lib/howto.ts`; add steps there when adding a tool.

All 20 Phase 6 pages get an axe check (one e2e per device).

## Known limitations
From Phase 6 on, limitations are kept only in code and shown on each tool page (D-049). For earlier tools they are copied from the `knownLimitations` arrays in code, which the tool pages display. Keep the two in step.

**Invoice Generator**
- Does arithmetic only. It doesn't know which taxes apply to you, or the legal invoice requirements in your country: enter your own rates and check local rules.
- Direct PDF downloads are picture pages without selectable text or document accessibility. Browser Print / Save as PDF remains available, but copied Telugu/Hindi/Arabic text can be corrupted; standalone HTML preserves Unicode text. See INVOICE_MULTILINGUAL_OUTPUT.md.
- Business details are remembered only if you turn on "Remember my business details on this device".

**Markdown Editor**
- Raw HTML in the Markdown is shown as text, not rendered. This is a deliberate safety choice.
- Drafts are kept only if you turn on "Keep draft in this browser". Browser storage can be cleared by the browser.
- PDF output uses your browser's print dialog.

**Regex Tester**
- Uses your browser's JavaScript regex engine. PCRE, Python and Java syntax differ in places (for example possessive quantifiers and inline flags).
- Shows at most 5,000 matches and accepts up to 1,000,000 characters of test text.

**Scientific Calculator Pro**
- Uses 64-bit floating point: results are shown to 12 significant digits, and integers above 2^53 are approximate.
- Factorials above 170! exceed the largest representable number.

**Job Search and Application Tracker**
- Live job listings are not available yet: only fictional samples, off by default.
- The resume, drafts and tracker are kept only for this tab unless you tick "Remember my resume and tracker on this device".
- Match scores are keyword-based estimates, not an employer's ATS score.

**Image Converter and its eight shortcut pages**
- Converting re-encodes the image: JPG, WebP and AVIF output loses a little quality (adjustable). PNG, BMP and TIFF output is lossless.
- Colour profiles are converted to standard sRGB. Wide-gamut photos may look slightly less saturated.
- Animated GIF, WebP and PNG: only the first frame is converted.
- Metadata (EXIF, location, camera details) is not copied to the converted file. The DPI is kept unless you turn that off.
- HEIC and HEIF use a decoder downloaded the first time you open such a file (about 1.5 MB, from this site). AVIF output needs a browser that can encode AVIF.
- The HEIC decoder is libheif (LGPL-3.0), served unmodified; its licence and source are listed in licenses/THIRD_PARTY_NOTICES.txt on this site.
- Up to 100 files at a time, 200 MB and 100 megapixels per image.

**Image Compressor**
- Preserve quality performs lossless JPG/PNG/WebP cleanup. Other formats stay unchanged; explicit re-encoding can trade quality or dimensions for size. The size-limit link opens the existing target-size tool with selected files.
- PNG is lossless: the quality setting doesn't apply. Choose WebP or JPG output, or a smaller size, for big savings.
- Lossless cleanup keeps colour profiles and orientation. Unsupported originals retain their metadata; re-encoded copies may lose metadata and quality.
- If a result isn't smaller than the original, the original is kept and you are told so.

**Image Resizer**
- Images are not enlarged unless you allow it; enlarged photos look soft because no detail is added.
- Output sides are limited to 16,384 pixels, the most browsers can create.
- Re-encodes the image. Metadata is not copied; the DPI is kept unless you turn that off.

**Image Cropper**
- One image at a time.
- Re-encodes the image. Metadata is not copied; the DPI is kept unless you turn that off.

**Rotate and Flip Images**
- Photos are shown upright using their orientation data first; rotations apply on top of that.
- Re-encodes the image (JPG at quality 92 by default), so it is not a lossless JPEG rotation.

**Image Metadata Viewer and Remover**
- HEIC, HEIF, AVIF, TIFF and BMP can't be cleaned without re-encoding, so they are re-saved as JPG (or PNG if transparent).
- Every cleaned file is checked again before it is offered; if anything personal remains, it is not offered.
- Shows common EXIF fields only (camera, dates, location, owner, software). XMP and IPTC blocks are detected and removed but not listed field by field.
- SVG files are not changed.

**Image Dimensions and DPI Checker**
- DPI can be changed in JPG, PNG, BMP and TIFF files. WebP, HEIC, AVIF and GIF don't store a DPI value this tool can change.
- Changing the DPI changes only the printed size; it adds no detail.

**File Inspector**
- Recognises common image, document, archive, audio and video formats by their signature; other files show as unknown.
- ZIP contents are listed without extracting anything. Other archive types are identified but not listed.
- Files up to 200 MB.

**Government Application Center**
- Only requirements from official pages are built in (US passport printed and online, UK digital passport photo, Indian passport printed photo), each with its source and check date. Exam requirements are entered by the user from their notice.
- The photo tool only crops and resizes; it never edits faces or backgrounds. UK digital and US online photos are only checked.
- Only the file is checked; pose, expression, glasses and recency are for the user. The background check is an estimate.
- Print sheets are exact only at 100% scale.

**PDF tools** (each page lists its own; the main ones):
- Any change invalidates a digital signature; signed files get a warning.
- Password-protected PDFs can be used after entering their password; results are saved without it unless Protect PDF is used.
- Merge, split and organise don't carry over bookmarks or form fields.
- "Pages as pictures" and "Fit a size limit" compression, and all pages of a redaction export, lose selectable text, links and form fields.
- Redaction finds only text stored as text; scanned words must be boxed by hand. The output is rebuilt from images. The saved file is checked for text layers and black marks. Review all pages manually.
- Unlocking needs the password; the title and author are not kept (library limitation).
- Text to PDF covers Western European languages only; other scripts are refused with a list of the characters.
- Up to 200 MB and 2,000 pages per PDF.

Other behaviour worth knowing that is not in the limitation lists:
- Regex patterns that run longer than 1.5 seconds are stopped.
- Invoice logos must be PNG, JPEG or WebP up to 1 MB. SVG is refused.
- Remote images in Markdown stay blocked until the user allows them.
- Image tools flag unreadable, damaged and over-limit files as soon as they are added, and number outputs that would otherwise share a name.
- Re-encoded files may carry the standard sRGB colour profile the browser writes; it describes colours only.

| `word-to-pdf` | Word to PDF | `/word-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | Reader and typesetter unit tests; 3 e2e × 2 (page count, text read back, refused files, home page hand-off); pages compared by eye with LibreOffice |
| `file-to-pdf` | File to PDF | `/file-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `file-to-pdf.test.ts` and `file-to-pdf.spec.ts` × 2 (text, links and bookmarks read back, refused files) |
| `epub-to-pdf` | EPUB to PDF | `/epub-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `file-to-pdf.test.ts` and `file-to-pdf.spec.ts` × 2 (text, links and bookmarks read back, refused files) |
| `html-to-pdf` | HTML to PDF | `/html-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `file-to-pdf.test.ts` and `file-to-pdf.spec.ts` × 2 (text, links and bookmarks read back, refused files) |
| `markdown-to-pdf` | Markdown to PDF | `/markdown-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `file-to-pdf.test.ts` and `file-to-pdf.spec.ts` × 2 (text, links and bookmarks read back, refused files) |
| `odt-to-pdf` | ODT to PDF | `/odt-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `file-to-pdf.test.ts` and `file-to-pdf.spec.ts` × 2 (text, links and bookmarks read back, refused files) |
| `rtf-to-pdf` | RTF to PDF | `/rtf-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `file-to-pdf.test.ts` and `file-to-pdf.spec.ts` × 2 (text, links and bookmarks read back, refused files) |
| `excel-to-pdf` | Excel to PDF | `/excel-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `file-to-pdf.test.ts` and `file-to-pdf.spec.ts` × 2 (text, links and bookmarks read back, refused files) |
| `cbz-to-pdf` | CBZ to PDF | `/cbz-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `file-to-pdf.test.ts` and `file-to-pdf.spec.ts` × 2 (text, links and bookmarks read back, refused files) |
| `ad-metrics-calculator` | Ad Metrics Calculator | `/ad-metrics-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `ascii-table` | ASCII Table | `/ascii-table` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `base32` | Base32 Encoder and Decoder | `/base32` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `break-even-calculator` | Break-Even Calculator | `/break-even-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `cagr-calculator` | CAGR and ROI Calculator | `/cagr-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `calorie-calculator` | Calorie Needs Calculator | `/calorie-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `certificate-decoder` | SSL Certificate Decoder | `/certificate-decoder` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `char-code-converter` | Character Code Converter | `/char-code-converter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `color-palette-generator` | Colour Palette Generator | `/color-palette-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `css-border-radius-generator` | CSS Border Radius Generator | `/css-border-radius-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `css-button-generator` | CSS Button Generator | `/css-button-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `css-glass-generator` | CSS Glass Effect Generator | `/css-glass-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `css-gradient-generator` | CSS Gradient Generator | `/css-gradient-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `css-grid-generator` | CSS Grid Generator | `/css-grid-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `css-shadow-generator` | CSS Box Shadow Generator | `/css-shadow-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `css-text-shadow-generator` | CSS Text Shadow Generator | `/css-text-shadow-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `csv-columns` | CSV Column Picker | `/csv-columns` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `csv-filter` | Filter CSV Rows | `/csv-filter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `csv-remove-duplicates` | Remove Duplicate CSV Rows | `/csv-remove-duplicates` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `csv-sort` | Sort CSV by Column | `/csv-sort` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `csv-summary` | CSV Column Summary | `/csv-summary` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `csv-to-sql` | CSV to SQL INSERT | `/csv-to-sql` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `csv-to-tsv` | CSV to TSV | `/csv-to-tsv` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `csv-transpose` | Transpose CSV | `/csv-transpose` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `curl-converter` | cURL Converter | `/curl-converter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `dice-roller` | Dice Roller and Coin Flip | `/dice-roller` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `electricity-cost-calculator` | Electricity Cost Calculator | `/electricity-cost-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `env-to-json` | .env to JSON | `/env-to-json` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `fd-calculator` | FD Calculator | `/fd-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `filter-lines` | Filter Lines | `/filter-lines` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `fraction-calculator` | Fraction Calculator | `/fraction-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `freelance-rate-calculator` | Freelance Rate Calculator | `/freelance-rate-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `fuel-cost-calculator` | Fuel Cost Calculator | `/fuel-cost-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `gcd-lcm-calculator` | GCD and LCM Calculator | `/gcd-lcm-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `gitignore-generator` | .gitignore Generator | `/gitignore-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `gold-price-calculator` | Gold Price Calculator | `/gold-price-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `hash-identifier` | Hash Identifier | `/hash-identifier` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `html-table-to-csv` | HTML Table to CSV | `/html-table-to-csv` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `html-to-markdown` | HTML to Markdown | `/html-to-markdown` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `inflation-calculator` | Inflation Calculator | `/inflation-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `ip-range-to-cidr` | IP Range to CIDR | `/ip-range-to-cidr` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `ipv6-calculator` | IPv6 Calculator | `/ipv6-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `json-diff` | JSON Compare | `/json-diff` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `json-flatten` | JSON Flatten and Unflatten | `/json-flatten` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `json-lines` | JSON Lines Converter | `/json-lines` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `json-query` | JSON Path Query | `/json-query` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `json-schema-generator` | JSON Schema Generator | `/json-schema-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `json-to-sql` | JSON to SQL | `/json-to-sql` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `jwt-generator` | JWT Generator | `/jwt-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `key-pair-generator` | Key Pair Generator | `/key-pair-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `land-area-converter` | Land Area Converter | `/land-area-converter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `list-compare` | Compare Two Lists | `/list-compare` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `markdown-table-to-csv` | Markdown Table to CSV | `/markdown-table-to-csv` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `mock-data-generator` | Test Data Generator | `/mock-data-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `nanoid-generator` | Nano ID Generator | `/nanoid-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `nato-alphabet` | NATO Phonetic Alphabet | `/nato-alphabet` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `number-formatter` | Number Formatter | `/number-formatter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `ppf-calculator` | PPF Calculator | `/ppf-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `prime-factorization` | Prime Factorisation | `/prime-factorization` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `profit-margin-calculator` | Profit Margin Calculator | `/profit-margin-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `punycode-converter` | Punycode Converter | `/punycode-converter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `quadratic-solver` | Quadratic Equation Solver | `/quadratic-solver` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `query-string-converter` | Query String to JSON | `/query-string-converter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `ratio-calculator` | Ratio Calculator | `/ratio-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `rd-calculator` | RD Calculator | `/rd-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `readability-checker` | Readability Checker | `/readability-checker` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `remove-accents` | Remove Accents | `/remove-accents` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `remove-invisible-characters` | Remove Invisible Characters | `/remove-invisible-characters` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `remove-punctuation` | Remove Punctuation | `/remove-punctuation` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `semver-sorter` | Semantic Version Sorter | `/semver-sorter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `sip-calculator` | SIP Calculator | `/sip-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `smart-quotes` | Smart Quotes Converter | `/smart-quotes` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `speed-distance-time` | Speed, Distance and Time | `/speed-distance-time` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `sql-formatter` | SQL Formatter | `/sql-formatter` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `string-escaper` | String Escaper | `/string-escaper` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `subnet-calculator` | IP Subnet Calculator | `/subnet-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `svg-optimizer` | SVG Optimizer | `/svg-optimizer` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `text-encryptor` | Text Locker | `/text-encryptor` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `time-duration-calculator` | Time Duration Calculator | `/time-duration-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `tsv-to-csv` | TSV to CSV | `/tsv-to-csv` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `ulid-generator` | ULID Generator | `/ulid-generator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `unicode-escape` | Unicode Escape and Unescape | `/unicode-escape` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `unit-price-calculator` | Unit Price Calculator | `/unit-price-calculator` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `url-cleaner` | Link Cleaner | `/url-cleaner` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `url-defang` | URL Defanger | `/url-defang` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `utm-builder` | UTM Link Builder | `/utm-builder` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `xml-to-json` | XML to JSON | `/xml-to-json` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `yaml-to-json` | YAML to JSON | `/yaml-to-json` | `modules/dev-tools` | Local only | Yes | Available | `modules/dev-tools/test` and `new-tools-1.spec.ts` × 2 |
| `calendar-event-generator` | Calendar Event Generator | `/calendar-event-generator` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `contact-qr-code` | Contact QR Code | `/contact-qr-code` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `countdown-timer` | Countdown Timer | `/countdown-timer` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `qr-code-generator` | QR Code Generator | `/qr-code-generator` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `qr-code-scanner` | QR Code Scanner | `/qr-code-scanner` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `stopwatch` | Stopwatch | `/stopwatch` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `typing-speed-test` | Typing Speed Test | `/typing-speed-test` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `upi-qr-code` | UPI Payment QR Code | `/upi-qr-code` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `wifi-qr-code` | Wi-Fi QR Code | `/wifi-qr-code` | `modules/everyday-tools` | Local only | Yes | Available | `modules/everyday-tools/test` and `new-tools-3.spec.ts` × 2 |
| `biodata-maker` | Marriage Biodata Maker | `/biodata-maker` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `certificate-maker` | Bulk Certificate Maker | `/certificate-maker` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `create-zip` | Create ZIP | `/create-zip` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `credit-note-generator` | Credit Note Generator | `/credit-note-generator` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `exam-seating-plan` | Exam Seating Plan | `/exam-seating-plan` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `extract-zip` | Extract ZIP | `/extract-zip` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `file-locker` | File Locker | `/file-locker` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `id-card-maker` | Bulk ID Card Maker | `/id-card-maker` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `invitation-maker` | Invitation Card Maker | `/invitation-maker` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `letter-writer` | Letter Writer | `/letter-writer` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `medicine-schedule` | Medicine Schedule | `/medicine-schedule` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `purchase-order-generator` | Purchase Order Generator | `/purchase-order-generator` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `quotation-generator` | Quotation Generator | `/quotation-generator` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `receipt-generator` | Receipt Generator | `/receipt-generator` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `rent-receipt-generator` | Rent Receipt Generator | `/rent-receipt-generator` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `rental-agreement-generator` | Rental Agreement Draft | `/rental-agreement-generator` | `modules/file-center` | Local only | Yes | Available | `modules/file-center/test` and `new-tools-2`, `-3`, `-4.spec.ts` × 2 |
| `add-logo-to-image` | Add Logo to Images | `/add-logo-to-image` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `batch-file-renamer` | Batch File Renamer | `/batch-file-renamer` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-100kb` | Compress Image to 100 KB | `/compress-image-to-100kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-10kb` | Compress Image to 10 KB | `/compress-image-to-10kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-150kb` | Compress Image to 150 KB | `/compress-image-to-150kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-200kb` | Compress Image to 200 KB | `/compress-image-to-200kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-300kb` | Compress Image to 300 KB | `/compress-image-to-300kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-30kb` | Compress Image to 30 KB | `/compress-image-to-30kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-40kb` | Compress Image to 40 KB | `/compress-image-to-40kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-500kb` | Compress Image to 500 KB | `/compress-image-to-500kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `compress-image-to-50kb` | Compress Image to 50 KB | `/compress-image-to-50kb` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `image-to-ascii` | Image to ASCII Art | `/image-to-ascii` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `meme-maker` | Meme Maker | `/meme-maker` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `photo-filters` | Photo Filters | `/photo-filters` | `modules/image-tools` | Local only | Yes | Available | `modules/image-tools/test` and `new-tools-3.spec.ts` × 2 |
| `metronome` | Metronome | `/metronome` | `modules/media` | Local only | Yes | Available | `modules/media/test` and `new-tools-3.spec.ts` × 2 |
| `noise-generator` | White, Pink and Brown Noise | `/noise-generator` | `modules/media` | Local only | Yes | Available | `modules/media/test` and `new-tools-3.spec.ts` × 2 |
| `tone-generator` | Tone Generator | `/tone-generator` | `modules/media` | Local only | Yes | Available | `modules/media/test` and `new-tools-3.spec.ts` × 2 |
| `annotate-pdf` | Annotate PDF | `/annotate-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `pptx.test.ts`, `forms.test.ts` and `new-tools-4.spec.ts` × 2 |
| `change-pdf-password` | Change PDF Password | `/change-pdf-password` | `modules/pdf-tools` | Local only | Yes | Available | `pptx.test.ts`, `forms.test.ts` and `new-tools-4.spec.ts` × 2 |
| `chat-to-pdf` | WhatsApp Chat to PDF | `/chat-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `new-tools-2.spec.ts` × 2 |
| `compare-pdf` | Compare PDFs | `/compare-pdf` | `modules/pdf-tools` | Local only | Yes | Available | covered by its own browser tests |
| `delete-blank-pdf-pages` | Delete Blank PDF Pages | `/delete-blank-pdf-pages` | `modules/pdf-tools` | Local only | Yes | Available | `pptx.test.ts`, `forms.test.ts` and `new-tools-4.spec.ts` × 2 |
| `fill-pdf-form` | Fill PDF Form | `/fill-pdf-form` | `modules/pdf-tools` | Local only | Yes | Available | `pptx.test.ts`, `forms.test.ts` and `new-tools-4.spec.ts` × 2 |
| `powerpoint-to-pdf` | PowerPoint to PDF | `/powerpoint-to-pdf` | `modules/pdf-tools` | Local only | Yes | Available | `pptx.test.ts`, `forms.test.ts` and `new-tools-4.spec.ts` × 2 |
| `scan-document` | Scan Document | `/scan-document` | `modules/pdf-tools` | Local only | Yes | Available | covered by its own browser tests |
| `sign-pdf` | Sign PDF | `/sign-pdf` | `modules/pdf-tools` | Local only | Yes | Available | covered by its own browser tests |
| `barcode-generator` | Barcode Generator | `/barcode-generator` | `modules/everyday-tools` | Local only | Yes | Available | Check-digit and bar-pattern unit tests; 2 e2e × 2 (saved PNGs read by ZXing) |
| `mp3-converter` | MP3 Converter (shortcut to Audio Converter) | `/mp3-converter` | `modules/media` | Local only | Yes | Available | 2 e2e × 2 (codec, length, pitch and level of the saved MP3; studio and video sound) |
| `excel-converter` | Excel Converter (+ Excel to CSV, CSV to Excel) | `/excel-converter`, `/excel-to-csv`, `/csv-to-excel` | `modules/data-lab` | Local only | Yes | Available | Unit tests with a real workbook round trip; 3 e2e × 2 |
| `python-playground` | Python Playground | `/python-playground` | `modules/data-lab` | Local only | Yes, after the first run | Available | 2 e2e × 2 (input, errors, blocked network, Stop, output limit), 1 offline |
| `sql-playground` | SQL Playground | `/sql-playground` | `modules/data-lab` | Local only | Yes | Available | 2 e2e × 2 (queries, errors, CSV, saved database reopened, Stop) |

## Languages
Tool pages, names, descriptions and limitations are in English only. The site shell, home page and settings are also available in Telugu and Hindi (unreviewed drafts). Tool search matches English keywords.

### Creator Hub addition (2026-12-12)
The new local /creator-hub route adds one base tool to Create. 239 base tools and 71 shortcut entries make 310 available tool routes. See [Creator Hub](CREATOR_HUB.md) for the seven sections and storage limits.
