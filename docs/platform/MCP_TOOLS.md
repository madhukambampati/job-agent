# MCP tools

Generated from `apps/mcp-server/src/catalog.ts` by `bun scripts/tools-md.ts`; do not edit by hand. 207 tools.
Tools marked **writes** can create new files (never replacing one unless `overwrite` is true); the rest only read.

## Developer (46)

| Tool | Name | Arguments |
| --- | --- | --- |
| `json-formatter` (writes) | JSON Formatter and Validator | input, input_file, mode, indent, sort, output_file, overwrite |
| `json-to-yaml` (writes) | JSON to YAML | input, input_file, output_file, overwrite |
| `json-to-typescript` (writes) | JSON to TypeScript | input, input_file, root, output_file, overwrite |
| `xml-formatter` (writes) | XML Formatter | input, input_file, mode, output_file, overwrite |
| `base64` (writes) | Base64 Encoder and Decoder | input, input_file, mode, urlsafe, output_file, overwrite |
| `url-encoder` (writes) | URL Encoder and Decoder | input, input_file, mode, whole, output_file, overwrite |
| `html-entities` (writes) | HTML Entity Encoder and Decoder | input, input_file, mode, all, output_file, overwrite |
| `jwt-decoder` | JWT Decoder | input, input_file |
| `uuid-generator` (writes) | UUID Generator | version, count, upper, braces, output_file, overwrite |
| `timestamp-converter` | Unix Timestamp Converter | input, input_file |
| `number-base-converter` | Number Base Converter | input, input_file, from |
| `url-parser` | URL Parser | input, input_file |
| `json-escape` | JSON Escape and Unescape | input, input_file, mode |
| `text-to-hex` | Text to Hex Converter | input, input_file, mode, sep |
| `text-to-binary` | Text to Binary Converter | input, input_file, mode |
| `cron-explainer` | Cron Expression Explainer | input, input_file |
| `chmod-calculator` | Chmod Calculator | input, input_file |
| `css-minifier` (writes) | CSS Minifier and Formatter | input, input_file, mode, output_file, overwrite |
| `json-to-xml` (writes) | JSON to XML | input, input_file, root, output_file, overwrite |
| `http-status-codes` | HTTP Status Codes | input, input_file |
| `mime-type-lookup` | MIME Type Lookup | input, input_file |
| `morse-code` | Morse Code Translator | input, input_file, mode |
| `caesar-cipher` | Caesar Cipher and ROT13 | input, input_file, shift, mode |
| `json-schema-generator` (writes) | JSON Schema Generator | input, input_file, title, output_file, overwrite |
| `sql-formatter` (writes) | SQL Formatter | input, input_file, upper, output_file, overwrite |
| `base32` | Base32 Encoder and Decoder | input, input_file, mode, pad |
| `unicode-escape` | Unicode Escape and Unescape | input, input_file, mode, style, all |
| `punycode-converter` | Punycode Converter | input, input_file |
| `subnet-calculator` | IP Subnet Calculator | input, input_file |
| `semver-sorter` | Semantic Version Sorter | input, input_file, order |
| `query-string-converter` | Query String to JSON | input, input_file, mode |
| `env-to-json` | .env to JSON | input, input_file, mode |
| `ulid-generator` (writes) | ULID Generator | count, lower, output_file, overwrite |
| `nanoid-generator` (writes) | Nano ID Generator | size, count, alphabet, output_file, overwrite |
| `string-escaper` | String Escaper | input, input_file, lang |
| `char-code-converter` | Character Code Converter | input, input_file, mode, base |
| `html-to-markdown` (writes) | HTML to Markdown | input, input_file, output_file, overwrite |
| `curl-converter` | cURL Converter | input, input_file, to |
| `gitignore-generator` (writes) | .gitignore Generator | k, env, os, ed, output_file, overwrite |
| `ascii-table` | ASCII Table | none |
| `ip-range-to-cidr` | IP Range to CIDR | a, b |
| `ipv6-calculator` | IPv6 Calculator | input, input_file |
| `utm-builder` | UTM Link Builder | input, input_file, source, medium, campaign, term, content |
| `mock-data-generator` (writes) | Test Data Generator | c, f, output_file, overwrite |
| `svg-optimizer` (writes) | SVG Optimizer | input, input_file, p, output_file, overwrite |
| `markdown-to-html` | Markdown to HTML | input, input_file, standalone, title, output_file, overwrite |

## Data (21)

| Tool | Name | Arguments |
| --- | --- | --- |
| `csv-to-json` (writes) | CSV to JSON | input, input_file, delimiter, header, types, output_file, overwrite |
| `json-to-csv` (writes) | JSON to CSV | input, input_file, delimiter, safe, output_file, overwrite |
| `csv-delimiter-converter` (writes) | CSV Separator Converter | input, input_file, from, to, safe, output_file, overwrite |
| `csv-to-markdown` (writes) | CSV to Markdown Table | input, input_file, delimiter, align, output_file, overwrite |
| `csv-to-html-table` (writes) | CSV to HTML Table | input, input_file, delimiter, header, output_file, overwrite |
| `csv-sort` (writes) | Sort CSV by Column | input, input_file, delimiter, header, column, order, as, output_file, overwrite |
| `csv-columns` (writes) | CSV Column Picker | input, input_file, delimiter, header, columns, mode, output_file, overwrite |
| `csv-remove-duplicates` (writes) | Remove Duplicate CSV Rows | input, input_file, delimiter, header, column, output_file, overwrite |
| `csv-transpose` (writes) | Transpose CSV | input, input_file, delimiter, output_file, overwrite |
| `csv-filter` (writes) | Filter CSV Rows | input, input_file, delimiter, header, column, op, value, case, output_file, overwrite |
| `csv-to-sql` (writes) | CSV to SQL INSERT | input, input_file, delimiter, header, table, dialect, create, nulls, batch, output_file, overwrite |
| `csv-summary` | CSV Column Summary | input, input_file, delimiter, header |
| `markdown-table-to-csv` (writes) | Markdown Table to CSV | input, input_file, safe, output_file, overwrite |
| `html-table-to-csv` (writes) | HTML Table to CSV | input, input_file, which, safe, output_file, overwrite |
| `json-flatten` (writes) | JSON Flatten and Unflatten | input, input_file, mode, sep, output_file, overwrite |
| `json-query` | JSON Path Query | input, input_file, path |
| `json-lines` (writes) | JSON Lines Converter | input, input_file, mode, output_file, overwrite |
| `yaml-to-json` (writes) | YAML to JSON | input, input_file, mode, output_file, overwrite |
| `xml-to-json` (writes) | XML to JSON | input, input_file, types, prefix, output_file, overwrite |
| `json-diff` | JSON Compare | input, input_file, input2, input2_file |
| `json-to-sql` (writes) | JSON to SQL | input, input_file, table, d, output_file, overwrite |

## Text (32)

| Tool | Name | Arguments |
| --- | --- | --- |
| `case-converter` (writes) | Case Converter | input, input_file, case, output_file, overwrite |
| `slug-generator` (writes) | Slug Generator | input, input_file, sep, max, output_file, overwrite |
| `sort-lines` (writes) | Sort Lines | input, input_file, by, desc, unique, case, empty, output_file, overwrite |
| `remove-duplicate-lines` (writes) | Remove Duplicate Lines | input, input_file, case, trim, empty, output_file, overwrite |
| `find-and-replace` (writes) | Find and Replace | input, input_file, find, replace, regex, case, word, output_file, overwrite |
| `text-reverser` (writes) | Reverse Text | input, input_file, by, output_file, overwrite |
| `line-numbers` (writes) | Add or Remove Line Numbers | input, input_file, mode, start, sep, skip, output_file, overwrite |
| `unicode-inspector` | Unicode Character Inspector | input, input_file |
| `lorem-ipsum-generator` (writes) | Lorem Ipsum Generator | count, unit, classic, output_file, overwrite |
| `word-frequency` (writes) | Word Frequency Counter | input, input_file, skip, min, output_file, overwrite |
| `remove-line-breaks` | Remove Line Breaks | input, input_file, mode |
| `add-prefix-suffix` | Add Prefix and Suffix to Lines | input, input_file, prefix, suffix, skip |
| `join-lines` | Join Lines | input, input_file, sep |
| `split-text` | Split Text into Lines | input, input_file, sep, keepEmpty |
| `word-wrap` | Word Wrap | input, input_file, width |
| `extract-from-text` | Extract Emails, Links and Numbers | input, input_file, kind, unique |
| `strip-html-tags` | Strip HTML Tags | input, input_file, lines |
| `fancy-text` | Fancy Text Generator | input, input_file |
| `upside-down-text` | Upside Down Text | input, input_file |
| `text-repeater` | Text Repeater | input, input_file, times, sep |
| `random-line-picker` | Random Picker | input, input_file, count |
| `remove-accents` | Remove Accents | input, input_file |
| `remove-punctuation` | Remove Punctuation | input, input_file, apos |
| `filter-lines` | Filter Lines | input, input_file, pattern, keep, regex, case |
| `nato-alphabet` | NATO Phonetic Alphabet | input, input_file |
| `smart-quotes` | Smart Quotes Converter | input, input_file, mode |
| `remove-invisible-characters` | Remove Invisible Characters | input, input_file, joiners |
| `readability-checker` | Readability Checker | input, input_file |
| `list-compare` (writes) | Compare Two Lists | input, input_file, input2, input2_file, op, case, output_file, overwrite |
| `word-counter` | Word counter | input, input_file |
| `text-compare` | Compare two texts | a, b, a_file, b_file, ignore_case, ignore_space |
| `text-cleaner` | Text cleaner | input, input_file, trim_lines, collapse_spaces, remove_blank_lines, remove_duplicates, duplicates_ignore_case, sort, remove_line_breaks |

## Security (15)

| Tool | Name | Arguments |
| --- | --- | --- |
| `hash-generator` | Hash Generator | input, input_file |
| `file-checksum` | File Checksum Checker | **file**, expected |
| `hmac-generator` | HMAC Generator | input, input_file, key, alg |
| `password-strength-checker` | Password Strength Checker | input, input_file |
| `random-token-generator` (writes) | Random Token Generator | length, alphabet, count, output_file, overwrite |
| `iban-validator` | IBAN Checker | input, input_file |
| `isbn-validator` | ISBN Checker and Converter | input, input_file |
| `url-defang` | URL Defanger | input, input_file, mode |
| `hash-identifier` | Hash Identifier | input, input_file |
| `certificate-decoder` | SSL Certificate Decoder | input, input_file |
| `url-cleaner` | Link Cleaner | input, input_file |
| `key-pair-generator` (writes) | Key Pair Generator | k, output_file, overwrite |
| `jwt-generator` | JWT Generator | input, input_file, key, b, m |
| `text-encryptor` (writes) | Text Locker | input, input_file, mode, pass, output_file, overwrite |
| `password-generator` (writes) | Password generator | length, count, lower, upper, digits, symbols, avoid_ambiguous |

## Everyday (31)

| Tool | Name | Arguments |
| --- | --- | --- |
| `color-converter` | Colour Converter and Contrast Checker | input, input_file |
| `roman-numeral-converter` | Roman Numeral Converter | input, input_file |
| `number-to-words` | Number to Words | input, input_file, system |
| `random-number-generator` (writes) | Random Number Generator | min, max, count, unique, sort, output_file, overwrite |
| `bmi-calculator` | BMI Calculator | weight, height |
| `tip-calculator` | Tip and Bill Splitter | bill, tip, people |
| `discount-calculator` | Discount Calculator | price, off, extra |
| `gst-calculator` | GST and VAT Calculator | amount, rate, mode |
| `statistics-calculator` | Average and Statistics Calculator | input, input_file |
| `aspect-ratio-calculator` | Aspect Ratio Calculator | w, h, nw |
| `data-size-converter` | Data Size Converter | value, unit |
| `time-zone-converter` | Time Zone Converter | input, input_file, from, to |
| `day-of-week-calculator` | Day of the Week Finder | input, input_file |
| `gcd-lcm-calculator` | GCD and LCM Calculator | input, input_file |
| `prime-factorization` | Prime Factorisation | input, input_file |
| `fraction-calculator` | Fraction Calculator | input, input_file |
| `ratio-calculator` | Ratio Calculator | a, b, c |
| `speed-distance-time` | Speed, Distance and Time | find, d, v, t |
| `fuel-cost-calculator` | Fuel Cost Calculator | d, eff, unit, price, people |
| `calorie-calculator` | Calorie Needs Calculator | sex, age, w, h, act |
| `time-duration-calculator` | Time Duration Calculator | input, input_file |
| `dice-roller` | Dice Roller and Coin Flip | kind, count |
| `number-formatter` | Number Formatter | input, input_file, sig |
| `electricity-cost-calculator` | Electricity Cost Calculator | w, q, h, d, p |
| `unit-price-calculator` | Unit Price Calculator | input, input_file |
| `quadratic-solver` | Quadratic Equation Solver | a, b, c |
| `calculator` | Scientific calculator | **expression**, angle |
| `date-calculator` | Date calculator | from, to, add_days, add_months |
| `age-calculator` | Age calculator | **birth**, on |
| `unit-converter` | Unit converter | **value**, **from**, to |
| `percentage-calculator` | Percentage calculator | **mode**, **x**, y, p |

## Government (1)

| Tool | Name | Arguments |
| --- | --- | --- |
| `gstin-validator` | GSTIN Checker | input, input_file |

## Finance (19)

| Tool | Name | Arguments |
| --- | --- | --- |
| `fd-calculator` | FD Calculator | p, r, y, m, d, by |
| `rd-calculator` | RD Calculator | p, r, m |
| `ppf-calculator` | PPF Calculator | p, r, y, by |
| `sip-calculator` | SIP Calculator | p, r, y, up, l |
| `gold-price-calculator` | Gold Price Calculator | w, u, p, m, by, t |
| `land-area-converter` | Land Area Converter | v, u |
| `inflation-calculator` | Inflation Calculator | p, r, y |
| `cagr-calculator` | CAGR and ROI Calculator | a, b, y |
| `profit-margin-calculator` | Profit Margin Calculator | c, by, x |
| `break-even-calculator` | Break-Even Calculator | f, p, c, g |
| `ad-metrics-calculator` | Ad Metrics Calculator | s, i, c, v, r |
| `freelance-rate-calculator` | Freelance Rate Calculator | i, c, t, w, h |
| `loan-emi-calculator` | Loan EMI calculator | **principal**, **annual_rate**, **months**, extra, schedule |
| `compound-interest-calculator` | Compound interest calculator | **principal**, **annual_rate**, **years**, compounding_per_year, monthly_deposit |
| `simple-interest-calculator` | Simple interest calculator | **principal**, **annual_rate**, **years** |
| `savings-goal-calculator` | Savings goal calculator | **target**, current, annual_rate, months, monthly |
| `split-bill-calculator` | Split a bill | **total**, tip_percent, **people**, weights |
| `salary-converter` | Pay period converter | **amount**, **per**, hours_per_week, days_per_week, weeks_per_year |
| `overtime-calculator` | Overtime pay calculator | **hours**, **rate**, threshold, multiplier |

## Student (4)

| Tool | Name | Arguments |
| --- | --- | --- |
| `gpa-calculator` | GPA calculator | **courses**, scale, custom_scale |
| `attendance-calculator` | Attendance calculator | **attended**, **held**, minimum_percent |
| `grade-calculator` | Weighted grade calculator | **components**, target |
| `citation-generator` | Citation generator | style, **type**, authors, **title**, year, month, day, publisher, edition, journal, volume, issue, pages, doi, url, accessed |

## Pdf (22)

| Tool | Name | Arguments |
| --- | --- | --- |
| `pdf-info` | PDF information | **file**, password |
| `pdf-merge` (writes) | Merge PDFs | **files**, output, overwrite |
| `pdf-extract-pages` (writes) | Extract pages | **file**, **pages**, password, output, overwrite |
| `pdf-delete-pages` (writes) | Delete pages | **file**, **pages**, password, output, overwrite |
| `pdf-split` (writes) | Split PDF | **file**, ranges, every, output_dir, password, overwrite |
| `pdf-rotate` (writes) | Rotate pages | **file**, angle, pages, password, output, overwrite |
| `pdf-reverse` (writes) | Reverse page order | **file**, password, output, overwrite |
| `pdf-interleave` (writes) | Interleave scanned fronts and backs | **fronts**, **backs**, backs_reversed, output, overwrite |
| `pdf-page-numbers` (writes) | Add page numbers | **file**, position, format, start, skip, count_skipped, font_size, margin, password, output, overwrite |
| `pdf-stamp` (writes) | Watermark, header or footer | **file**, **text**, position, font_size, opacity, color, angle, bold, margin, pages, password, output, overwrite |
| `pdf-remove-metadata` (writes) | Remove PDF metadata | **file**, password, output, overwrite |
| `pdf-flatten-forms` (writes) | Flatten form fields | **file**, password, output, overwrite |
| `pdf-n-up` (writes) | Several pages per sheet | **file**, per_sheet, paper, landscape, password, output, overwrite |
| `pdf-booklet` (writes) | Booklet layout | **file**, paper, password, output, overwrite |
| `pdf-resize-pages` (writes) | Resize pages | **file**, paper, margin, password, output, overwrite |
| `pdf-crop` (writes) | Crop page margins | **file**, top, right, bottom, left, pages, password, output, overwrite |
| `pdf-protect` (writes) | Password-protect PDF | **file**, **new_password**, owner_password, allow_printing, allow_copying, allow_editing, password, output, overwrite |
| `pdf-unlock` (writes) | Remove PDF password | **file**, **password**, output, overwrite |
| `pdf-attachments` (writes) | List or save PDF attachments | **file**, output_dir, password, overwrite |
| `pdf-extract-images` (writes) | Extract images from PDF | **file**, **output_dir**, min_side, password, overwrite |
| `images-to-pdf` (writes) | Images to PDF | **files**, page_size, orientation, margin, output, overwrite |
| `text-to-pdf` (writes) | Text to PDF | input, input_file, font, font_size, page_size, margin, **output**, overwrite |

## Image (16)

| Tool | Name | Arguments |
| --- | --- | --- |
| `image-info` | Image information | **file** |
| `image-remove-metadata` (writes) | Remove image metadata | **file**, keep_color_profile, keep_orientation, output, overwrite |
| `image-set-dpi` (writes) | Change image DPI | **file**, **dpi**, output, overwrite |
| `image-colors` | Image colour palette | **file**, count |
| `image-grayscale` (writes) | Black and white | **file**, threshold, output, overwrite |
| `image-invert` (writes) | Invert colours | **file**, output, overwrite |
| `image-sepia` (writes) | Sepia | **file**, amount, output, overwrite |
| `image-adjust` (writes) | Brightness, contrast, saturation | **file**, brightness, contrast, saturation, output, overwrite |
| `image-blur` (writes) | Blur | **file**, radius, output, overwrite |
| `image-sharpen` (writes) | Sharpen | **file**, amount, output, overwrite |
| `image-pixelate` (writes) | Pixelate | **file**, size, x, y, width, height, output, overwrite |
| `image-add-border` (writes) | Add a border | **file**, size, color, output, overwrite |
| `image-square` (writes) | Make square | **file**, color, output, overwrite |
| `image-round-corners` (writes) | Round corners | **file**, radius, output, overwrite |
| `image-remove-color` (writes) | Remove a background colour | **file**, color, tolerance, output, overwrite |
| `image-crop` (writes) | Crop | **file**, x, y, width, height, output, overwrite |
