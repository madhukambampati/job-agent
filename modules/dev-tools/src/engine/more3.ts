/** Fourth batch: JSON difference, SQL, HTML, cURL, links, addresses, sample data and keys. */

import { comparisonNumber, parseJson } from "./json";

const enc = new TextEncoder();
const b64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64url = (b: Uint8Array) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n: number) => { const b = new Uint32Array(1); const limit = 2 ** 32 - 2 ** 32 % n; do crypto.getRandomValues(b); while (b[0]! >= limit); return b[0]! % n; };
const parse = (text: string, name: string): unknown => { try { return JSON.parse(text); } catch (e) { throw new Error(`${name}: ${(e as Error).message}`); } };

// ---------------- JSON
export interface Change { path: string; kind: "added" | "removed" | "changed"; from: string; to: string }
export function jsonDiff(a: string, b: string): Change[] {
  const read = (text: string, label: string) => {
    try { return parseJson(text, "compare"); }
    catch (error) { throw new Error(`${label}: ${(error as Error).message}`); }
  };
  const out: Change[] = [], show = (v: unknown) => JSON.stringify(v) ?? "";
  const kind = (v: unknown) => Array.isArray(v) ? "array" : v === null ? "null" : typeof v;
  const walk = (x: unknown, y: unknown, path: string) => {
    const left = comparisonNumber(x), right = comparisonNumber(y);
    if (left !== undefined || right !== undefined) {
      if (left !== right) out.push({ path, kind: "changed", from: show(x), to: show(y) });
    } else if (kind(x) === kind(y) && x && typeof x === "object") {
      const p = x as Record<string, unknown>, q = y as Record<string, unknown>;
      for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) {
        const at = Array.isArray(x) ? `${path}[${k}]` : /^[\w$]+$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`;
        if (!Object.hasOwn(q, k)) out.push({ path: at, kind: "removed", from: show(p[k]), to: "" });
        else if (!Object.hasOwn(p, k)) out.push({ path: at, kind: "added", from: "", to: show(q[k]) });
        else walk(p[k], q[k], at);
      }
    } else if (x !== y) out.push({ path, kind: "changed", from: show(x), to: show(y) });
  };
  walk(read(a, "First JSON"), read(b, "Second JSON"), "$");
  return out;
}

export function jsonToSql(text: string, table: string, mysql: boolean, caseSensitiveColumns = false): string {
  const data = parseJson(text), rows = Array.isArray(data) ? data : [data];
  if (!rows.length || rows.some(r => !r || typeof r !== "object" || Array.isArray(r))) throw new Error("Use one object, or a list of objects.");
  if (!table.trim()) throw new Error("Enter a table name.");
  const cols = [...new Set(rows.flatMap(r => Object.keys(r as object)))];
  if (!cols.length) throw new Error("The objects have no fields.");
  if (!caseSensitiveColumns) {
    const names = new Map<string, string>();
    for (const col of cols) {
      // SQLite folds ASCII letters even inside quoted identifiers.
      const key = mysql ? col.toLowerCase() : col.replace(/[A-Z]/g, ch => ch.toLowerCase());
      const other = names.get(key);
      if (other !== undefined) {
        throw new Error(`${mysql ? "MySQL" : "SQLite"} treats "${other}" and "${col}" as the same column. Rename one of the fields.${mysql ? "" : " For distinct quoted names, choose PostgreSQL only."}`);
      }
      names.set(key, col);
    }
  }
  const q = mysql ? "`" : '"', name = (s: string) => q + s.replaceAll(q, q + q) + q;
  const value = (v: unknown): string => v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE")
    : `'${(typeof v === "string" ? v : JSON.stringify(v)).replaceAll("'", "''").replace(/\\/g, m => mysql ? "\\\\" : m)}'`;
  const field = (row: Record<string, unknown>, col: string) => Object.hasOwn(row, col) ? row[col] : undefined;
  const type = (c: string) => {
    const v = rows.map(r => field(r, c)).filter(x => x !== null && x !== undefined);
    return v.length && v.every(x => typeof x === "boolean") ? "BOOLEAN" : v.length && v.every(x => Number.isInteger(x)) ? "BIGINT" : v.length && v.every(x => typeof x === "number") ? "DOUBLE PRECISION" : "TEXT";
  };
  return `CREATE TABLE ${name(table.trim())} (\n${cols.map(c => `  ${name(c)} ${type(c)}`).join(",\n")}\n);\n\nINSERT INTO ${name(table.trim())} (${cols.map(name).join(", ")}) VALUES\n`
    + rows.map(r => `  (${cols.map(c => value(field(r, c))).join(", ")})`).join(",\n") + ";\n";
}

// ---------------- HTML to Markdown
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", rupee: "₹", euro: "€", pound: "£" };
const entities = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) => {
  if (e[0] !== "#") return ENT[e] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});
const attr = (tag: string, name: string) => entities(tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>"']+))`, "i"))?.slice(1).find(x => x !== undefined) ?? "");
/** Links that only open a page, a mail or a call. Anything that could run code gives "". */
const safeLink = (href: string, picture = false) => {
  const v = plainUrl(href), scheme = v.match(/^([a-z][a-z0-9+.-]*):/)?.[1];
  if (scheme && !/^(?:https?|mailto|tel)$/.test(scheme) && !(picture && /^data:image\/(?:png|jpe?g|gif|webp);/.test(v))) return "";
  return href.trim().replace(/[()<>\s\p{Cc}]/gu, c => c === "(" ? "%28" : c === ")" ? "%29" : encodeURIComponent(c));
};
/** Page text stays text: it must not turn into a link or a tag when the Markdown is read. */
const literal = (s: string) => s.replace(/\](?=[([:])/g, "\\]").replace(/<(?=[a-z/!?])/gi, "\\<");
/** Reads tags one by one. Scripts, styles and comments are dropped; unknown tags keep their text. */
export function htmlToMarkdown(html: string): string {
  let out = "", pre = false, code = false, cell: string | null = null, row: string[] = [], rows = 0;
  const lists: { ordered: boolean; n: number }[] = [], links: string[] = [];
  const quotes: string[] = [];
  const put = (s: string) => { if (cell !== null) cell += s; else out += s; };
  const block = () => { if (cell !== null) { cell += " "; return; } out = out.replace(/[ \t]+$/, ""); out = out.trim() ? out.replace(/\n*$/, "") + "\n\n" : ""; };
  const line = () => { if (cell !== null) { cell += " "; return; } out = out.replace(/[ \t]+$/, "") + "\n"; };
  const src = html.replace(/<!--[\s\S]*?-->|<(script|style|head|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, "");
  for (const t of src.match(/<\/?[a-z](?:"[^"]*"|'[^']*'|[^"'>])*>|<\/?[a-z][^>]*>|<![^>]*>|[^<]+|</gi) ?? []) {
    const m = t.match(/^<(\/?)([a-z][\w-]*)/i);
    if (!m) {
      if (t.startsWith("<!")) continue;
      if (pre) { put(entities(t)); continue; }
      const s = code ? entities(t.replace(/\s+/g, " ")) : literal(entities(t.replace(/\s+/g, " "))), host = cell ?? out;
      put(/(^|\s)$/.test(host) ? s.replace(/^ /, "") : s);
      continue;
    }
    const open = !m[1], tag = m[2]!.toLowerCase();
    if (/^h[1-6]$/.test(tag)) { block(); if (open) put("#".repeat(Number(tag[1])) + " "); }
    else if (/^(p|div|section|article|header|footer|main|figure|table)$/.test(tag)) { if (tag === "table") rows = 0; if (!(lists.length && tag !== "table")) block(); }
    else if (tag === "br") put(cell !== null ? " " : "  \n");
    else if (tag === "hr") { block(); put("---"); block(); }
    else if (tag === "strong" || tag === "b") put("**");
    else if (tag === "em" || tag === "i") put("*");
    else if (tag === "del" || tag === "s") put("~~");
    else if (tag === "code" && !pre) { put("`"); code = open; }
    else if (tag === "pre") { block(); if (open) { put("```\n"); pre = true; } else { pre = false; out = out.replace(/\s*$/, "") + "\n```"; block(); } }
    else if (tag === "blockquote") { block(); if (open) { quotes.push(out); out = ""; } else if (quotes.length) { const inner = out.trim(); out = quotes.pop()! + (inner ? inner.split("\n").map(l => `> ${l}`.trimEnd()).join("\n") : ""); block(); } }
    else if (tag === "a") { if (open) { const to = safeLink(attr(t, "href")); links.push(to); if (to) put("["); } else { const to = links.pop(); if (to) put(`](${to})`); } }
    else if (tag === "img") { const alt = literal(attr(t, "alt")), src = safeLink(attr(t, "src"), true); put(src ? `![${alt}](${src})` : alt); }
    else if (tag === "ul" || tag === "ol") { if (open) { if (!lists.length) block(); lists.push({ ordered: tag === "ol", n: 0 }); } else { lists.pop(); if (!lists.length) block(); } }
    else if (tag === "li" && open) { const l = lists.at(-1) ?? { ordered: false, n: 0 }; if (out.trim() && !out.endsWith("\n")) line(); put("   ".repeat(Math.max(0, lists.length - 1)) + (l.ordered ? `${++l.n}. ` : "- ")); }
    else if (tag === "td" || tag === "th") { if (open) cell = ""; else { row.push((cell ?? "").trim().replaceAll("|", "\\|")); cell = null; } }
    else if (tag === "tr") {
      if (open) row = [];
      else if (row.length) { if (rows) line(); put(`| ${row.join(" | ")} |`); if (!rows++) { line(); put(`|${" --- |".repeat(row.length)}`); } }
    }
  }
  while (quotes.length) out = quotes.pop()! + out;
  return out.split("\n").map(l => l.replace(/(?<! ) $/, "")).join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

// ---------------- cURL
export function shellWords(text: string): string[] {
  const s = text.replace(/\\\r?\n/g, " ").trim(), out: string[] = [];
  let word = "", has = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === "'") { const e = s.indexOf("'", i + 1); if (e < 0) throw new Error("A single quote is not closed."); word += s.slice(i + 1, e); i = e; has = true; }
    else if (c === '"') { has = true; for (i++; s[i] !== '"'; i++) { if (i >= s.length) throw new Error("A double quote is not closed."); if (s[i] === "\\" && /["\\$`]/.test(s[i + 1] ?? "")) i++; word += s[i]; } }
    else if (c === "\\") { word += s[++i] ?? ""; has = true; }
    else if (/\s/.test(c)) { if (has || word) out.push(word); word = ""; has = false; }
    else word += c;
  }
  if (has || word) out.push(word);
  return out;
}
export interface Request { url: string; method: string; headers: [string, string][]; body?: string }
const VALUE = /^(-[XHdubAeomxw]|--(request|header|data|data-raw|data-ascii|data-binary|data-urlencode|json|user|cookie|user-agent|referer|url|output|max-time|connect-timeout|proxy|retry|write-out|cacert|cert|key))$/;
// These change how curl prints, retries or connects, not what the request says.
const NO_VALUE = /^(-[#0-9afgijklnpqsvLNOSR]|--(silent|show-error|location|location-trusted|insecure|verbose|include|compressed|fail|fail-with-body|globoff|progress-bar|no-progress-meter|no-buffer|remote-name|remote-time|junk-session-cookies|tcp-nodelay|tcp-fastopen|no-keepalive|ipv4|ipv6|http1\.0|http1\.1|http2|http2-prior-knowledge|http3|tlsv1\.[0-3]|tlsv1|ssl-reqd|path-as-is|disable|parallel))$/;
export function readCurl(text: string): Request {
  const w = shellWords(text);
  if (w.shift() !== "curl") throw new Error("Paste a command that starts with curl.");
  const headers: [string, string][] = [], data: string[] = [];
  let url = "", method = "", get = false, json = false;
  // Joined short options: -sSLX POST means -s -S -L -X POST.
  for (let i = 0; i < w.length; i++) { const m = /^-([#0-9afgijklnpqsvLNOSRGI]+)([XHdubAeFomxw].*)?$/.exec(w[i]!); if (m && !(i && VALUE.test(w[i - 1]!)) && w[i]!.length > 2) w.splice(i, 1, ...[...m[1]!].map(c => `-${c}`), ...(m[2] ? [`-${m[2]}`] : [])); }
  for (let i = 0; i < w.length; i++) {
    let a = w[i]!, given: string | undefined;
    if (/^--[\w-]+=/.test(a)) { given = a.slice(a.indexOf("=") + 1); a = a.slice(0, a.indexOf("=")); }
    else if (/^-[XHdubAe]./.test(a)) { given = a.slice(2); a = a.slice(0, 2); }
    const val = () => { const v = given ?? w[++i]; if (v === undefined) throw new Error(`${a} needs a value.`); return v; };
    if (a === "-X" || a === "--request") method = val().toUpperCase();
    else if (a === "-H" || a === "--header") { const h = val(), c = h.indexOf(":"); if (c > 0) headers.push([h.slice(0, c).trim(), h.slice(c + 1).trim()]); }
    else if (/^(-d|--data|--data-raw|--data-ascii|--data-binary|--data-urlencode|--json)$/.test(a)) {
      const v = val();
      if (a !== "--data-raw" && v.startsWith("@")) throw new Error("This command sends a file from your computer (@file), which can't be converted.");
      json ||= a === "--json";
      const eq = v.indexOf("=");
      data.push(a === "--data-urlencode" ? eq > 0 ? `${v.slice(0, eq)}=${encodeURIComponent(v.slice(eq + 1))}` : encodeURIComponent(v.slice(eq + 1)) : v);
    }
    else if (a === "-u" || a === "--user") headers.push(["Authorization", `Basic ${b64(enc.encode(val()))}`]);
    else if (a === "-b" || a === "--cookie") headers.push(["Cookie", val()]);
    else if (a === "-A" || a === "--user-agent") headers.push(["User-Agent", val()]);
    else if (a === "-e" || a === "--referer") headers.push(["Referer", val()]);
    else if (a === "-G" || a === "--get") get = true;
    else if (a === "-I" || a === "--head") method = "HEAD";
    else if (a === "--url") url = val();
    else if (/^(-F|--form)$/.test(a)) throw new Error("File and form uploads (-F) can't be converted yet.");
    else if (/^(-o|--output|-m|--max-time|--connect-timeout|-x|--proxy|--retry|-w|--write-out|--cacert|--cert|--key)$/.test(a)) val();
    else if (!a.startsWith("-")) { if (url) throw new Error("There is more than one web address in the command. Convert one request at a time."); url = a; }
    else if (!NO_VALUE.test(a)) throw new Error(`The option ${a} isn't supported. Remove it, with its value if it has one, and try again.`);
  }
  if (!url) throw new Error("No web address found in the command.");
  if (!/^[a-z]+:\/\//i.test(url)) url = `http://${url}`;
  let body = data.length ? data.join(json ? "" : "&") : undefined;
  if (get && body !== undefined) { url += (url.includes("?") ? "&" : "?") + body; body = undefined; }
  if (body !== undefined && !headers.some(h => h[0].toLowerCase() === "content-type")) headers.push(["Content-Type", json ? "application/json" : "application/x-www-form-urlencoded"]);
  return { url, method: method || (body !== undefined ? "POST" : "GET"), headers, body };
}
export function curlTo(text: string, lang: string): string {
  const r = readCurl(text), q = (s: string) => JSON.stringify(s), H = Object.fromEntries(r.headers), has = r.headers.length > 0;
  const obj = (pad: string) => `{\n${Object.entries(H).map(([k, v]) => `${pad}  ${q(k)}: ${q(v)}`).join(",\n")}\n${pad}}`;
  if (lang === "python") return `import requests\n\nresponse = requests.request(\n    ${q(r.method)},\n    ${q(r.url)},\n${has ? `    headers=${obj("    ")},\n` : ""}${r.body !== undefined ? `    data=${q(r.body)}.encode("utf-8"),\n` : ""}    timeout=30,\n)\nresponse.raise_for_status()\nprint(response.text)\n`;
  if (lang === "axios") return `import axios from "axios";\n\nconst { data } = await axios({\n  method: ${q(r.method.toLowerCase())},\n  url: ${q(r.url)},\n${has ? `  headers: ${obj("  ")},\n` : ""}${r.body !== undefined ? `  data: ${q(r.body)},\n` : ""}});\nconsole.log(data);\n`;
  return `const response = await fetch(${q(r.url)}, {\n  method: ${q(r.method)},\n${has ? `  headers: ${obj("  ")},\n` : ""}${r.body !== undefined ? `  body: ${q(r.body)},\n` : ""}});\nif (!response.ok) throw new Error(\`HTTP \${response.status}\`);\nconsole.log(await response.text());\n`;
}

// ---------------- Links
const TRACK = /^(utm_.+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|igshid|igsh|mc_cid|mc_eid|_hs(enc|mi)|hsctatracking|mkt_tok|oly_(anon|enc)_id|vero_id|wickedid|_openstat|ref_src|ref_url|si|spm|scm|pd_rd_.+|pf_rd_.+|_branch_match_id)$/i;
/** Separate surrounding prose before dropping a final query parameter.
 * Keep balanced brackets inside URLs, including IPv6 hosts and wiki titles. */
function linkEnd(raw: string): number {
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const balance: Record<string, number> = { "(": 0, "[": 0, "{": 0 };
  for (const c of raw) {
    if (c in balance) balance[c]!++;
    else if (pairs[c]) balance[pairs[c]!]!--;
  }
  let end = raw.length;
  while (end) {
    const c = raw[end - 1]!, opener = pairs[c];
    if (opener && balance[opener]! < 0) balance[opener]!++;
    else if (!/[.,!?;:…。，！？；：”’»]/u.test(c)) break;
    end--;
  }
  return end;
}
export function cleanLinks(text: string) {
  let removed = 0;
  const out = text.replace(/https?:\/\/[^\s<>"']+/gi, raw => {
    const at = raw.indexOf("?");
    if (at < 0 || raw.slice(0, at).includes("#")) return raw;
    const link = raw.slice(0, linkEnd(raw)), hash = link.indexOf("#", at);
    let u: URL; try { u = new URL(link); } catch { return raw; }
    const q = link.slice(at + 1, hash < 0 ? undefined : hash).split("&").filter(Boolean), keep = q.filter(p => {
      let k = p.split("=")[0]!; try { k = decodeURIComponent(k); } catch { /* keep as typed */ }
      // "si" is a share tag on video and music sites only; elsewhere it can matter.
      return !TRACK.test(k) || (k.toLowerCase() === "si" && !/(^|\.)(youtube\.com|youtu\.be|spotify\.com)$/.test(u.hostname));
    });
    removed += q.length - keep.length;
    if (q.length === keep.length) return raw;
    return raw.slice(0, at) + (keep.length ? `?${keep.join("&")}` : "") + raw.slice(hash < 0 ? link.length : hash);
  });
  return { text: out, removed };
}
export function utmLink(link: string, tags: Record<string, string>) {
  let u: URL;
  try { u = new URL(/^[a-z]+:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`); } catch { throw new Error("Enter a web address, for example https://example.com/sale"); }
  if (!tags.source?.trim()) throw new Error("Enter a source, such as newsletter or instagram.");
  for (const [k, v] of Object.entries(tags)) if (v.trim()) u.searchParams.set(`utm_${k}`, v.trim()); else u.searchParams.delete(`utm_${k}`);
  return u.href;
}

// ---------------- Addresses
const ip4 = (s: string) => { const p = s.trim().split("."); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || Number(x) > 255)) throw new Error(`"${s.trim()}" is not an IPv4 address.`); return p.reduce((n, x) => n * 256 + Number(x), 0); };
const dotted = (n: number) => [24, 16, 8, 0].map(b => Math.floor(n / 2 ** b) % 256).join(".");
export function rangeToCidr(from: string, to: string): string[] {
  let a = ip4(from); const b = ip4(to), out: string[] = [];
  if (a > b) throw new Error("The first address must not be after the last one.");
  while (a <= b) {
    let bits = 0;
    while (bits < 32 && a % 2 ** (bits + 1) === 0 && a + 2 ** (bits + 1) - 1 <= b) bits++;
    out.push(`${dotted(a)}/${32 - bits}`);
    a += 2 ** bits;
  }
  return out;
}
export function ipv6(text: string) {
  const [addr, prefix] = text.trim().split("/") as [string, string?];
  const bad = () => { throw new Error("That is not an IPv6 address. Example: 2001:db8::1/64"); };
  let s = addr.toLowerCase();
  const v4 = s.match(/(?<=:)\d+\.\d+\.\d+\.\d+$/);
  if (v4) { const n = ip4(v4[0]); s = s.slice(0, v4.index) + `${Math.floor(n / 65536).toString(16)}:${(n % 65536).toString(16)}`; }
  const halves = s.split("::");
  if (halves.length > 2) bad();
  const g = halves.map(h => h ? h.split(":") : []);
  const missing = 8 - g.flat().length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) bad();
  const parts = halves.length === 2 ? [...g[0]!, ...Array<string>(missing).fill("0"), ...g[1]!] : g[0]!;
  if (parts.some(x => !/^[\da-f]{1,4}$/.test(x))) bad();
  if (prefix !== undefined && !(/^\d{1,3}$/.test(prefix) && Number(prefix) <= 128)) throw new Error("The prefix must be 0 to 128.");
  const short = parts.map(x => parseInt(x, 16).toString(16)), n = BigInt("0x" + parts.map(x => x.padStart(4, "0")).join(""));
  let best = [0, 0];
  for (let i = 0; i < 8; i++) { let j = i; while (short[j] === "0") j++; if (j - i > best[1]! && j - i > 1) best = [i, j - i]; }
  const pack = (l: string[], [at, len]: number[]) => len ? `${l.slice(0, at).join(":")}::${l.slice(at! + len!).join(":")}` : l.join(":");
  const full = (x: bigint) => x.toString(16).padStart(32, "0").match(/.{4}/g)!.join(":");
  const bits = prefix === undefined ? 128n : BigInt(prefix), size = 1n << (128n - bits), first = n / size * size;
  return { short: pack(short, best), full: full(n), first: full(first), last: full(first + size - 1n), count: size, prefix };
}

// ---------------- Reference and templates
const CTRL = "NUL SOH STX ETX EOT ENQ ACK BEL BS TAB LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US".split(" ");
export const asciiTable = () => Array.from({ length: 128 }, (_, n) => [String(n), n.toString(16).toUpperCase().padStart(2, "0"), n.toString(8).padStart(3, "0"), n.toString(2).padStart(8, "0"), n < 32 ? CTRL[n]! : n === 32 ? "space" : n === 127 ? "DEL" : String.fromCharCode(n)]);

export const IGNORE: Record<string, string[]> = {
  Node: ["node_modules/", "dist/", "build/", "coverage/", "*.log", ".cache/", ".eslintcache"],
  Python: ["__pycache__/", "*.py[cod]", ".venv/", "venv/", ".pytest_cache/", ".mypy_cache/", "*.egg-info/", "dist/", "build/"],
  Java: ["target/", "build/", ".gradle/", "*.class", "*.jar", "!gradle/wrapper/gradle-wrapper.jar"],
  Android: [".gradle/", "build/", "local.properties", "*.apk", "*.aab", "captures/"],
  "C and C++": ["*.o", "*.obj", "*.a", "*.so", "*.exe", "*.out", "build/"],
  Go: ["bin/", "*.test", "*.out", "go.work"], Rust: ["target/", "**/*.rs.bk"],
};
export function gitignore(kind: string, env: boolean, system: boolean, editors: boolean) {
  const part = (title: string, list: string[]) => `# ${title}\n${list.join("\n")}\n`;
  return [part(kind, IGNORE[kind]!), env && part("Secrets", [".env", ".env.*", "!.env.example", "*.pem", "*.key"]), system && part("Operating system", [".DS_Store", "Thumbs.db", "Desktop.ini"]), editors && part("Editors", [".idea/", ".vscode/*", "!.vscode/extensions.json", "*.swp"])].filter(Boolean).join("\n");
}

const FIRST = "Asha Ravi Meera Arjun Lakshmi Kiran Divya Sanjay Priya Naveen Fatima Imran Grace Daniel Maria Omar Sofia Liam Emma Noah Chen Yuki Amara Kofi".split(" ");
const LAST = "Reddy Sharma Rao Iyer Khan Nair Patel Das Singh Gupta Smith Garcia Brown Okafor Mensah Tanaka Wong Silva Novak Haddad".split(" ");
const CITY = "Hyderabad Pune Vijayawada Chennai Leeds Toronto Sydney Nairobi Madrid Osaka".split(" ");
export const people = (n: number) => Array.from({ length: n }, (_, i) => {
  const first = FIRST[random(FIRST.length)]!, last = LAST[random(LAST.length)]!, d = new Date(Date.UTC(1960 + random(45), random(12), 1 + random(28)));
  return { id: i + 1, name: `${first} ${last}`, email: `${first}.${last}${i + 1}@example.com`.toLowerCase(), city: CITY[random(CITY.length)]!, born: d.toISOString().slice(0, 10), score: random(101), active: random(2) === 1 };
});

// ---------------- Keys and secrets
const pem = (label: string, b: ArrayBuffer) => `-----BEGIN ${label}-----\n${b64(new Uint8Array(b)).match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----\n`;
export async function keyPair(kind: string) {
  const alg = kind.startsWith("RSA") ? { name: "RSA-PSS", modulusLength: Number(kind.slice(4)), publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" } : kind === "Ed25519" ? { name: "Ed25519" } : { name: "ECDSA", namedCurve: kind };
  let pair: CryptoKeyPair;
  try { pair = await crypto.subtle.generateKey(alg, true, ["sign", "verify"]) as CryptoKeyPair; } catch { throw new Error(`This browser can't make ${kind} keys. Choose another type.`); }
  return pem("PRIVATE KEY", await crypto.subtle.exportKey("pkcs8", pair.privateKey)) + "\n" + pem("PUBLIC KEY", await crypto.subtle.exportKey("spki", pair.publicKey));
}
export async function signJwt(payload: string, secret: string, bits: string, minutes: number) {
  const body = parse(payload, "Payload");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("The payload must be a JSON object.");
  if (!secret) throw new Error("Enter a secret.");
  const now = Math.floor(Date.now() / 1000), claims = minutes ? { ...body, iat: now, exp: now + minutes * 60 } : body;
  const head = b64url(enc.encode(JSON.stringify({ alg: `HS${bits}`, typ: "JWT" }))) + "." + b64url(enc.encode(JSON.stringify(claims)));
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: `SHA-${bits}` }, false, ["sign"]);
  return `${head}.${b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(head))))}`;
}
const ROUNDS = 600_000;
const aes = async (pass: string, salt: Uint8Array<ArrayBuffer>, rounds: number, use: KeyUsage) => crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, await crypto.subtle.importKey("raw", enc.encode(pass.normalize("NFC")), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, [use]);
/** Layout: "TK1." then Base64 of 16 bytes salt, 12 bytes nonce, and the AES-256-GCM output. */
export async function lockText(text: string, pass: string) {
  if (pass.length < 8) throw new Error("Use a passphrase of at least 8 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(pass, salt, ROUNDS, "encrypt"), enc.encode(text)));
  const all = new Uint8Array(28 + data.length); all.set(salt); all.set(iv, 16); all.set(data, 28);
  return `TK1.${b64(all)}`;
}
export async function unlockText(text: string, pass: string) {
  const m = text.replace(/\s/g, "").match(/^TK1\.([A-Za-z\d+/]+=*)$/);
  if (!m) throw new Error("This isn't text locked by this tool. It starts with TK1.");
  if (!pass) throw new Error("Enter the passphrase.");
  try {
    const all = unb64(m[1]!);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(16, 28) }, await aes(pass, all.slice(0, 16), ROUNDS, "decrypt"), all.slice(28)));
  } catch { throw new Error("Wrong passphrase, or the text was changed."); }
}

/** Smaller SVG with the same picture. Works on the text; anything with <text>, <style> or <script> keeps its spaces. */
export function optimizeSvg(svg: string, places: number): string {
  let t = cleanSvg(svg).text;
  t = t.replace(/<metadata\b[\s\S]*?<\/metadata>|<metadata\b[^>]*\/>/gi, "").replace(/<(sodipodi|inkscape):[\w-]+\b[^>]*\/>/g, "").replace(/<(sodipodi|inkscape):([\w-]+)\b[\s\S]*?<\/\1:\2>/g, "");
  t = t.replace(/<[a-zA-Z][^\s>/]*(?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*\s*\/?>/g, tag => tag
    .replace(/\s+(?:(?:inkscape|sodipodi|sketch):[\w-]+|xmlns:(?:inkscape|sodipodi|sketch|cc|dc|rdf|svg)|enable-background)\s*=\s*(?:"[^"]*"|'[^']*')/g, "")
    .replace(/(\s(?:d|points|transform|gradientTransform|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|stroke-width|viewBox)\s*=\s*)("[^"]*"|'[^']*')/g, (_, k: string, v: string) => k + short(v, places))
    .replace(/(\s(?:d|points)\s*=\s*)("[^"]*"|'[^']*')/g, (_, k: string, v: string) => k + v.replace(/\s+/g, " ").replace(/\s*([a-zA-Z,])\s*/g, "$1").replace(/^(["'])\s+|\s+(["'])$/g, "$1$2"))
    .replace(/\s+(?=(?:[^"']|"[^"]*"|'[^']*')*$)/g, " ").replace(/ (\/?>)$/, "$1"));
  if (!/<(?:text|style|script|foreignObject)\b/i.test(t) && !/xml:space/.test(t)) t = t.replace(/>\s+</g, "><");
  // The shortening above works on plain text, so what it made is checked once more.
  if (cleanSvg(t).removed) throw new Error("This SVG could not be made safe. Export it again as plain SVG.");
  return t;
}
/** What a browser would read: character codes decoded, and the spaces and control characters it skips left out. */
const plainUrl = (v: string) => entities(v.replace(/&colon;/gi, ":").replace(/&(?:Tab|NewLine);/gi, "")).replace(/[\s\p{Cc}\p{Cf}]+/gu, "").toLowerCase();
const RUNS = /(?:java|vb|live)script:/, ACTIVE = new Set(["script", "foreignobject", "handler", "listener", "iframe", "object", "embed", "link", "meta", "base", "form"]);
/**
 * An SVG without anything that can run or load a page: scripts, event attributes, script links and foreign HTML.
 * It reads the file tag by tag and writes it again, so a file it can't follow is refused, not passed through.
 */
export function cleanSvg(svg: string): { text: string; removed: number } {
  if (!/<svg[\s>]/i.test(svg)) throw new Error("This isn't an SVG file: no <svg> tag was found.");
  const src = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[^>[]*>/gi, "").trim();
  if (/<!(?:DOCTYPE|ENTITY)/i.test(src)) throw new Error("This SVG defines its own entities. Export it again as plain SVG.");
  const bad = () => new Error("This SVG has a broken tag. Export it again from your drawing app.");
  const token = /<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s<>/]+)\s*>|<([a-zA-Z_][^\s<>/="']*)((?:\s+[^\s<>/="']+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|[^<]+/y;
  const open: string[] = [];
  let out = "", removed = 0, skip = 0;
  for (let at = 0; at < src.length; at = token.lastIndex) {
    token.lastIndex = at;
    const m = token.exec(src); if (!m) throw bad();
    const [all, cdata, end, name, attrs, single] = m;
    if (all.startsWith("<?")) continue;
    if (end !== undefined) { if (open.pop() !== end) throw bad(); if (skip) { if (open.length < skip) skip = 0; } else out += `</${end}>`; continue; }
    if (name === undefined) {
      if (skip) continue;
      let text = cdata === undefined ? all : cdata.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      if (/^(?:.*:)?style$/i.test(open.at(-1) ?? "") && RUNS.test(plainUrl(text))) { text = ""; removed++; }
      out += text; continue;
    }
    const tag = name.toLowerCase().replace(/^.*:/, "");
    let keep = "", drop = ACTIVE.has(tag);
    for (const [, key, value] of attrs!.matchAll(/([^\s=]+)\s*=\s*("[^"]*"|'[^']*')/g)) {
      const k = key!.toLowerCase().replace(/^.*:/, ""), v = plainUrl(value!.slice(1, -1));
      if (k === "attributename" && /^(?:.*:)?on/.test(v)) drop = true;
      const picture = /^data:(?:image\/(?:png|jpe?g|gif|webp|avif|bmp)|font\/|application\/(?:x-)?font)/.test(v) || (/^(?:fe)?image$/.test(tag) && v.startsWith("data:image/svg+xml"));
      if (/^on/.test(k) || k === "srcdoc" || RUNS.test(v) || (/^(?:href|src|to|from|by|values)$/.test(k) && v.includes("data:") && !picture)) { if (!skip && !drop) removed++; continue; }
      keep += ` ${key}=${value!.replace(/</g, "&lt;")}`;
    }
    if (drop && !skip) { removed++; if (!single) skip = open.length + 1; }
    else if (!skip) out += `<${name}${keep}${single}>`;
    if (!single) open.push(name);
  }
  if (open.length) throw bad();
  return { text: out.trim(), removed };
}
/** Rounds only the digits after the point: "a1 1 0 01.5.5" packs two flags in front of a number, so the front must stay. */
const short = (v: string, places: number) => v.replace(/\.(\d+)(e[-+]?\d+)?/gi, (all, f: string, e?: string) => {
  if (e || f.length <= places) return e ? all : f.replace(/0+$/, "") ? `.${f}` : all;
  const r = Math.min(10 ** places - 1, Math.round(Number(`0.${f}`) * 10 ** places)), out = String(r).padStart(places, "0");
  return `.${out.replace(/0+$/, "") || "0"}`;
});
