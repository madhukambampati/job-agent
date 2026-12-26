/** Specs for the second batch of tools (engine/more.ts). Merged into SPECS by specs.ts. */
import { billWithTip } from "@platform/core";
import * as E from "./engine";
import { formatCents, paymentRows, taxCents } from "./engine/money";
import type { Out, Spec } from "./specs";

const s = (v: unknown) => String(v);
const n2 = (v: number) => v.toLocaleString("en", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const num = (v: number, d = 4) => v.toLocaleString("en", { maximumFractionDigits: d });
const ZONES: [string, string][] = ["UTC", "Asia/Kolkata", "America/Toronto", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Vancouver", "America/Sao_Paulo", "Europe/London", "Europe/Dublin", "Europe/Paris", "Europe/Berlin", "Africa/Lagos", "Africa/Nairobi", "Africa/Johannesburg", "Asia/Dubai", "Asia/Karachi", "Asia/Dhaka", "Asia/Kathmandu", "Asia/Singapore", "Asia/Manila", "Asia/Shanghai", "Asia/Tokyo", "Australia/Perth", "Australia/Sydney", "Pacific/Auckland"].map((z) => [z, z.replace(/_/g, " ").replace("/", " / ")]);
const SAMPLE_PROSE = "Kindness is free. Sprinkle kindness everywhere you go: at home, at work, at school.\nA small act of kindness can change a whole day, and a whole day can change a life.";
const SAMPLE_CONTACTS = "Write to support@example.com or sales@example.org.\nCall +91 98765 43210 or +1 (416) 555-0199.\nDocs: https://example.com/docs/start, blog https://blog.example.org/post?id=7.\nFollow @example_team and #FreeTools #privacy.";

/** Small, synchronous catalogues. Each input and its export update in one render. */
export function httpStatusResult(text: string): Out {
  const rows = E.httpStatus(text);
  return rows.length ? { table: { head: ["Code", "Name", "Meaning"], rows } } : { error: "No status code matches." };
}

export function mimeTypeResult(text: string): Out {
  const rows = E.mimeLookup(text);
  return rows.length ? { table: { head: ["Extension", "MIME type"], rows } } : { error: "Not in this list of common types." };
}

export const MORE_SPECS: Record<string, Spec> = {
  // ---------------- Developer
  "json-escape": {
    input: "text", inputLabel: "Text", sample: (o) => o.mode === "unescape" ? E.jsonEscape('He said "hi"\nthen left\t(tab) and C:\\path') : 'He said "hi"\nthen left\t(tab) and C:\\path',
    options: [{ key: "mode", label: "Direction", type: "select", choices: [["escape", "Escape for a JSON string"], ["unescape", "Unescape"]], default: "escape" }],
    run: ({ text }, o) => ({ text: o.mode === "unescape" ? E.jsonUnescape(text) : E.jsonEscape(text) }),
    outputLabel: "Result",
  },
  "text-to-hex": {
    input: "text", inputLabel: "Text or hexadecimal", sample: (o) => o.mode === "decode" ? E.textToHex("Hi 👋", s(o.sep)) : "Hi 👋",
    options: [{ key: "mode", label: "Direction", type: "select", choices: [["encode", "Text to hex"], ["decode", "Hex to text"]], default: "encode" }, { key: "sep", label: "Separator", type: "select", choices: [[" ", "Space"], ["", "None"], [":", "Colon"]], default: " " }],
    run: ({ text }, o) => (o.mode === "decode" ? { text: E.hexToText(text) } : { text: E.textToHex(text, s(o.sep)), note: "UTF-8 bytes, so letters outside English take 2–4 bytes each." }),
    outputLabel: "Result",
  },
  "text-to-binary": {
    input: "text", inputLabel: "Text or binary", sample: (o) => o.mode === "decode" ? E.textToBinary("Hello") : "Hello",
    options: [{ key: "mode", label: "Direction", type: "select", choices: [["encode", "Text to binary"], ["decode", "Binary to text"]], default: "encode" }],
    run: ({ text }, o) => ({ text: o.mode === "decode" ? E.binaryToText(text) : E.textToBinary(text) }),
    outputLabel: "Result",
  },
  "cron-explainer": {
    input: "text", short: true, inputLabel: "Cron expression", placeholder: "*/15 9-17 * * 1-5", sample: "30 9 * * 1-5",
    run: ({ text }) => {
      const r = E.explainCron(text);
      return { text: r.description, rows: r.next.map((d, i) => [`Run ${i + 1}`, d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })] as [string, string]), note: "Next runs are shown in your device's time zone. Servers often run cron in UTC." };
    },
    outputLabel: "In words",
  },
  "chmod-calculator": {
    input: "text", short: true, inputLabel: "Permissions", placeholder: "755 or rwxr-xr-x", sample: "755",
    run: ({ text }) => { const r = E.chmod(text); return { rows: [["Octal", r.octal], ["Symbolic", r.symbolic], ["Command", `chmod ${r.octal} file`]], table: { head: ["Who", "Read", "Write", "Execute"], rows: r.table } }; },
  },
  "css-minifier": {
    input: "text", inputLabel: "CSS", sample: "/* Buttons */\n.button {\n  color: #fff;\n  background: url(\"img/a b.png\");\n  margin: 0 auto ;\n}\n\n@media (max-width: 600px) {\n  .button { padding: 4px 8px; }\n}\n",
    options: [{ key: "mode", label: "Output", type: "select", choices: [["minify", "Minified"], ["format", "Formatted"]], default: "minify" }],
    run: ({ text }, o) => { const out = o.mode === "format" ? E.formatCss(text) : E.minifyCss(text); return { text: out, note: o.mode === "format" ? undefined : `${text.length.toLocaleString("en")} → ${out.length.toLocaleString("en")} characters` }; },
    outputLabel: "Result", file: (o) => (o.mode === "format" ? "styles.css" : "styles.min.css"), mime: "text/css",
  },
  "json-to-xml": {
    input: "text", inputLabel: "JSON", sample: '{"book":{"title":"Rivers & Hills","year":2026,"tags":["travel","India"],"price":null}}',
    options: [{ key: "root", label: "Root element", type: "text", default: "root" }],
    run: ({ text }, o) => ({ text: E.jsonToXml(E.parseJson(text), s(o.root) || "root") }),
    outputLabel: "XML", file: () => "data.xml", mime: "application/xml",
  },
  "http-status-codes": {
    input: "text", short: true, inputLabel: "Code or word (leave empty for all)", allowEmpty: true, placeholder: "404, 5xx or timeout", sample: "4xx",
    run: ({ text }) => httpStatusResult(text),
  },
  "mime-type-lookup": {
    input: "text", short: true, inputLabel: "File extension or type (leave empty for all)", allowEmpty: true, placeholder: ".docx or image", sample: "docx",
    run: ({ text }) => mimeTypeResult(text),
  },
  "morse-code": {
    input: "text", inputLabel: "Text or Morse code", sample: (o) => o.mode === "decode" ? E.toMorse("SOS help").text : "SOS help",
    options: [{ key: "mode", label: "Direction", type: "select", choices: [["encode", "Text to Morse"], ["decode", "Morse to text"]], default: "encode" }],
    run: ({ text }, o) => { if (o.mode === "decode") return { text: E.fromMorse(text) }; const r = E.toMorse(text); return { text: r.text, note: r.skipped.length ? `No Morse code for: ${r.skipped.join(" ")}` : "Letters are separated by spaces and words by /." }; },
    outputLabel: "Result",
  },
  "caesar-cipher": {
    input: "text", inputLabel: "Text", sample: "Meet at the old gate at noon.",
    options: [{ key: "shift", label: "Shift", type: "number", default: 13, min: -25, max: 25 }, { key: "mode", label: "Direction", type: "select", choices: [["encode", "Encode"], ["decode", "Decode"]], default: "encode" }],
    run: ({ text }, o) => ({ text: E.caesar(text, (o.mode === "decode" ? -1 : 1) * Number(o.shift)), note: "A puzzle cipher, not encryption: anyone can reverse it." }),
    outputLabel: "Result",
  },

  // ---------------- Text
  "word-frequency": {
    input: "text", inputLabel: "Text", sample: SAMPLE_PROSE,
    options: [{ key: "skip", label: "Skip common words (the, and, of…)", type: "check", default: true }, { key: "min", label: "Shortest word", type: "number", default: 1, min: 1, max: 20 }],
    run: ({ text }, o) => {
      const f = E.wordFrequency(text, { skipCommon: !!o.skip, min: Number(o.min) });
      if (!f.length) throw new Error("No words found.");
      const total = f.reduce((a, [, c]) => a + c, 0);
      return { table: { head: ["Word", "Count", "Share"], rows: f.slice(0, 500).map(([w, c]) => [w, s(c), `${((c / total) * 100).toFixed(1)}%`]) }, text: f.map(([w, c]) => `${w},${c}`).join("\n"), note: `${f.length} different words${f.length > 500 ? " (table shows the top 500)" : ""}.` };
    },
    outputLabel: "As CSV", file: () => "word-frequency.csv", mime: "text/csv",
  },
  "remove-line-breaks": {
    input: "text", inputLabel: "Text", sample: "This sentence was copied\nfrom a PDF, so it breaks\nin odd places.\n\nA second paragraph\nstays separate.",
    options: [{ key: "mode", label: "Replace line breaks with", type: "select", choices: [["paragraphs", "Spaces, but keep paragraphs"], ["space", "Spaces"], ["none", "Nothing"]], default: "paragraphs" }],
    run: ({ text }, o) => ({ text: E.removeLineBreaks(text, o.mode as "space") }),
    outputLabel: "Result",
  },
  "add-prefix-suffix": {
    input: "text", inputLabel: "Lines", sample: "apple\nbanana\ncherry",
    options: [{ key: "prefix", label: "Add before each line", type: "text", default: "- " }, { key: "suffix", label: "Add after each line", type: "text", default: "" }, { key: "skip", label: "Skip empty lines", type: "check", default: true }],
    run: ({ text }, o) => ({ text: E.prefixSuffix(text, s(o.prefix), s(o.suffix), !!o.skip) }),
    outputLabel: "Result",
  },
  "join-lines": {
    input: "text", inputLabel: "Lines", sample: "apple\nbanana\ncherry",
    options: [{ key: "sep", label: "Join with (\\n is a new line, \\t a tab)", type: "text", default: ", " }],
    run: ({ text }, o) => ({ text: E.joinLines(text, s(o.sep)) }),
    outputLabel: "Result",
  },
  "split-text": {
    input: "text", inputLabel: "Text", sample: "apple, banana, cherry, dates",
    options: [{ key: "sep", label: "Split at (\\t is a tab)", type: "text", default: "," }, { key: "keepEmpty", label: "Keep empty items as blank lines", type: "check", default: true }],
    run: ({ text }, o) => ({ text: E.splitText(text, s(o.sep), true, o.keepEmpty !== false) }),
    outputLabel: "One item per line",
  },
  "word-wrap": {
    input: "text", inputLabel: "Text", sample: SAMPLE_PROSE,
    options: [{ key: "width", label: "Characters per line", type: "number", default: 40, min: 10, max: 500 }],
    run: ({ text }, o) => ({ text: E.wrapText(text, Number(o.width)), note: "Words longer than the width stay on their own line." }),
    outputLabel: "Result",
  },
  "extract-from-text": {
    input: "text", inputLabel: "Text", sample: SAMPLE_CONTACTS,
    options: [{ key: "kind", label: "Find", type: "select", choices: [["emails", "Email addresses"], ["urls", "Links (URLs)"], ["phones", "Phone numbers"], ["numbers", "Numbers"], ["hashtags", "Hashtags"], ["mentions", "@mentions"]], default: "emails" }, { key: "unique", label: "Remove duplicates", type: "check", default: true }],
    run: ({ text }, o) => { if (o.kind === "emails" && text.length > 50_000) throw new Error("Use up to 50,000 characters of your own text. Bulk extraction is unavailable.");
      const r = E.extract(text, o.kind as E.ExtractKind, !!o.unique);
      if (o.kind === "emails" && r.length > 100) throw new Error("Bulk extraction is unavailable. Limit the selection to 100 addresses."); if (!r.length) throw new Error("None found."); return { text: r.join("\n"), note: `${r.length} found. Patterns catch common formats and can miss unusual ones.` }; },
    outputLabel: "Found",
  },
  "strip-html-tags": {
    input: "text", inputLabel: "HTML", sample: "<h1>Notice</h1><p>Offices are <b>closed</b> on 25&nbsp;Dec.</p><script>alert(1)</script><ul><li>Apply online</li><li>Call &amp; ask</li></ul>",
    options: [{ key: "lines", label: "Keep paragraphs on separate lines", type: "check", default: true }],
    run: ({ text }, o) => ({ text: E.stripHtml(text, !!o.lines), note: "Scripts and styles are removed. Nothing in the HTML is run or loaded." }),
    outputLabel: "Plain text",
  },
  "fancy-text": {
    input: "text", short: true, inputLabel: "Text", sample: "Hello World 2026",
    run: ({ text }) => ({ table: { head: ["Style", "Text"], rows: E.fancyText(text) }, note: "These are special Unicode letters: screen readers may read them oddly and search may not find them. Avoid them for names and important text." }),
  },
  "upside-down-text": {
    input: "text", inputLabel: "Text", sample: "Hello, world!",
    run: ({ text }) => ({ text: E.upsideDown(text) }),
    outputLabel: "Upside down",
  },
  "text-repeater": {
    input: "text", inputLabel: "Text", sample: "Happy birthday!",
    options: [{ key: "times", label: "Times", type: "number", default: 5, min: 1, max: 10000 }, { key: "sep", label: "Between copies", type: "select", choices: [["", "Nothing"], [" ", "Space"], ["\n", "New line"], [", ", "Comma"]], default: "\n" }],
    run: ({ text }, o) => {
      const times = Number(o.times), sep = s(o.sep);
      const item = sep === ", " ? text.trim() : text;
      if (!Number.isInteger(times) || times < 1 || times > 10_000) throw new Error("Repeat 1 to 10,000 times.");
      if (item.length * times + sep.length * (times - 1) > 5_000_000) throw new Error("That would be over 5 million characters.");
      return { text: Array(times).fill(item).join(sep) };
    },
    outputLabel: "Result",
  },
  "random-line-picker": {
    input: "text", inputLabel: "List, one item per line", sample: "Asha\nBen\nChen\nDivya\nEmeka\nFatima", regenerate: "Pick again",
    options: [{ key: "count", label: "How many", type: "number", default: 1, min: 1, max: 1000 }],
    run: ({ text }, o) => {
      const items = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (!items.length) throw new Error("Type a list with one item per line.");
      const count = Number(o.count);
      if (!Number.isInteger(count) || count < 1 || count > 1000) throw new Error("Enter a whole number from 1 to 1,000 for the count.");
      if (count > items.length) throw new Error(`Only ${items.length} non-empty lines available. Reduce the count or add more lines.`);
      const a = [...items];
      for (let i = a.length - 1; i > 0; i--) { const j = E.randomBelow(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; }
      return { text: a.slice(0, count).join("\n"), note: `Picked ${count} of ${items.length} lines. Duplicate lines are separate entries and may give the same text.` };
    },
    outputLabel: "Picked",
  },

  // ---------------- Security and checks
  "iban-validator": {
    input: "text", short: true, inputLabel: "IBAN", sample: "GB82 WEST 1234 5698 7654 32",
    run: ({ text }) => { const r = E.validateIban(text); return { rows: [["Result", r.valid ? "Valid format and check digits" : "Not valid"], ["Country", r.country], ["Grouped", r.formatted]], note: r.reason ?? "Valid means correctly typed. It can't tell whether the account exists." }; },
  },
  "gstin-validator": {
    input: "text", short: true, inputLabel: "GSTIN", sample: "27AAPFU0939F1ZV",
    run: ({ text }) => { const r = E.validateGstin(text); return { rows: r.valid ? [["Result", "Valid format and check character"], ["State code", r.state!], ["PAN (masked)", r.pan!.slice(0, 5) + "••••" + r.pan!.slice(-1)]] : [["Result", "Not valid"]], note: r.reason ?? "Only the common PAN-based format and checksum match. State assignment, identity and registration are not verified. Confirm them on the official GST portal." }; },
  },
  "isbn-validator": {
    input: "text", short: true, inputLabel: "ISBN", sample: "978-0-306-40615-7",
    run: ({ text }) => { const r = E.validateIsbn(text); return { rows: r.valid ? [["Result", "Valid"], ["ISBN-13", r.isbn13 ?? "—"], ["ISBN-10", r.isbn10 ?? "— (979 numbers have none)"]] : [["Result", "Not valid"]], note: r.reason }; },
  },

  // ---------------- Calculators (everyday)
  "bmi-calculator": {
    input: "none",
    options: [
      { key: "weight", label: "Weight (kg)", type: "number", default: 70, ...E.BMI_LIMITS.weight, step: 0.1 },
      { key: "height", label: "Height (cm)", type: "number", default: 170, ...E.BMI_LIMITS.height, step: 0.1 },
    ],
    run: (_, o) => { const r = E.bmi(Number(o.weight), Number(o.height)); return { rows: [["BMI", s(r.bmi)], ["Category (WHO adult ranges)", r.category]], note: "BMI is a rough screening number for adults. It doesn't account for muscle, age or ethnicity; ask a doctor about your health." }; },
  },
  "tip-calculator": {
    input: "none",
    options: [{ key: "bill", label: "Bill", type: "number", default: 1000, min: 0, max: 1e9, step: 0.01 }, { key: "tip", label: "Tip %", type: "number", default: 10, min: 0, max: 100, step: 0.5 }, { key: "people", label: "People", type: "number", default: 2, min: 1, max: 100 }],
    run: (_, o) => {
      const { tip, grand } = billWithTip(Number(o.bill), Number(o.tip));
      return { rows: [
        ["Tip", formatCents(BigInt(tip))],
        ["Total", formatCents(BigInt(grand))],
        ...paymentRows(BigInt(grand), Number(o.people), "Each person pays"),
      ] };
    },
  },
  "discount-calculator": {
    input: "none",
    options: [{ key: "price", label: "Price", type: "number", default: 2499, min: 0, max: 1e9, step: 0.01 }, { key: "off", label: "Discount %", type: "number", default: 20, min: 0, max: 100, step: 0.5 }, { key: "extra", label: "Extra discount % (applied after)", type: "number", default: 0, min: 0, max: 100, step: 0.5 }],
    run: (_, o) => { const p = Number(o.price), a = p * (1 - Number(o.off) / 100), f = a * (1 - Number(o.extra) / 100); return { rows: [["Final price", n2(f)], ["You save", n2(p - f)], ["Total discount", `${num(p ? ((p - f) / p) * 100 : 0, 2)}%`]], note: Number(o.extra) ? "Two discounts multiply: 20% then 10% is 28% off, not 30%." : undefined }; },
  },
  "gst-calculator": {
    input: "none",
    options: [{ key: "amount", label: "Amount", type: "number", default: 1000, min: 0, max: 1e12, step: 0.01 }, { key: "rate", label: "Tax rate %", type: "number", default: 18, min: 0, max: 100, step: 0.01 }, { key: "mode", label: "The amount", type: "select", choices: [["add", "Excludes tax (add it)"], ["remove", "Includes tax (take it out)"]], default: "add" }],
    run: (_, o) => {
      const { net, tax, gross } = taxCents(Number(o.amount), Number(o.rate), o.mode === "remove" ? "remove" : "add");
      const half = tax / 2n;
      return {
        rows: [
          ["Before tax", formatCents(net)],
          ["Tax", formatCents(tax)],
          tax % 2n === 0n
            ? ["Half of the tax (CGST or SGST in India)", formatCents(half)]
            : ["Tax split (CGST + SGST in India)", `${formatCents(half + 1n)} + ${formatCents(half)}`],
          ["After tax", formatCents(gross)],
        ],
        note: "Works for GST, VAT, HST or sales tax. Check the rate that applies to your item.",
      };
    },
  },
  "statistics-calculator": {
    input: "text", inputLabel: "Numbers", placeholder: "4, 8, 15, 16, 23, 42", sample: "4, 8, 15, 16, 23, 42, 8",
    run: ({ text }) => { const r = E.stats(text); return { rows: [["Count", s(r.count)], ["Sum", num(r.sum)], ["Mean (average)", num(r.mean)], ["Median", num(r.median)], ["Mode", r.modes.length ? r.modes.map((x) => num(x)).join(", ") : "None (no repeats)"], ["Smallest", num(r.min)], ["Largest", num(r.max)], ["Range", num(r.range)], ["Standard deviation (population)", num(r.sd)], ["Standard deviation (sample)", r.sampleSd === null ? "Undefined (at least two values required)" : num(r.sampleSd)]] }; },
  },
  "aspect-ratio-calculator": {
    input: "none",
    options: [{ key: "w", label: "Width", type: "number", default: 1920, min: 1, max: 100000 }, { key: "h", label: "Height", type: "number", default: 1080, min: 1, max: 100000 }, { key: "nw", label: "New width", type: "number", default: 1280, min: 1, max: 100000 }],
    run: (_, o) => { const r = E.aspectRatio(Number(o.w), Number(o.h)); const nh = (Number(o.nw) * Number(o.h)) / Number(o.w); return { rows: [["Aspect ratio", r.ratio], ["As a number", s(r.decimal)], [`Height for width ${o.nw}`, num(nh, 2)]] }; },
  },
  "data-size-converter": {
    input: "none",
    options: [{ key: "value", label: "Size", type: "number", default: 1, min: 0, max: 1e18, step: 0.001 }, { key: "unit", label: "Unit", type: "select", choices: [["B", "Bytes"], ["KB", "KB (1000)"], ["MB", "MB"], ["GB", "GB"], ["TB", "TB"], ["KiB", "KiB (1024)"], ["MiB", "MiB"], ["GiB", "GiB"], ["TiB", "TiB"]], default: "GB" }],
    run: (_, o) => { const r = E.dataSize(Number(o.value), s(o.unit)); return { table: { head: ["Decimal unit", "Value", "Binary unit", "Value"], rows: r.decimal.map(([u, v], i) => [u, v, r.binary[i]![0], r.binary[i]![1]]) }, note: "Drive makers use decimal units (1 GB = 1,000,000,000 bytes); Windows shows binary ones, so a 1 TB drive shows as about 931 GB." }; },
  },
  "time-zone-converter": {
    input: "text", short: true, inputLabel: "Date and time", placeholder: "2026-12-06 14:30", sample: "2026-12-06 09:00",
    options: [{ key: "from", label: "In time zone", type: "select", choices: ZONES, default: "Asia/Kolkata" }, { key: "to", label: "Convert to", type: "select", choices: ZONES, default: "America/Toronto" }],
    run: ({ text }, o) => {
      const d = E.zonedTime(text, s(o.from));
      const others = ["UTC", "Europe/London", "America/New_York", "Asia/Singapore"].filter((z) => z !== o.from && z !== o.to);
      return { rows: [[s(o.from), E.formatInZone(d, s(o.from))], [s(o.to), E.formatInZone(d, s(o.to))], ...others.map((z) => [z, E.formatInZone(d, z)] as [string, string])], note: "Daylight saving is applied using your browser's time zone data." };
    },
  },
  "day-of-week-calculator": {
    input: "text", short: true, inputLabel: "Date", placeholder: "YYYY-MM-DD", sample: "2026-08-15",
    run: ({ text }) => {
      const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text.trim());
      if (!m) throw new Error("Type the date as YYYY-MM-DD.");
      const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
      if (d.getUTCMonth() !== +m[2]! - 1) throw new Error("That date doesn't exist.");
      const start = Date.UTC(+m[1]!, 0, 1), dayOfYear = Math.round((d.getTime() - start) / 864e5) + 1;
      const year = +m[1]!, leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      const today = new Date(); const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
      const diff = Math.round((d.getTime() - t0) / 864e5);
      // ISO week number.
      const th = new Date(d.getTime()); th.setUTCDate(th.getUTCDate() + 3 - ((th.getUTCDay() + 6) % 7));
      const week = 1 + Math.round(((th.getTime() - Date.UTC(th.getUTCFullYear(), 0, 4)) / 864e5 - 3 + ((new Date(Date.UTC(th.getUTCFullYear(), 0, 4)).getUTCDay() + 6) % 7)) / 7);
      return { rows: [["Day of the week", d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })], ["Day of the year", `${dayOfYear} of ${leap ? 366 : 365}`], ["ISO week", s(week)], ["Leap year", leap ? "Yes" : "No"], ["From today", diff === 0 ? "Today" : diff > 0 ? `In ${diff.toLocaleString("en")} days` : `${(-diff).toLocaleString("en")} days ago`]] };
    },
  },
};
