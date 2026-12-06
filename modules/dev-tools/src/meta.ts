/** Names, descriptions and limits of the developer, data, text, security and utility tools. */

export type DevGroup = "developer" | "data" | "text" | "security" | "everyday";

export interface Meta {
  id: string;
  name: string;
  description: string;
  group: DevGroup;
  keywords: string[];
  input?: string[];
  output?: string[];
  limits?: string[];
  /** A preset: the page of another tool with some options set. */
  of?: string;
  defaults?: Record<string, string | number | boolean>;
  /** Example input for this page, when it differs from the tool's. */
  sample?: string;
}

const TEXT_LIMIT = "Up to 5 MB of text.";

export const META: Meta[] = [
  { id: "json-formatter", name: "JSON Formatter and Validator", group: "developer", description: "Check JSON and lay it out readably, with the exact line and column of any mistake. Sort keys or minify.", keywords: ["json", "format", "pretty print", "beautify", "validate", "lint", "indent"], input: ["json"], output: ["json"], limits: ["Numbers beyond JavaScript's precision (above 9,007,199,254,740,991) lose digits when reformatted.", "Comments and trailing commas are not valid JSON and are reported as errors.", TEXT_LIMIT] },
  { id: "json-minifier", of: "json-formatter", defaults: { mode: "minify" }, name: "JSON Minifier", group: "developer", description: "Remove all spaces and line breaks from JSON to make it as small as possible.", keywords: ["json", "minify", "compress", "compact", "one line"], input: ["json"], output: ["json"] },
  { id: "json-to-yaml", name: "JSON to YAML", group: "developer", description: "Convert JSON to YAML, quoting any value YAML could misread (yes, no, 007, on).", keywords: ["json", "yaml", "yml", "convert", "config", "kubernetes"], input: ["json"], output: ["yaml"], limits: ["Writes block-style YAML 1.2 without anchors or comments.", TEXT_LIMIT] },
  { id: "json-to-typescript", name: "JSON to TypeScript", group: "developer", description: "Generate TypeScript interfaces from a JSON example; keys missing from some items become optional.", keywords: ["json", "typescript", "interface", "types", "ts", "generate"], input: ["json"], output: ["ts"], limits: ["Types are inferred from the example only: a field that is sometimes null in real data needs at least one null in the example.", TEXT_LIMIT] },
  { id: "xml-formatter", name: "XML Formatter", group: "developer", description: "Indent XML readably and check that every tag is closed and nested correctly, or minify it.", keywords: ["xml", "format", "pretty print", "beautify", "minify", "validate"], input: ["xml"], output: ["xml"], limits: ["Checks well-formedness (tags, nesting, one root), not a schema or DTD. External entities are never loaded.", TEXT_LIMIT] },
  { id: "base64", name: "Base64 Encoder and Decoder", group: "developer", description: "Encode text as Base64 or decode Base64 back to text, with full UTF-8 and URL-safe Base64.", keywords: ["base64", "encode", "decode", "btoa", "atob", "base64url"], limits: ["Decoded data that isn't text (such as an image) is reported rather than shown as garbage.", TEXT_LIMIT] },
  { id: "base64-encode", of: "base64", defaults: { mode: "encode" }, name: "Base64 Encode", group: "developer", description: "Turn text into Base64, with UTF-8 and an option for URL-safe output.", keywords: ["base64", "encode", "to base64"] },
  { id: "base64-decode", of: "base64", defaults: { mode: "decode" }, sample: "SGVsbG8sIOCkqOCkruCkuOCljeCkpOClhywg8J+Riw==", name: "Base64 Decode", group: "developer", description: "Turn Base64 or Base64url back into readable text.", keywords: ["base64", "decode", "from base64"] },
  { id: "url-encoder", name: "URL Encoder and Decoder", group: "developer", description: "Percent-encode text for URLs and query strings, or decode %20-style text back.", keywords: ["url", "encode", "decode", "percent", "uri", "query string", "%20"] },
  { id: "url-decode", of: "url-encoder", defaults: { mode: "decode" }, sample: "https%3A%2F%2Fexample.com%2Fsearch%3Fq%3Dcaf%C3%A9%20%26%20tea", name: "URL Decode", group: "developer", description: "Turn percent-encoded URLs (%20, %C3%A9) back into readable text.", keywords: ["url", "decode", "unescape", "percent"] },
  { id: "html-entities", name: "HTML Entity Encoder and Decoder", group: "developer", description: "Escape <, >, & and quotes for HTML, or turn &amp;-style entities back into characters.", keywords: ["html", "entities", "escape", "unescape", "encode", "decode", "&amp;"], limits: ["Decoding knows numeric entities and about 50 common named ones; unknown names are left as they are."] },
  { id: "jwt-decoder", name: "JWT Decoder", group: "developer", description: "Read a JSON Web Token's header and claims, with issue and expiry times. The token never leaves your device.", keywords: ["jwt", "json web token", "decode", "bearer", "claims", "oauth", "token"], limits: ["The signature is not verified (that needs the issuer's key). Encrypted tokens (JWE) can't be read."] },
  { id: "uuid-generator", name: "UUID Generator", group: "developer", description: "Generate random (version 4) or time-ordered (version 7) UUIDs, up to 1000 at a time.", keywords: ["uuid", "guid", "generate", "v4", "v7", "unique id"], output: ["txt"] },
  { id: "timestamp-converter", name: "Unix Timestamp Converter", group: "developer", description: "Convert Unix timestamps (seconds or milliseconds) to dates and dates to timestamps, in UTC and your time zone.", keywords: ["unix", "timestamp", "epoch", "date", "time", "convert", "milliseconds"], limits: ["Dates without a time zone are read in your device's time zone."] },
  { id: "number-base-converter", name: "Number Base Converter", group: "developer", description: "Convert whole numbers between binary, octal, decimal, hexadecimal and base 36, exactly, at any size.", keywords: ["binary", "hex", "hexadecimal", "octal", "decimal", "base", "convert", "radix"], limits: ["Whole numbers only (no fractions)."] },
  { id: "url-parser", name: "URL Parser", group: "developer", description: "Split a URL into protocol, host, port, path, fragment and its query parameters.", keywords: ["url", "parse", "query string", "parameters", "host", "path"] },
  { id: "csv-to-json", name: "CSV to JSON", group: "data", description: "Convert CSV to JSON, handling quoted fields, commas and line breaks inside quotes, and detecting the separator.", keywords: ["csv", "json", "convert", "spreadsheet", "excel", "tsv"], input: ["csv", "tsv"], output: ["json"], limits: ["Reads text CSV; Excel .xlsx files need saving as CSV first.", TEXT_LIMIT] },
  { id: "json-to-csv", name: "JSON to CSV", group: "data", description: "Turn a JSON array into CSV for spreadsheets; nested fields become columns, formulas are neutralised.", keywords: ["json", "csv", "convert", "spreadsheet", "excel", "export"], input: ["json"], output: ["csv"], limits: ["Arrays inside items are written as JSON text in one cell.", TEXT_LIMIT] },
  { id: "csv-delimiter-converter", name: "CSV Separator Converter", group: "data", description: "Change the separator of CSV data: comma, semicolon, tab (TSV) or pipe, keeping quoted fields intact.", keywords: ["csv", "tsv", "semicolon", "tab", "delimiter", "separator", "convert"], input: ["csv", "tsv"], output: ["csv", "tsv"] },
  { id: "csv-to-markdown", name: "CSV to Markdown Table", group: "data", description: "Turn CSV or spreadsheet data into a Markdown table for README files, issues and docs.", keywords: ["csv", "markdown", "table", "readme", "github"], input: ["csv"], output: ["md"] },
  { id: "csv-to-html-table", name: "CSV to HTML Table", group: "data", description: "Turn CSV into a clean HTML table with escaped content.", keywords: ["csv", "html", "table", "web"], input: ["csv"], output: ["html"] },
  { id: "case-converter", name: "Case Converter", group: "text", description: "Change text to UPPER, lower, Title or Sentence case, or camelCase, snake_case, kebab-case and more.", keywords: ["case", "uppercase", "lowercase", "title case", "camelcase", "snake case", "kebab", "capitalize"], limits: ["Title case follows English rules for small words (a, of, the)."] },
  { id: "slug-generator", name: "Slug Generator", group: "text", description: "Make clean URL slugs from titles: accents removed, lower case, words joined by hyphens. One per line.", keywords: ["slug", "url", "permalink", "seo", "friendly url"] },
  { id: "sort-lines", name: "Sort Lines", group: "text", description: "Sort lines A–Z, naturally (2 before 10), by number or length, reverse or shuffle them, and drop duplicates.", keywords: ["sort", "lines", "alphabetical", "order", "shuffle", "list"] },
  { id: "remove-duplicate-lines", name: "Remove Duplicate Lines", group: "text", description: "Delete repeated lines and keep the first of each, keeping the original order.", keywords: ["duplicate", "lines", "unique", "dedupe", "remove", "list"] },
  { id: "find-and-replace", name: "Find and Replace", group: "text", description: "Replace words or patterns in text, with whole-word, match-case and regular-expression options.", keywords: ["find", "replace", "search", "substitute", "regex", "text"] },
  { id: "text-reverser", name: "Reverse Text", group: "text", description: "Reverse the characters, the word order or the line order of text. Emoji stay intact.", keywords: ["reverse", "backwards", "mirror", "flip", "text"] },
  { id: "line-numbers", name: "Add or Remove Line Numbers", group: "text", description: "Number each line of text, or strip the numbers from a numbered list.", keywords: ["line numbers", "number lines", "numbered list", "remove numbers"] },
  { id: "unicode-inspector", name: "Unicode Character Inspector", group: "text", description: "See every character's code point, kind and bytes, and find invisible characters that break matching.", keywords: ["unicode", "character", "code point", "utf-8", "invisible", "zero width", "emoji"], limits: ["Shows the first 2,000 characters. Character names aren't shown (they would need a large data file)."] },
  { id: "lorem-ipsum-generator", name: "Lorem Ipsum Generator", group: "text", description: "Generate classic Latin placeholder text by paragraphs, sentences or words.", keywords: ["lorem ipsum", "placeholder", "dummy text", "filler", "generator"], output: ["txt"] },
  { id: "hash-generator", name: "Hash Generator", group: "security", description: "Compute MD5, SHA-1, SHA-256, SHA-384 and SHA-512 hashes of text, on your device.", keywords: ["hash", "sha256", "sha-256", "md5", "sha1", "sha512", "digest", "checksum"], limits: ["MD5 and SHA-1 are broken for security and are shown only to match old checksums.", TEXT_LIMIT] },
  { id: "file-checksum", name: "File Checksum Checker", group: "security", description: "Get a file's SHA-256 (and other) checksums and compare with the one published, to check a download.", keywords: ["checksum", "sha256", "hash", "verify", "download", "integrity", "md5", "file"], input: ["any"], limits: ["Files up to 1 GB; the whole file is read into memory."] },
  { id: "hmac-generator", name: "HMAC Generator", group: "security", description: "Compute an HMAC signature of a message with a secret key (SHA-256, SHA-384, SHA-512), as hex and Base64.", keywords: ["hmac", "signature", "webhook", "sha256", "api", "sign"] },
  { id: "password-strength-checker", name: "Password Strength Checker", group: "security", description: "Estimate how hard a password is to guess and see what weakens it. Nothing is sent or stored.", keywords: ["password", "strength", "checker", "secure", "entropy", "test"], limits: ["An estimate from length, character types and common patterns; it can't know if a password was leaked or is personal to you."] },
  { id: "random-token-generator", name: "Random Token Generator", group: "security", description: "Generate secure random strings for API keys, secrets and IDs, with the number of bits shown.", keywords: ["random", "token", "string", "api key", "secret", "generator"], output: ["txt"] },
  { id: "color-converter", name: "Colour Converter and Contrast Checker", group: "everyday", description: "Convert colours between HEX, RGB and HSL and check text contrast against WCAG.", keywords: ["color", "colour", "hex", "rgb", "hsl", "convert", "contrast", "wcag"] },
  { id: "roman-numeral-converter", name: "Roman Numeral Converter", group: "everyday", description: "Convert numbers to Roman numerals and back, with a check that numerals are correctly written.", keywords: ["roman", "numerals", "convert", "mmxxvi"], limits: ["Whole numbers from 1 to 3999."] },
  { id: "number-to-words", name: "Number to Words", group: "everyday", description: "Write a number in English words, in the international (million) or Indian (lakh, crore) system.", keywords: ["number", "words", "cheque", "check", "lakh", "crore", "spell"], limits: ["English only. Up to 999 trillion."] },
  { id: "random-number-generator", name: "Random Number Generator", group: "everyday", description: "Pick fair random whole numbers in a range, with or without repeats.", keywords: ["random", "number", "generator", "pick", "lottery", "dice", "raffle"], output: ["txt"] },
];

const GENERATORS = new Set(["uuid-generator", "lorem-ipsum-generator", "random-token-generator", "random-number-generator"]);

/** "How to use" steps for a tool page in this module, or undefined if the id isn't one of ours. */
export function devHowTo(id: string): string[] | undefined {
  const m = META.find((x) => x.id === id);
  if (!m) return undefined;
  const base = m.of ?? m.id;
  if (GENERATORS.has(base)) return ["Choose the options.", "The result appears straight away; press the generate button for a new one.", "Copy the result or download it as a text file."];
  if (base === "file-checksum") return ["Choose the file you downloaded.", "Paste the checksum published by the site you downloaded it from.", "See whether it matches. The file is read on this device and never uploaded."];
  if (base === "password-strength-checker") return ["Type the password (it stays hidden unless you press Show).", "Read the estimated strength and what weakens it.", "Nothing you type is sent or saved; close the page when done."];
  return ["Type or paste your input, open a text file, or press Try an example.", "Choose the options, if any.", "The result updates as you type: copy it, download it, or use it as the next input."];
}
