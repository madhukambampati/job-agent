/** Plain text, HTML, Markdown, spreadsheets and comics as documents ready to typeset. */
import { BASE_PARA, BASE_RUN, DocxError, type Block, type Cell, type PageSetup, type Para, type Parts, type RunProps, type Section } from "./docx";
import { decodeText, embedded, type DomEnv, type Read, type ReflowOptions } from "./epub";
import { docOf, fixed, numberFooter, readHtml, textFooter, webLink } from "./html-doc";

const avail = (p: PageSetup) => p.w - p.left - p.right;

const hasContent = (blocks: Block[]): boolean => blocks.some(b => b.t === "table" ? b.rows.some(r => r.cells.some(c => hasContent(c.blocks)))
  : !!b.label || b.items.some(i => i.t === "image" || i.t === "field" || (i.t === "text" && /[^\s\u200B\uFFFD]/.test(i.text))));

export function readText(bytes: Uint8Array, o: ReflowOptions): Read {
  const text = readable(decodeText(bytes)).replace(/^\uFEFF/, "");
  if (!text.trim()) throw new DocxError("This file is empty.");
  if (text.includes("\0")) throw new DocxError("This isn't a plain text file.");
  const run: RunProps = { ...BASE_RUN, size: o.size, font: "Arial" }, props = { ...BASE_PARA, line: { kind: "auto" as const, value: 1.1 } };
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");
  if (lines.length > 100_000) throw new DocxError("This text has more than 100,000 lines. Split it into smaller files.");
  const blocks = lines.map((l): Para => ({ t: "para", style: "", props, mark: run, items: l.split("\f").flatMap((part, i) => [...(i ? [{ t: "page" as const }] : []), ...(part ? [{ t: "text" as const, text: fixed(part), props: run }] : [])]) }));
  return { parts: {}, model: docOf([{ page: o.page, newPage: true, blocks, ...(o.pageNumbers ? { footer: numberFooter(o.size, "Arial") } : {}) }]) };
}

export function readWebPage(html: string, dom: DomEnv, o: ReflowOptions, extraCss = "", files: Parts = {}): Read {
  const doc = dom.parse(html, "text/html"), parts: Parts = {}, warnings = new Set<string>();
  let missing = 0, drawings = 0;
  const blocks = readHtml(doc.body, {
    avail: avail(o.page), size: o.size, zoom: o.size / 12, font: "Arial", outline: true, warnings,
    sheets: [extraCss, ...[...doc.querySelectorAll("style")].map(s => s.textContent ?? "")],
    picture: src => {
      if (Object.hasOwn(files, src)) { parts[src] = files[src]!; return src; }
      const data = /^data:image\/([\w+.-]+);base64,(.+)$/is.exec(src.trim()), name = data ? embedded(parts, data[1]!, data[2]!) : undefined;
      if (!name) missing++;
      return name;
    },
    drawing: svg => { const name = `drawing-${++drawings}.svg`; parts[name] = new TextEncoder().encode(svg); return name; },
    link: href => href.startsWith("#") ? href : webLink(href),
    anchor: id => id,
  });
  if (!blocks.length || !hasContent(blocks)) throw new DocxError("There is no text to convert in this file. Pages that build themselves with scripts save empty: print them from your browser instead.");
  if (missing) warnings.add(`${missing} picture${missing === 1 ? " is" : "s are"} linked, not stored in the file, and ${missing === 1 ? "was" : "were"} left out. Nothing is fetched from the internet.`);
  if (doc.querySelector('link[rel~="stylesheet" i]')) warnings.add("The page's design is in a separate style file, which isn't used. The text keeps a simple layout.");
  return { parts, model: docOf([{ page: o.page, newPage: true, blocks, ...(o.pageNumbers || o.footer ? { footer: [...(o.footer ? textFooter(o.footer, "Arial") : []), ...(o.pageNumbers ? numberFooter(o.size, "Arial") : [])] } : {}) }], { title: doc.title.trim(), warnings: [...warnings] }) };
}

/** Stops a program, picture or damaged file that only has a text file's name. */
export function readable(text: string): string {
  let bad = 0; const part = text.slice(0, 100_000);
  for (const c of part) if (c === "\uFFFD" || /\p{Cc}/u.test(c) && !/[\t\n\r\f\u0085]/.test(c)) bad++;
  if (bad > part.length / 50) throw new DocxError("This isn't a plain text file. It may be damaged, or another kind of file with the wrong name.");
  return text;
}

export const htmlText = (b: Uint8Array) => decodeText(b, /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder("latin1").decode(b.subarray(0, 2048)))?.[1]);

export async function readMarkdown(bytes: Uint8Array, dom: DomEnv, o: ReflowOptions): Promise<Read> {
  const { marked } = await import("marked");
  const text = readable(decodeText(bytes)).replace(/^\uFEFF/, "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  if (!text.trim()) throw new DocxError("This file is empty.");
  const html = marked.parse(text, { gfm: true, async: false })
    .replace(/<li>(\s*<p>)?<input ([^>]*)type="checkbox">/g, (_, p: string | undefined, a: string) => `<li style="list-style:none">${p ?? ""}${/checked/.test(a) ? "[x]" : "[ ]"}`);
  const css = "pre{background-color:#f4f4f4;padding:6px} blockquote{color:#555555} code{background-color:#f4f4f4} pre code{background-color:transparent}";
  return readWebPage(`<body>${html}</body>`, dom, o, css);
}

/** About how wide a word is in Arial, in ems. Slightly generous. */
const wordWidth = (w: string) => { let n = 0; for (const c of w) n += /[ijl.,:;'|!]/.test(c) ? 0.28 : /[frtI()[\]\-/ ]/.test(c) ? 0.39 : /[mMW@%]/.test(c) ? 0.95 : /[A-Z&w]/.test(c) ? 0.75 : /[\x20-\x7e]/.test(c) ? 0.57 : 0.8; return n; };

export interface SheetRows { name: string; rows: (string | number | boolean | null)[][] }
export const MAX_SHEET_CELLS = 200_000;

/** One table per sheet. Wide sheets turn sideways, then shrink, then continue on further pages. */
export function readSheets(sheets: SheetRows[], o: ReflowOptions & { header: boolean }): Read {
  const used = sheets.filter(s => s.rows.length);
  if (!used.length) throw new DocxError("There are no filled cells in this file.");
  if (used.reduce((n, s) => n + s.rows.length * (s.rows[0]?.length ?? 0), 0) > MAX_SHEET_CELLS) throw new DocxError(`This file has more than ${MAX_SHEET_CELLS.toLocaleString("en")} cells. Convert one sheet at a time, or remove rows you don't need.`);
  const warnings = new Set<string>();
  const line = { width: 0.5, color: "B0B0B0" }, edges = { top: line, right: line, bottom: line, left: line };
  const sections = used.map((s): Section => {
    const cols = s.rows[0]!.length, tall = { ...o.page }, wide: PageSetup = { ...o.page, w: Math.max(o.page.w, o.page.h), h: Math.min(o.page.w, o.page.h) };
    const chars = Array.from({ length: cols }, (_, c) => { let n = 3; for (const r of s.rows) n = Math.max(n, Math.min(45, String(r[c] ?? "").length)); return n; });
    // Room for the longest word, so that it isn't cut in the middle.
    const words = Array.from({ length: cols }, (_, c) => s.rows.reduce((n, r, i) => String(r[c] ?? "").split(/\s+/).reduce((m, w) => w.length * 0.95 > m ? Math.max(m, wordWidth(w) * (o.header && i === 0 ? 1.08 : 1)) : m, n), 0));
    const at = (size: number) => chars.map((n, c) => Math.max(n * 0.55, words[c]!) * size + 9), sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    let size = Math.min(o.size, 10), page = tall;
    if (sum(at(size)) > avail(tall)) page = wide;
    while (size > 6.5 && sum(at(size)) > avail(page)) size -= 0.5;
    const widths = at(size).map(w => Math.min(w, avail(page)));
    const groups: number[][] = [[]];
    let room = avail(page);
    widths.forEach((w, c) => { if (w > room + 0.01 && groups.at(-1)!.length) { groups.push([]); room = avail(page); } groups.at(-1)!.push(c); room -= w; });
    if (groups.length > 1) warnings.add(`${s.name ? `“${s.name}”` : "The table"} is too wide for one page. Its columns continue in ${groups.length} parts, one after the other.`);
    const run: RunProps = { ...BASE_RUN, size, font: "Arial" }, props = { ...BASE_PARA };
    const blocks: Block[] = [];
    if (used.length > 1) blocks.push({ t: "para", style: "", props: { ...props, after: 6, keepNext: true }, items: [{ t: "text", text: s.name, props: { ...run, bold: true, size: 13 } }], mark: run, outline: { title: s.name, level: 1 } });
    groups.forEach((g, i) => {
      if (i) blocks.push({ t: "para", style: "", props: { ...props, pageBreakBefore: true, keepNext: true }, items: [], mark: { ...run, size: 1 } });
      blocks.push({ t: "table", align: "left", indent: 0, widths: g.map(c => widths[c]!), rows: s.rows.map((r, n) => ({
        header: o.header && n === 0, minHeight: 0, exact: false,
        cells: g.map((c, col): Cell => {
          const v = r[c], head = o.header && n === 0, p = head ? { ...run, bold: true } : run;
          const items = v === null || v === undefined || v === "" ? [] : String(v).split(/\r?\n/).flatMap((t, k) => [...(k ? [{ t: "br" as const, props: p }] : []), { t: "text" as const, text: t, props: p }]);
          return { blocks: [{ t: "para", style: "", props: typeof v === "number" || (typeof v === "string" && /^[-+]?[\d,]*\.?\d+%?$/.test(v)) ? { ...props, align: "right" } : props, items, mark: p }], span: 1, rows: 1, col, edges, valign: "top", pad: [2, 4, 2, 4], ...(head ? { shade: "EEF2F4" } : {}) };
        }),
      })) });
    });
    return { page, newPage: true, blocks, ...(o.pageNumbers ? { footer: numberFooter(o.size, "Arial") } : {}) };
  });
  return { parts: {}, model: docOf(sections, { warnings: [...warnings] }) };
}

/** Picture files of a comic archive, in reading order. */
export function comicPages(parts: Parts): string[] {
  const names = Object.keys(parts).filter(n => /\.(jpe?g|png|webp|gif|avif)$/i.test(n) && !/(^|\/)(__MACOSX|\.)/.test(n));
  if (!names.length) throw new DocxError("There are no pictures in this comic archive.");
  const order = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  return names.sort((a, b) => order.compare(a, b));
}
