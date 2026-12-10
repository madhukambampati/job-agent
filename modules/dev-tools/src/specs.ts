/** How each tool page works: its input, options, the engine call and how the result is shown. */
import * as E from "./engine";
import { MORE_SPECS } from "./specs-more";
import { MORE_SPECS_2 } from "./specs-more2";

export type Opt =
  | { key: string; label: string; type: "select"; choices: [string, string][]; default: string }
  | { key: string; label: string; type: "check"; default: boolean }
  | { key: string; label: string; type: "number"; default: number; min: number; max: number; step?: number }
  | { key: string; label: string; type: "text"; default: string; placeholder?: string };

export type Values = Record<string, string | number | boolean>;

export interface Out {
  text?: string;
  rows?: [string, string][];
  table?: { head: string[]; rows: string[][] };
  note?: string;
  error?: string;
  swatch?: string;
  /** 0–4, shown as a meter (password strength). */
  meter?: { value: number; label: string };
}

export interface Input { text: string; text2?: string; bytes?: Uint8Array; name?: string }

export interface Spec {
  input: "text" | "file" | "none";
  inputLabel?: string;
  placeholder?: string;
  /** Example input, offered with a "Try an example" button. */
  sample?: string | ((options: Values) => string);
  allowEmpty?: boolean;
  /** A second text box (comparing two lists). */
  second?: { label: string; sample?: string };
  /** Hide the typed text (passwords, keys). */
  secret?: boolean;
  /** A one-line input instead of a text area. */
  short?: boolean;
  options?: Opt[];
  run: (i: Input, o: Values) => Out | Promise<Out>;
  outputLabel?: string;
  file?: (o: Values, name?: string) => string;
  mime?: string;
  /** Generators: a button makes a new result. */
  regenerate?: string;
}

const s = (v: unknown) => String(v);
const lines = (n: number) => `${n} line${n === 1 ? "" : "s"}`;
const enc = (t: string) => new TextEncoder().encode(t);
const DELIMS: [string, string][] = [["auto", "Detect"], [",", "Comma (,)"], [";", "Semicolon (;)"], ["\t", "Tab"], ["|", "Pipe (|)"]];
const DELIMS_OUT: [string, string][] = DELIMS.slice(1);

const SAMPLE_JSON = '{"name":"Asha","age":31,"skills":["React","SQL"],"address":{"city":"Pune","pin":"411001"},"active":true,"projects":[{"title":"Shop","year":2025},{"title":"Blog","year":2026,"url":"https://example.com"}]}';
const SAMPLE_CSV = "name,city,score\nAsha,Pune,91\nBen,Leeds,78\n\"Chen, Li\",Toronto,85\n";

export const SPECS: Record<string, Spec> = {
  // ---------------- Developer
  "json-formatter": {
    input: "text", inputLabel: "JSON", placeholder: '{"key": "value"}', sample: SAMPLE_JSON,
    options: [
      { key: "mode", label: "Output", type: "select", choices: [["format", "Formatted"], ["minify", "Minified (one line)"]], default: "format" },
      { key: "indent", label: "Indent", type: "select", choices: [["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tabs"]], default: "2" },
      { key: "sort", label: "Sort keys A–Z", type: "check", default: false },
    ],
    run: ({ text }, o) => {
      const out = E.formatJson(text, o.mode === "minify" ? 0 : o.indent === "tab" ? "\t" : Number(o.indent), !!o.sort);
      return { text: out, note: `Valid JSON · ${out.length.toLocaleString("en")} characters` };
    },
    outputLabel: "Result", file: (o) => (o.mode === "minify" ? "data.min.json" : "data.json"), mime: "application/json",
  },
  "json-to-yaml": { input: "text", inputLabel: "JSON", sample: SAMPLE_JSON, run: ({ text }) => ({ text: E.jsonToYaml(text) }), outputLabel: "YAML", file: () => "data.yaml", mime: "application/yaml" },
  "json-to-typescript": {
    input: "text", inputLabel: "JSON", sample: SAMPLE_JSON,
    options: [{ key: "root", label: "Name of the top type", type: "text", default: "Root" }],
    run: ({ text }, o) => ({ text: E.jsonToTypescript(text, s(o.root) || "Root") }), outputLabel: "TypeScript", file: () => "types.ts", mime: "text/plain",
  },
  "xml-formatter": {
    input: "text", inputLabel: "XML", sample: '<?xml version="1.0"?><catalog><book id="1"><title>Rivers</title><price currency="INR">299</price></book><book id="2"><title>Hills</title></book></catalog>',
    options: [{ key: "mode", label: "Output", type: "select", choices: [["format", "Formatted"], ["minify", "Minified"]], default: "format" }],
    run: ({ text }, o) => ({ text: o.mode === "minify" ? E.minifyXml(text) : E.formatXml(text), note: "Well-formed: every tag is closed and properly nested." }),
    outputLabel: "Result", file: () => "data.xml", mime: "application/xml",
  },
  base64: {
    input: "text", inputLabel: "Text or Base64", sample: (o) => o.mode === "decode" ? E.base64Encode("Hello, नमस्ते, 👋", !!o.urlsafe) : "Hello, नमस्ते, 👋",
    options: [
      { key: "mode", label: "Direction", type: "select", choices: [["encode", "Text → Base64"], ["decode", "Base64 → text"]], default: "encode" },
      { key: "urlsafe", label: "URL-safe (- and _, no padding)", type: "check", default: false },
    ],
    run: ({ text }, o) => ({ text: o.mode === "decode" ? E.base64Decode(text) : E.base64Encode(text, !!o.urlsafe) }),
    outputLabel: "Result", file: (o) => (o.mode === "decode" ? "decoded.txt" : "encoded.txt"),
  },
  "url-encoder": {
    input: "text", inputLabel: "Text or URL", sample: "https://example.com/search?q=café & tea",
    options: [
      { key: "mode", label: "Direction", type: "select", choices: [["encode", "Encode"], ["decode", "Decode"]], default: "encode" },
      { key: "whole", label: "Keep URL characters (: / ? & =) — for a whole URL", type: "check", default: false },
    ],
    run: ({ text }, o) => ({ text: o.mode === "decode" ? E.urlDecode(text) : E.urlEncode(text, !!o.whole) }), outputLabel: "Result", file: () => "url.txt",
  },
  "html-entities": {
    input: "text", inputLabel: "Text or HTML", sample: `<p class="note">Fish & chips — "£5"</p>`,
    options: [
      { key: "mode", label: "Direction", type: "select", choices: [["encode", "Escape"], ["decode", "Unescape"]], default: "encode" },
      { key: "all", label: "Also escape every non-ASCII character", type: "check", default: false },
    ],
    run: ({ text }, o) => ({ text: o.mode === "decode" ? E.htmlDecode(text) : E.htmlEncode(text, !!o.all) }), outputLabel: "Result", file: () => "escaped.txt",
  },
  "jwt-decoder": {
    input: "text", inputLabel: "JSON Web Token", placeholder: "eyJhbGciOi…",
    sample: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkV4YW1wbGUgVXNlciIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxNzAwMDAzNjAwfQ.c2lnbmF0dXJlLW5vdC1jaGVja2Vk",
    run: ({ text }) => {
      const d = E.decodeJwt(text);
      const rows: [string, string][] = [["Algorithm", s(d.header.alg ?? "—")], ...d.times.map((t) => [t.claim === "exp" ? "Expires (exp)" : t.claim === "iat" ? "Issued (iat)" : t.claim === "nbf" ? "Not before (nbf)" : t.claim, t.date.toISOString().replace(".000", "")] as [string, string])];
      if (d.expired !== null) rows.push(["Status", d.expired ? "Expired" : "Not expired"]);
      return { rows, text: `// Header\n${JSON.stringify(d.header, null, 2)}\n\n// Payload\n${JSON.stringify(d.payload, null, 2)}`, note: "The signature is not checked: that needs the issuer's key. Never trust a token's contents just because they decode." };
    },
    outputLabel: "Header and payload",
  },
  "uuid-generator": {
    input: "none", regenerate: "Generate new",
    options: [
      { key: "version", label: "Version", type: "select", choices: [["4", "Version 4 (random)"], ["7", "Version 7 (time-ordered)"]], default: "4" },
      { key: "count", label: "How many", type: "number", default: 5, min: 1, max: 1000 },
      { key: "upper", label: "Upper case", type: "check", default: false },
      { key: "braces", label: "No hyphens", type: "check", default: false },
    ],
    run: (_, o) => {
      const list = Array.from({ length: Number(o.count) }, () => (o.version === "7" ? E.uuidV7() : E.uuidV4())).map((u) => (o.braces ? u.replace(/-/g, "") : u)).map((u) => (o.upper ? u.toUpperCase() : u));
      return { text: list.join("\n"), note: "Made with your browser's cryptographic random number generator." };
    },
    outputLabel: "UUIDs", file: () => "uuids.txt",
  },
  "timestamp-converter": {
    input: "text", short: true, inputLabel: "Unix timestamp or date", placeholder: "1700000000 or 2026-12-06 14:30", sample: "1700000000",
    run: ({ text }) => {
      const r = E.convertTimestamp(text);
      return { rows: [["Unix seconds", s(r.seconds)], ["Unix milliseconds", s(r.milliseconds)], ["ISO 8601 (UTC)", r.iso], ["UTC", r.utc], ["Your time zone", r.local], ["Relative", r.relative]], note: "Numbers of 11 digits or fewer are read as seconds, 12–14 digits as milliseconds." };
    },
  },
  "number-base-converter": {
    input: "text", short: true, inputLabel: "Number", sample: "255",
    options: [{ key: "from", label: "Written in", type: "select", choices: [["10", "Decimal (10)"], ["2", "Binary (2)"], ["8", "Octal (8)"], ["16", "Hexadecimal (16)"], ["36", "Base 36"]], default: "10" }],
    run: ({ text }, o) => {
      const f = Number(o.from);
      return { rows: [[2, "Binary"], [8, "Octal"], [10, "Decimal"], [16, "Hexadecimal"], [36, "Base 36"]].map(([b, n]) => [`${n} (${b})`, E.convertBase(text, f, b as number)] as [string, string]), note: "Whole numbers of any size are converted exactly." };
    },
  },
  "url-parser": {
    input: "text", short: true, inputLabel: "URL", sample: "https://user@shop.example.com:8080/en/items/42?colour=blue&size=M&size=L#reviews",
    run: ({ text }) => {
      let u: URL;
      try { u = new URL(text.trim()); } catch { throw new Error("Type a full URL, including https://."); }
      const rows: [string, string][] = [["Protocol", u.protocol], ["Host", u.hostname], ["Port", u.port || "(default)"], ["Path", decodeURIComponent(u.pathname)], ["Fragment", u.hash ? decodeURIComponent(u.hash.slice(1)) : "—"]];
      if (u.username) rows.splice(1, 0, ["User name", u.username]);
      const params = [...u.searchParams];
      return { rows, table: params.length ? { head: ["Parameter", "Value"], rows: params } : undefined, text: params.length ? JSON.stringify(Object.fromEntries([...new Set(params.map(([k]) => k))].map((k) => [k, u.searchParams.getAll(k).length > 1 ? u.searchParams.getAll(k) : u.searchParams.get(k)])), null, 2) : undefined, note: u.password ? "This URL contains a password. Avoid sharing it." : undefined };
    },
    outputLabel: "Query parameters as JSON",
  },

  // ---------------- Data
  "csv-to-json": {
    input: "text", inputLabel: "CSV", sample: SAMPLE_CSV,
    options: [
      { key: "delimiter", label: "Separator", type: "select", choices: DELIMS, default: "auto" },
      { key: "header", label: "First row is column names", type: "check", default: true },
      { key: "types", label: "Turn numbers and true/false into JSON values", type: "check", default: true },
    ],
    run: ({ text }, o) => { const v = E.csvToJson(text, { delimiter: o.delimiter as E.Delimiter, header: !!o.header, types: !!o.types }); return { text: JSON.stringify(v, null, 2), note: `${v.length} row${v.length === 1 ? "" : "s"}` }; },
    outputLabel: "JSON", file: () => "data.json", mime: "application/json",
  },
  "json-to-csv": {
    input: "text", inputLabel: "JSON (an array of objects)", sample: '[{"name":"Asha","city":"Pune","score":91},{"name":"Ben","city":"Leeds","score":78,"extra":{"team":"B"}}]',
    options: [
      { key: "delimiter", label: "Separator", type: "select", choices: DELIMS_OUT, default: "," },
      { key: "safe", label: "Protect against spreadsheet formulas (adds ' before = + - @)", type: "check", default: true },
    ],
    run: ({ text }, o) => { const csv = E.jsonToCsv(E.parseJson(text), o.delimiter as E.Delimiter, !!o.safe); return { text: csv, note: `${csv.trimEnd().split("\r\n").length - 1} rows · nested fields become columns like address.city` }; },
    outputLabel: "CSV", file: () => "data.csv", mime: "text/csv",
  },
  "csv-delimiter-converter": {
    input: "text", inputLabel: "CSV, TSV or other separated data", sample: "name;city;score\nAsha;Pune;91,5\n",
    options: [{ key: "from", label: "From", type: "select", choices: DELIMS, default: "auto" }, { key: "to", label: "To", type: "select", choices: DELIMS_OUT, default: "," }, { key: "safe", label: "Protect against spreadsheet formulas (adds ' before = + - @)", type: "check", default: true }],
    run: ({ text }, o) => ({ text: E.convertDelimiter(text, o.from as E.Delimiter, o.to as E.Delimiter, o.safe !== false) }), outputLabel: "Result", file: (o) => (o.to === "\t" ? "data.tsv" : "data.csv"), mime: "text/csv",
  },
  "csv-to-markdown": {
    input: "text", inputLabel: "CSV", sample: SAMPLE_CSV,
    options: [{ key: "delimiter", label: "Separator", type: "select", choices: DELIMS, default: "auto" }, { key: "align", label: "Align", type: "select", choices: [["left", "Left"], ["center", "Centre"], ["right", "Right"]], default: "left" }],
    run: ({ text }, o) => ({ text: E.csvToMarkdown(text, o.delimiter as E.Delimiter, o.align as "left") }), outputLabel: "Markdown table", file: () => "table.md", mime: "text/markdown",
  },
  "csv-to-html-table": {
    input: "text", inputLabel: "CSV", sample: SAMPLE_CSV,
    options: [{ key: "delimiter", label: "Separator", type: "select", choices: DELIMS, default: "auto" }, { key: "header", label: "First row is a header", type: "check", default: true }],
    run: ({ text }, o) => ({ text: E.csvToHtml(text, o.delimiter as E.Delimiter, !!o.header) }), outputLabel: "HTML table", file: () => "table.html", mime: "text/html",
  },

  // ---------------- Text
  "case-converter": {
    input: "text", inputLabel: "Text", sample: "the quick brown fox jumps over the lazy dog",
    options: [{ key: "case", label: "Convert to", type: "select", choices: [["upper", "UPPER CASE"], ["lower", "lower case"], ["title", "Title Case"], ["sentence", "Sentence case"], ["camel", "camelCase"], ["pascal", "PascalCase"], ["snake", "snake_case"], ["kebab", "kebab-case"], ["constant", "CONSTANT_CASE"], ["dot", "dot.case"], ["alternating", "aLtErNaTiNg"], ["inverse", "iNVERSE"]], default: "title" }],
    run: ({ text }, o) => ({ text: E.convertCase(text, o.case as E.Case) }), outputLabel: "Result", file: () => "text.txt",
  },
  "slug-generator": {
    input: "text", inputLabel: "Title or text", sample: "10 Tips for Crème Brûlée & Café Desserts!",
    options: [{ key: "sep", label: "Separator", type: "select", choices: [["-", "Hyphen (-)"], ["_", "Underscore (_)"], [".", "Dot (.)"]], default: "-" }, { key: "max", label: "Maximum length", type: "number", default: 80, min: 10, max: 200 }],
    run: ({ text }, o) => ({ text: text.split("\n").filter((l) => l.trim()).map((l) => E.slugify(l, s(o.sep), Number(o.max))).join("\n") }), outputLabel: "Slug", file: () => "slugs.txt",
  },
  "sort-lines": {
    input: "text", inputLabel: "Lines", sample: "banana\nApple\ncherry\napple\nitem 10\nitem 2",
    options: [
      { key: "by", label: "Sort", type: "select", choices: [["alpha", "A to Z"], ["natural", "Natural (item 2 before item 10)"], ["numeric", "By number"], ["length", "By length"], ["reverse", "Reverse current order"], ["random", "Shuffle"]], default: "natural" },
      { key: "desc", label: "Descending", type: "check", default: false },
      { key: "unique", label: "Remove duplicates", type: "check", default: false },
      { key: "case", label: "Case-sensitive", type: "check", default: false },
      { key: "empty", label: "Remove empty lines", type: "check", default: true },
    ],
    run: ({ text }, o) => { const t = E.sortLines(text, { by: o.by as E.SortBy, descending: !!o.desc, unique: !!o.unique, caseSensitive: !!o.case, removeEmpty: !!o.empty }); return { text: t, note: lines(t ? t.split("\n").length : 0) }; },
    outputLabel: "Sorted", file: () => "sorted.txt",
  },
  "remove-duplicate-lines": {
    input: "text", inputLabel: "Lines", sample: "red\nblue\nred\nBlue\ngreen\nred ",
    options: [{ key: "case", label: "Case-sensitive", type: "check", default: true }, { key: "trim", label: "Ignore spaces at the ends", type: "check", default: true }, { key: "empty", label: "Remove empty lines", type: "check", default: false }],
    run: ({ text }, o) => { const r = E.removeDuplicateLines(text, { caseSensitive: !!o.case, trim: !!o.trim, removeEmpty: !!o.empty }); return { text: r.text, note: `${r.removed} line${r.removed === 1 ? "" : "s"} removed` }; },
    outputLabel: "Result", file: () => "unique.txt",
  },
  "find-and-replace": {
    input: "text", inputLabel: "Text", sample: "Meeting on 2026-12-06. Next meeting on 2027-01-10.",
    options: [
      { key: "find", label: "Find", type: "text", default: "meeting" },
      { key: "replace", label: "Replace with", type: "text", default: "call" },
      { key: "regex", label: "Regular expression ($1, $<name> in the replacement)", type: "check", default: false },
      { key: "case", label: "Match case", type: "check", default: false },
      { key: "word", label: "Whole words only", type: "check", default: false },
    ],
    run: ({ text }, o) => { const r = E.findReplace(text, s(o.find), s(o.replace), { regex: !!o.regex, caseSensitive: !!o.case, wholeWord: !!o.word }); return { text: r.text, note: `${r.count} replacement${r.count === 1 ? "" : "s"}` }; },
    outputLabel: "Result", file: () => "replaced.txt",
  },
  "text-reverser": {
    input: "text", inputLabel: "Text", sample: "Hello world 👋🏽\nSecond line",
    options: [{ key: "by", label: "Reverse", type: "select", choices: [["characters", "Characters"], ["words", "Word order"], ["lines", "Line order"]], default: "characters" }],
    run: ({ text }, o) => ({ text: E.reverseText(text, o.by as "words") }), outputLabel: "Result", file: () => "reversed.txt",
  },
  "line-numbers": {
    input: "text", inputLabel: "Text", sample: "first line\nsecond line\n\nfourth line",
    options: [
      { key: "mode", label: "Action", type: "select", choices: [["add", "Add numbers"], ["remove", "Remove numbers"]], default: "add" },
      { key: "start", label: "Start at", type: "number", default: 1, min: 0, max: 1000000 },
      { key: "sep", label: "After the number", type: "select", choices: [[". ", "1. "], [") ", "1) "], [": ", "1: "], ["\t", "Tab"], [" ", "Space"]], default: ". " },
      { key: "skip", label: "Skip empty lines", type: "check", default: false },
    ],
    run: ({ text }, o) => ({ text: o.mode === "remove" ? E.removeLineNumbers(text) : E.addLineNumbers(text, { start: Number(o.start), separator: s(o.sep), skipEmpty: !!o.skip }) }), outputLabel: "Result", file: () => "numbered.txt",
  },
  "unicode-inspector": {
    input: "text", inputLabel: "Text", sample: "Café​ ₹ é 👍",
    run: ({ text }) => {
      const info = E.inspectChars(text);
      const hidden = info.filter((c) => /Invisible|Control/.test(c.category) || c.codePoint === "U+00A0").length;
      return { table: { head: ["Character", "Code point", "Kind", "UTF-8 bytes", "HTML", "JavaScript"], rows: info.map((c) => [c.char || "(invisible)", c.codePoint, c.category, c.utf8, c.html, c.js]) }, note: `${info.length} code point${info.length === 1 ? "" : "s"} (each row is one Unicode code point) · ${[...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].length} visible characters (graphemes; an emoji or accented letter can be several code points)${hidden ? ` · ${hidden} invisible or special — often the cause of "identical" text not matching` : ""}${[...text].length > 2000 ? " · first 2000 shown" : ""}` };
    },
  },
  "lorem-ipsum-generator": {
    input: "none", regenerate: "Generate different text",
    options: [
      { key: "count", label: "How many", type: "number", default: 3, min: 1, max: 100 },
      { key: "unit", label: "Of", type: "select", choices: [["paragraphs", "Paragraphs"], ["sentences", "Sentences"], ["words", "Words"]], default: "paragraphs" },
      { key: "classic", label: "Start with “Lorem ipsum dolor sit amet”", type: "check", default: true },
    ],
    run: (_, o) => ({ text: E.lorem(Number(o.count), o.unit as "words", !!o.classic, Number(o.__nonce ?? 1)) }), outputLabel: "Placeholder text", file: () => "lorem-ipsum.txt",
  },

  // ---------------- Security
  "hash-generator": {
    input: "text", inputLabel: "Text", sample: "hello world",
    run: async ({ text }) => {
      const b = enc(text);
      const rows: [string, string][] = [];
      for (const a of E.HASHES) rows.push([a === "MD5" || a === "SHA-1" ? `${a} (not secure)` : a, await E.hash(a, b)]);
      return { rows, note: "Hashes of the text as UTF-8, exactly as typed (including spaces and line breaks). MD5 and SHA-1 only for matching old checksums. To store passwords, use a slow password hash (Argon2, bcrypt) on the server, not these." };
    },
  },
  "file-checksum": {
    input: "file", inputLabel: "Choose a file",
    options: [{ key: "expected", label: "Expected checksum (optional, to compare)", type: "text", default: "", placeholder: "Paste the checksum from the download page" }],
    run: async ({ bytes, name }, o) => {
      if (!bytes) return {};
      const rows: [string, string][] = [];
      let match: string | null = null;
      const want = s(o.expected).trim().toLowerCase().replace(/^(sha\d+|md5)[:\s]+/, "");
      for (const a of E.HASHES) { const h = await E.hash(a, bytes); rows.push([a, h]); if (want && h === want) match = a; }
      return { rows, note: want ? (match ? `✓ Matches the expected ${match} checksum: the file is the one published.` : "✗ Doesn't match any of these checksums. The file may be damaged, a different version, or tampered with.") : `${name} · ${bytes.length.toLocaleString("en")} bytes. The file is read on this device and never uploaded.` };
    },
  },
  "hmac-generator": {
    input: "text", inputLabel: "Message", sample: "The quick brown fox jumps over the lazy dog",
    options: [
      { key: "key", label: "Secret key", type: "text", default: "", placeholder: "Your key" },
      { key: "alg", label: "Algorithm", type: "select", choices: [["SHA-256", "HMAC-SHA256"], ["SHA-384", "HMAC-SHA384"], ["SHA-512", "HMAC-SHA512"], ["SHA-1", "HMAC-SHA1 (old)"]], default: "SHA-256" },
    ],
    run: async ({ text }, o) => {
      if (!s(o.key)) return { note: "Type a secret key to compute the HMAC." };
      const mac = await E.hmac(o.alg as "SHA-256", enc(s(o.key)), enc(text));
      return { rows: [["Hex", E.toHexString(mac)], ["Base64", E.bytesToBase64(mac)]], note: "Used to sign webhooks and API requests. The key stays on this device." };
    },
  },
  "password-strength-checker": {
    input: "text", short: true, secret: true, inputLabel: "Password",
    run: ({ text }) => {
      if (!text) return {};
      const r = E.passwordStrength(text);
      return { meter: { value: r.score, label: r.label }, rows: [["Estimated strength", `${r.label} (about ${r.bits} bits)`], ["Time to guess offline", r.crackTime]], note: [...r.warnings, "An estimate only. Nothing you type is sent or stored. Use a different password for every site, ideally from a password manager."].join(" ") };
    },
  },
  "random-token-generator": {
    input: "none", regenerate: "Generate new",
    options: [
      { key: "length", label: "Length", type: "number", default: 32, min: 1, max: 1024 },
      { key: "alphabet", label: "Characters", type: "select", choices: [["alphanumeric", "Letters and digits"], ["hex", "Hexadecimal"], ["base64url", "Base64url (A–Z a–z 0–9 - _)"], ["letters", "Letters only"], ["digits", "Digits only"]], default: "alphanumeric" },
      { key: "count", label: "How many", type: "number", default: 1, min: 1, max: 100 },
    ],
    run: (_, o) => ({ text: Array.from({ length: Number(o.count) }, () => E.randomToken(Number(o.length), o.alphabet as E.TokenAlphabet)).join("\n"), note: `${E.tokenBits(Number(o.length), o.alphabet as E.TokenAlphabet)} bits of randomness each, from your browser's cryptographic generator.` }),
    outputLabel: "Tokens", file: () => "tokens.txt",
  },

  // ---------------- Everyday
  "color-converter": {
    input: "text", short: true, inputLabel: "Colour", placeholder: "#1e90ff, rgb(30 144 255), hsl(210 100% 56%)", sample: "#1e90ff",
    run: ({ text }) => {
      const c = E.parseColor(text);
      const hsl = E.rgbToHsl(c);
      const w = E.contrastRatio(c, { r: 255, g: 255, b: 255, a: 1 }), k = E.contrastRatio(c, { r: 0, g: 0, b: 0, a: 1 });
      const grade = (r: number) => (r >= 7 ? "AAA" : r >= 4.5 ? "AA" : r >= 3 ? "AA large text only" : "fails");
      return { swatch: E.toHex(c), rows: [["HEX", E.toHex(c)], ["RGB", c.a < 1 ? `rgb(${c.r} ${c.g} ${c.b} / ${c.a})` : `rgb(${c.r}, ${c.g}, ${c.b})`], ["HSL", `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`], ["Contrast with white text", `${w}:1 (${grade(w)})`], ["Contrast with black text", `${k}:1 (${grade(k)})`]], note: "Contrast follows WCAG 2: 4.5:1 for normal text (AA), 3:1 for large text." };
    },
  },
  "roman-numeral-converter": {
    input: "text", short: true, inputLabel: "Number or Roman numeral", sample: "2026",
    run: ({ text }) => {
      const t = text.trim();
      if (/^\d+$/.test(t)) return { rows: [["Roman numeral", E.toRoman(Number(t))]] };
      return { rows: [["Number", s(E.fromRoman(t))]] };
    },
  },
  "number-to-words": {
    input: "text", short: true, inputLabel: "Number", sample: "1250000.50",
    options: [{ key: "system", label: "Number system", type: "select", choices: [["international", "International (million, billion)"], ["indian", "Indian (lakh, crore)"]], default: "international" }],
    run: ({ text }, o) => { const w = E.numberToWords(text, o.system as "indian"); return { text: w.charAt(0).toUpperCase() + w.slice(1), note: "In English. For cheques, check your bank's required wording." }; },
    outputLabel: "In words",
  },
  "random-number-generator": {
    input: "none", regenerate: "Generate again",
    options: [
      { key: "min", label: "From", type: "number", default: 1, min: -1e9, max: 1e9 },
      { key: "max", label: "To", type: "number", default: 100, min: -1e9, max: 1e9 },
      { key: "count", label: "How many", type: "number", default: 1, min: 1, max: 1000 },
      { key: "unique", label: "No repeats", type: "check", default: false },
      { key: "sort", label: "Sort", type: "check", default: false },
    ],
    run: (_, o) => {
      const lo = Math.ceil(Math.min(Number(o.min), Number(o.max))), hi = Math.floor(Math.max(Number(o.min), Number(o.max)));
      const span = hi - lo + 1, n = Number(o.count);
      if (o.unique && n > span) throw new Error(`There are only ${span} different whole numbers from ${lo} to ${hi}.`);
      const out: number[] = [], seen = new Set<number>();
      while (out.length < n) { const v = lo + randomInt(span); if (o.unique) { if (seen.has(v)) continue; seen.add(v); } out.push(v); }
      if (o.sort) out.sort((a, b) => a - b);
      return { text: out.join(n > 20 ? ", " : "\n"), note: "Fair and unpredictable: uses your browser's cryptographic random number generator." };
    },
    outputLabel: "Numbers", file: () => "numbers.txt",
  },
};

function randomInt(n: number): number {
  const lim = Math.floor(2 ** 32 / n) * n;
  const a = new Uint32Array(1);
  for (;;) { crypto.getRandomValues(a); if (a[0]! < lim) return a[0]! % n; }
}

Object.assign(SPECS, MORE_SPECS, MORE_SPECS_2);
