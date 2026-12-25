/**
 * Reads a Word .docx (Office Open XML) into a small document model for docx-pdf.ts to typeset.
 * Pure apart from the DOMParser passed in. Lengths are in points. Tracked deletions are left out
 * and insertions kept, as Word shows a document with "All changes accepted".
 */

export interface RunProps {
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  caps: boolean;
  smallCaps: boolean;
  hidden: boolean;
  /** RRGGBB, or undefined for automatic (black). */
  color?: string;
  background?: string;
  font: string;
  rise?: "super" | "sub";
}

export interface TabStop { at: number; align: "left" | "center" | "right"; dots: boolean }
export interface Line { width: number; color?: string }

export interface ParaProps {
  align: "left" | "center" | "right" | "justify";
  before: number;
  after: number;
  /** Multiple of the natural line height, or a fixed height in points. */
  line: { kind: "auto" | "exact" | "atLeast"; value: number };
  left: number;
  right: number;
  /** First-line indent; negative for a hanging indent. */
  first: number;
  pageBreakBefore: boolean;
  keepNext: boolean;
  contextual: boolean;
  rtl: boolean;
  tabs: TabStop[];
  shade?: string;
  top?: Line;
  bottom?: Line;
}

export interface Picture { path: string; w: number; h: number; crop?: [l: number, t: number, r: number, b: number]; alt: string }

export type Inline =
  | { t: "text"; text: string; props: RunProps; href?: string }
  | { t: "tab"; props: RunProps }
  | { t: "br"; props: RunProps }
  | { t: "page" }
  | { t: "image"; image: Picture }
  | { t: "field"; field: "PAGE" | "NUMPAGES"; props: RunProps };

export interface Para { t: "para"; style: string; props: ParaProps; label?: { text: string; props: RunProps }; items: Inline[]; mark: RunProps; /** Names that links (href "#name") and the outline can point to. */ anchors?: string[]; outline?: Bookmark }
export interface Bookmark { title: string; level: number }
export interface Edges { top?: Line; right?: Line; bottom?: Line; left?: Line }
export interface Cell { blocks: Block[]; span: number; /** Rows covered, 0 when covered by the cell above. */ rows: number; col: number; shade?: string; edges: Edges; valign: "top" | "center" | "bottom"; pad: [top: number, right: number, bottom: number, left: number] }
export interface Row { cells: Cell[]; header: boolean; minHeight: number; exact: boolean }
export interface Table { t: "table"; widths: number[]; rows: Row[]; align: "left" | "center" | "right"; indent: number }
export type Block = Para | Table;

export interface PageSetup { w: number; h: number; top: number; right: number; bottom: number; left: number; header: number; footer: number }
/** Something placed freely on a page (slides). Its path starts at its own top left corner, with y going down. */
export interface Shape {
  x: number; y: number; w: number; h: number; /** Degrees clockwise, about the centre. */ rot?: number; flipH?: boolean; flipV?: boolean;
  path?: string; fill?: { stops: { at: number; hex: string; alpha: number }[]; angle?: number; picture?: Picture }; line?: Line;
  blocks?: Block[]; pad?: Cell["pad"]; valign?: Cell["valign"]; noWrap?: boolean; /** Text turned inside the shape. */ turn?: 90 | 270; columns?: number;
}
export interface Section { shapes?: Shape[]; /** An entry for this page in the PDF's outline. */ bookmark?: string; page: PageSetup; newPage: boolean; blocks: Block[]; header?: Block[]; footer?: Block[]; /** Different first page. */ first?: { header?: Block[]; footer?: Block[] } }
export interface DocxModel { sections: Section[]; notes: Block[]; warnings: string[]; title: string; author: string; /** Bookmarks. Without them, paragraphs marked `outline` are used. */ outline?: (Bookmark & { anchor: string })[]; /** Add the space after one paragraph to the space before the next, instead of using the larger. */ addSpacing: boolean }

export class DocxError extends Error {}

export type Parts = Record<string, Uint8Array>;

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const W_STRICT = "http://purl.oclc.org/ooxml/wordprocessingml/main";

const kids = (e: Element | undefined, name?: string) => e ? [...e.children].filter(c => !name || c.localName === name) : [];
const kid = (e: Element | undefined, name: string) => { for (const c of e?.children ?? []) if (c.localName === name) return c; return undefined; };
const find = (e: Element | undefined, name: string) => e?.getElementsByTagNameNS("*", name)[0];
function attr(e: Element | undefined, name: string): string | undefined {
  if (!e) return undefined;
  for (const a of e.attributes) if (a.localName === name) return a.value;
  return undefined;
}
const val = (e: Element | undefined) => attr(e, "val");
/** Twentieths of a point, also accepting "12pt"-style units from strict files. */
function twips(s: string | undefined): number | undefined {
  if (s === undefined) return undefined;
  const m = /^(-?[\d.]+)(pt|in|cm|mm)?$/.exec(s);
  if (!m) return undefined;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n * ({ pt: 1, in: 72, cm: 72 / 2.54, mm: 72 / 25.4 }[m[2] ?? ""] ?? 1 / 20) : undefined;
}
const on = (e: Element | undefined) => e ? !["0", "false", "off", "none"].includes(val(e) ?? "1") : undefined;
const hex = (s: string | undefined) => s && /^[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : undefined;
const emu = (s: string | undefined) => Number(s ?? 0) / 12700;

export const HIGHLIGHT: Record<string, string> = { yellow: "FFFF00", green: "00FF00", cyan: "00FFFF", magenta: "FF00FF", blue: "0000FF", red: "FF0000", darkBlue: "000080", darkCyan: "008080", darkGreen: "008000", darkMagenta: "800080", darkRed: "800000", darkYellow: "808000", darkGray: "808080", lightGray: "C0C0C0", black: "000000", white: "FFFFFF" };

function border(e: Element | undefined): Line | undefined | null {
  if (!e) return undefined;
  const v = val(e);
  if (!v || v === "nil" || v === "none") return null;
  const color = hex(attr(e, "color"));
  return { width: Math.min(6, Math.max(0.25, Number(attr(e, "sz") ?? 4) / 8)), ...(color ? { color } : {}) };
}

const ROMAN: [number, string][] = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
export function formatNumber(n: number, format: string): string {
  if (format === "none") return "";
  if ((format === "lowerRoman" || format === "upperRoman") && n > 0 && n < 4000) {
    let s = "", r = n;
    for (const [v, l] of ROMAN) while (r >= v) { s += l; r -= v; }
    return format === "upperRoman" ? s.toUpperCase() : s;
  }
  if ((format === "lowerLetter" || format === "upperLetter") && n > 0) {
    // Word repeats the letter after z: aa, bb, cc.
    const s = String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.min(20, Math.floor((n - 1) / 26) + 1));
    return format === "upperLetter" ? s.toUpperCase() : s;
  }
  if (format === "decimalZero") return String(n).padStart(2, "0");
  if (format === "ordinal") return n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
  return String(n);
}

function bulletText(text: string): string {
  if (/^[-–—]$/.test(text)) return "–";
  // Symbol and Wingdings bullets use private code points that mean nothing in another font.
  return !text || /[\uE000-\uF8FF§·●•]/.test(text) ? "•" : text;
}

interface Level { start: number; format: string; text: string; ppr?: Element; rpr?: Element; style?: string }

export const BASE_RUN: RunProps = { size: 10, bold: false, italic: false, underline: false, strike: false, caps: false, smallCaps: false, hidden: false, font: "Times New Roman" };
export const BASE_PARA: ParaProps = { align: "left", before: 0, after: 0, line: { kind: "auto", value: 1 }, left: 0, right: 0, first: 0, pageBreakBefore: false, keepNext: false, contextual: false, rtl: false, tabs: [] };
const MAX_BLOCKS = 100_000;

export function readDocx(parts: Parts, parse: (xml: string) => Document): DocxModel {
  const warnings = new Set<string>();
  const xml = (path: string): Element | undefined => {
    const bytes = parts[path];
    if (!bytes) return undefined;
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
    const text = new TextDecoder(utf16).decode(bytes);
    // Word never writes a DTD. Refusing one also rules out entity-expansion tricks.
    if (/<!DOCTYPE/i.test(text)) throw new DocxError("This Word file contains unexpected content and can't be opened safely.");
    const doc = parse(text);
    if (doc.getElementsByTagName("parsererror").length || !doc.documentElement) throw new DocxError("This Word file is damaged and can't be read.");
    return doc.documentElement;
  };
  const relsOf = (path: string) => {
    const i = path.lastIndexOf("/");
    const dir = path.slice(0, i + 1);
    const map = new Map<string, { target: string; type: string; external: boolean }>();
    for (const r of kids(xml(`${dir}_rels/${path.slice(i + 1)}.rels`), "Relationship")) {
      const raw = attr(r, "Target") ?? "", external = attr(r, "TargetMode") === "External";
      let target = raw;
      if (!external) {
        const out: string[] = [];
        for (const seg of (raw.startsWith("/") ? raw.slice(1) : dir + raw).split("/")) if (seg === "..") out.pop(); else if (seg && seg !== ".") out.push(seg);
        target = out.join("/");
      }
      map.set(attr(r, "Id") ?? "", { target, type: (attr(r, "Type") ?? "").split("/").pop()!, external });
    }
    return map;
  };

  const main = [...relsOf("").values()].find(r => r.type === "officeDocument")?.target ?? "word/document.xml";
  const root = xml(main);
  if (!root || root.localName !== "document" || ![W, W_STRICT].includes(root.namespaceURI ?? "")) throw new DocxError("This isn't a Word document (.docx).");
  const mainRels = relsOf(main);
  const byType = (type: string) => [...mainRels.values()].find(r => r.type === type && !r.external)?.target;
  const partOf = (type: string) => { const p = byType(type); return p ? xml(p) : undefined; };

  // Theme fonts: only the two Latin names matter here.
  const theme = partOf("theme");
  const themeFont = (kind: string) => attr(kid(find(theme, kind.startsWith("major") ? "majorFont" : "minorFont"), "latin"), "typeface") || "Calibri";

  // -- Styles
  const styles = new Map<string, Element>();
  let defaultPara = "", defaultTable = "";
  const stylesRoot = partOf("styles");
  for (const s of kids(stylesRoot, "style")) {
    const id = attr(s, "styleId") ?? "";
    styles.set(id, s);
    if (["1", "true"].includes(attr(s, "default") ?? "")) {
      if (attr(s, "type") === "paragraph") defaultPara = id;
      if (attr(s, "type") === "table") defaultTable = id;
    }
  }
  const chain = (id: string | undefined): Element[] => {
    const out: Element[] = [];
    for (let s = styles.get(id ?? ""), n = 0; s && n < 20; n++) { out.unshift(s); s = styles.get(val(kid(s, "basedOn")) ?? ""); }
    return out;
  };

  const run = (base: RunProps, e: Element | undefined): RunProps => {
    if (!e) return base;
    const p = { ...base };
    for (const c of e.children) {
      const flag = on(c) ?? false;
      switch (c.localName) {
        case "sz": { const n = Number(val(c)) / 2; if (n >= 1 && n <= 400) p.size = n; break; }
        case "b": p.bold = flag; break;
        case "i": p.italic = flag; break;
        case "u": p.underline = flag; break;
        case "strike": case "dstrike": p.strike = flag; break;
        case "caps": p.caps = flag; break;
        case "smallCaps": p.smallCaps = flag; break;
        case "vanish": p.hidden = flag; break;
        case "color": { const h = hex(val(c)); if (h) p.color = h; else delete p.color; break; }
        case "highlight": { const h = HIGHLIGHT[val(c) ?? ""]; if (h) p.background = h; else delete p.background; break; }
        case "shd": { const h = hex(attr(c, "fill")); if (h) p.background = h; break; }
        case "vertAlign": { const v = val(c); if (v === "superscript") p.rise = "super"; else if (v === "subscript") p.rise = "sub"; else delete p.rise; break; }
        case "rFonts": { const t = attr(c, "asciiTheme"), f = t ? themeFont(t) : attr(c, "ascii") ?? attr(c, "hAnsi"); if (f) p.font = f; break; }
      }
    }
    return p;
  };
  const para = (base: ParaProps, e: Element | undefined): ParaProps => {
    if (!e) return base;
    const p = { ...base };
    for (const c of e.children) {
      const flag = on(c) ?? false;
      switch (c.localName) {
        case "jc": p.align = ({ center: "center", right: "right", end: "right", both: "justify", distribute: "justify", left: "left", start: "left" } as const)[val(c) as "center"] ?? p.align; break;
        case "spacing": {
          // "Automatic" HTML spacing is one 14 pt line.
          const auto = (n: string) => ["1", "true", "on"].includes(attr(c, n) ?? "");
          p.before = auto("beforeAutospacing") ? 14 : twips(attr(c, "before")) ?? p.before;
          p.after = auto("afterAutospacing") ? 14 : twips(attr(c, "after")) ?? p.after;
          const line = attr(c, "line"), rule = attr(c, "lineRule");
          if (line !== undefined && Number(line) > 0) p.line = rule === "exact" || rule === "atLeast" ? { kind: rule, value: Number(line) / 20 } : { kind: "auto", value: Number(line) / 240 };
          break;
        }
        case "ind":
          p.left = twips(attr(c, "start") ?? attr(c, "left")) ?? p.left;
          p.right = twips(attr(c, "end") ?? attr(c, "right")) ?? p.right;
          if (attr(c, "hanging") !== undefined) p.first = -(twips(attr(c, "hanging")) ?? 0);
          else p.first = twips(attr(c, "firstLine")) ?? p.first;
          break;
        case "pageBreakBefore": p.pageBreakBefore = flag; break;
        case "keepNext": p.keepNext = flag; break;
        case "contextualSpacing": p.contextual = flag; break;
        case "bidi": p.rtl = flag; break;
        case "tabs": {
          const stops = new Map(p.tabs.map(t => [t.at, t]));
          for (const t of kids(c, "tab")) {
            const at = twips(attr(t, "pos")) ?? 0, v = val(t);
            if (v === "clear") stops.delete(at);
            else if (v !== "bar") stops.set(at, { at, align: v === "center" ? "center" : v === "right" || v === "end" || v === "decimal" ? "right" : "left", dots: ["dot", "middleDot", "hyphen", "underscore"].includes(attr(t, "leader") ?? "") });
          }
          p.tabs = [...stops.values()].sort((a, b) => a.at - b.at);
          break;
        }
        case "shd": { const h = hex(attr(c, "fill")); if (h) p.shade = h; else delete p.shade; break; }
        case "pBdr": {
          const top = border(kid(c, "top")), bottom = border(kid(c, "bottom"));
          if (top) p.top = top; else if (top === null) delete p.top;
          if (bottom) p.bottom = bottom; else if (bottom === null) delete p.bottom;
          break;
        }
      }
    }
    return p;
  };
  const defaults = kid(stylesRoot, "docDefaults");
  const baseRun = run(BASE_RUN, kid(kid(defaults, "rPrDefault"), "rPr"));
  const basePara = para(BASE_PARA, kid(kid(defaults, "pPrDefault"), "pPr"));

  // -- Lists
  const abstracts = new Map<string, Map<number, Level>>();
  const lists = new Map<string, { abstract: string; levels: Map<number, Level>; restart: Map<number, number> }>();
  const numbering = partOf("numbering");
  const level = (l: Element): Level => ({ start: Number(val(kid(l, "start")) ?? 0), format: val(kid(l, "numFmt")) ?? "decimal", text: val(kid(l, "lvlText")) ?? "", ppr: kid(l, "pPr"), rpr: kid(l, "rPr"), style: val(kid(l, "pStyle")) });
  for (const a of kids(numbering, "abstractNum")) abstracts.set(attr(a, "abstractNumId") ?? "", new Map(kids(a, "lvl").map(l => [Number(attr(l, "ilvl") ?? 0), level(l)])));
  // A list can borrow its levels from a list style.
  for (const a of kids(numbering, "abstractNum")) {
    const linked = val(kid(kid(kid(styles.get(val(kid(a, "numStyleLink")) ?? ""), "pPr"), "numPr"), "numId"));
    const num = linked && kids(numbering, "num").find(n => attr(n, "numId") === linked);
    const levels = num && abstracts.get(val(kid(num, "abstractNumId")) ?? "");
    if (levels) abstracts.set(attr(a, "abstractNumId") ?? "", levels);
  }
  for (const n of kids(numbering, "num")) {
    const abstract = val(kid(n, "abstractNumId")) ?? "";
    const levels = new Map(abstracts.get(abstract) ?? []);
    const restart = new Map<number, number>();
    for (const o of kids(n, "lvlOverride")) {
      const i = Number(attr(o, "ilvl") ?? 0), l = kid(o, "lvl"), s = val(kid(o, "startOverride"));
      if (l) levels.set(i, level(l));
      if (s !== undefined) restart.set(i, Number(s));
    }
    lists.set(attr(n, "numId") ?? "", { abstract, levels, restart });
  }
  const counters = new Map<string, number[]>();
  const started = new Set<string>();
  /** The next label in a list, counting in document order like Word. */
  const nextLabel = (numId: string, ilvl: number): { text: string; level: Level } | undefined => {
    const list = lists.get(numId), lv = list?.levels.get(ilvl);
    if (!list || !lv) return undefined;
    const count = counters.get(list.abstract) ?? [];
    counters.set(list.abstract, count);
    if (!started.has(numId)) {
      started.add(numId);
      for (const [i, s] of list.restart) { count[i] = s - 1; }
    }
    for (let i = 0; i < ilvl; i++) count[i] ??= list.levels.get(i)?.start ?? 1;
    count[ilvl] = count[ilvl] === undefined ? lv.start : count[ilvl]! + 1;
    count.length = ilvl + 1;
    if (lv.format === "bullet") return { text: bulletText(lv.text), level: lv };
    return { level: lv, text: lv.text.replace(/%([1-9])/g, (_, d: string) => {
      const i = Number(d) - 1;
      return i > ilvl ? "" : formatNumber(count[i] ?? 1, list.levels.get(i)?.format ?? "decimal");
    }) };
  };

  // -- Text
  const noteBodies: { mark: string; kind: "footnote" | "endnote"; id: string }[] = [];
  let blockCount = 0;

  function reader(path: string) {
    const rels = path === main ? mainRels : relsOf(path);
    // Complex fields can run over several paragraphs (a table of contents does).
    const fields: { code: string; result: boolean; page?: "PAGE" | "NUMPAGES"; href?: string }[] = [];

    const safeLink = (href: string | undefined) => href && /^(https?:|mailto:)/i.test(href) ? href : undefined;
    const pageField = (code: string) => /^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i.exec(code)?.[1]?.toUpperCase().replace("SECTIONPAGES", "NUMPAGES") as "PAGE" | "NUMPAGES" | undefined;

    function picture(d: Element): Picture | undefined {
      const blip = find(d, "blip"), legacy = find(d, "imagedata");
      const rel = rels.get(attr(blip, "embed") ?? attr(legacy, "id") ?? "");
      if (!rel || rel.external || !parts[rel.target]) { if (blip || legacy) warnings.add("A linked or missing picture was left out."); return undefined; }
      const name = find(d, "docPr");
      let w = 0, h = 0;
      const ext = find(d, "extent");
      if (ext) { w = emu(attr(ext, "cx")); h = emu(attr(ext, "cy")); }
      else {
        const style = attr(find(d, "shape"), "style") ?? "";
        const size = (k: string) => { const m = new RegExp(`(?:^|;)\\s*${k}:\\s*([\\d.]+)(pt|in|px)?`).exec(style); return m ? Number(m[1]) * (m[2] === "in" ? 72 : m[2] === "px" ? 0.75 : 1) : 0; };
        w = size("width"); h = size("height");
      }
      const src = find(d, "srcRect");
      const crop = src ? (["l", "t", "r", "b"] as const).map(k => Math.max(0, Math.min(0.99, Number(attr(src, k) ?? 0) / 100_000))) as [number, number, number, number] : undefined;
      return { path: rel.target, w, h, alt: attr(name, "descr") ?? "", ...(crop?.some(Boolean) ? { crop } : {}) };
    }

    /** Items of a paragraph. Text boxes found on the way are placed after it. */
    function inline(e: Element, base: RunProps, out: Inline[], boxes: Block[], href?: string): void {
      for (const c of e.children) switch (c.localName) {
        case "r": runItems(c, base, out, boxes, href); break;
        case "hyperlink": inline(c, base, out, boxes, safeLink(rels.get(attr(c, "id") ?? "")?.target) ?? href); break;
        case "ins": case "moveTo": case "smartTag": case "customXml": case "dir": case "bdo": inline(c, base, out, boxes, href); break;
        case "sdt": { const s = kid(c, "sdtContent"); if (s) inline(s, base, out, boxes, href); break; }
        case "fldSimple": {
          const field = pageField(attr(c, "instr") ?? "");
          if (field) out.push({ t: "field", field, props: base }); else inline(c, base, out, boxes, href);
          break;
        }
        case "oMath": case "oMathPara":
          warnings.add("Equations are written as plain text.");
          out.push({ t: "text", text: [...c.getElementsByTagNameNS("*", "t")].map(t => t.textContent).join(""), props: { ...base, italic: true } });
          break;
      }
    }

    function runItems(r: Element, base: RunProps, out: Inline[], boxes: Block[], href?: string): void {
      const rpr = kid(r, "rPr");
      let props = base;
      for (const s of chain(val(kid(rpr, "rStyle")))) props = run(props, kid(s, "rPr"));
      props = run(props, rpr);
      const top = () => fields[fields.length - 1];
      const push = (item: Inline) => {
        if (props.hidden || fields.some(f => !f.result || f.page)) return;
        const link = href ?? fields.find(f => f.href)?.href;
        out.push(item.t === "text" && link ? { ...item, href: link } : item);
      };
      const content = (e: Element): void => {
        for (const c of e.children) switch (c.localName) {
          case "t": push({ t: "text", text: c.textContent ?? "", props }); break;
          case "tab": case "ptab": push({ t: "tab", props }); break;
          case "cr": push({ t: "br", props }); break;
          case "br": {
            const type = attr(c, "type");
            if (type === "page") push({ t: "page" }); else push({ t: "br", props });
            break;
          }
          case "lastRenderedPageBreak": break;
          case "noBreakHyphen": push({ t: "text", text: "-", props }); break;
          case "sym": {
            const code = parseInt(attr(c, "char") ?? "", 16);
            // Wingdings ticks and boxes are common in forms; other symbols become a bullet.
            const known: Record<number, string> = { 0xfc: "✓", 0xfe: "☑", 0xa8: "☐", 0x6f: "☐", 0xfb: "✗", 0xfd: "☒", 0xe0: "→", 0x4a: "☺" };
            push({ t: "text", text: /wingdings/i.test(attr(c, "font") ?? "") ? known[code & 0xff] ?? "•" : code >= 0xf000 ? "•" : String.fromCodePoint(code || 0x2022), props });
            break;
          }
          case "fldChar": {
            const type = attr(c, "fldCharType");
            if (type === "begin") {
              fields.push({ code: "", result: false });
              const box = find(c, "checkBox");
              if (box) fields.at(-1)!.code = on(kid(box, "checked") ?? kid(box, "default")) ? "☑" : "☐";
            } else if (type === "separate" || type === "end") {
              const f = top();
              if (!f) break;
              if (!f.result) {
                f.page = pageField(f.code);
                f.href = safeLink(/^\s*HYPERLINK\s+"([^"]+)"/i.exec(f.code)?.[1]);
                f.result = true;
                if (f.page || /^[☑☐]/.test(f.code)) {
                  const item: Inline = f.page ? { t: "field", field: f.page, props } : { t: "text", text: f.code[0]!, props };
                  const { page } = f;
                  delete f.page;
                  push(item);
                  if (page) f.page = page;
                }
              }
              if (type === "end") fields.pop();
            }
            break;
          }
          case "instrText": { const f = top(); if (f && !f.result) f.code += c.textContent ?? ""; break; }
          case "footnoteReference": case "endnoteReference": {
            const kind = c.localName === "footnoteReference" ? "footnote" : "endnote";
            const mark = String(noteBodies.length + 1);
            noteBodies.push({ mark, kind, id: attr(c, "id") ?? "" });
            push({ t: "text", text: mark, props: { ...props, rise: "super" } });
            break;
          }
          case "AlternateContent": {
            const choice = kid(c, "Choice"), fallback = kid(c, "Fallback");
            const use = choice && (find(choice, "blip") || find(choice, "txbxContent")) ? choice : fallback ?? choice;
            if (use) content(use);
            break;
          }
          case "drawing": case "pict": case "object": {
            const box = find(c, "txbxContent");
            const image = find(c, "blip") || find(c, "imagedata") ? picture(c) : undefined;
            if (image) push({ t: "image", image });
            if (box) { warnings.add("Text boxes are placed in the normal text flow."); boxes.push(...blocks(box)); }
            if (!image && !box) warnings.add("Shapes, charts and SmartArt are left out.");
            break;
          }
        }
      };
      content(r);
    }

    function paragraph(p: Element, tableRun?: Element[], tablePara?: Element[]): Block[] {
      const ppr = kid(p, "pPr");
      const style = val(kid(ppr, "pStyle")) ?? defaultPara;
      let pp = basePara, rp = baseRun;
      for (const e of tablePara ?? []) pp = para(pp, e);
      for (const e of tableRun ?? []) rp = run(rp, e);
      let num = kid(ppr, "numPr");
      const own = chain(style);
      for (const s of own) {
        const sp = kid(s, "pPr");
        pp = para(pp, sp);
        rp = run(rp, kid(s, "rPr"));
        if (!kid(ppr, "numPr") && kid(sp, "numPr")) {
          num = kid(sp, "numPr");
        }
      }
      const numId = val(kid(num, "numId"));
      let label: Para["label"];
      const mark = run(rp, kid(ppr, "rPr"));
      if (numId && numId !== "0") {
        const lv = val(kid(num, "ilvl"));
        const named = [...lists.get(numId)?.levels ?? []].find(([, l]) => l.style === style)?.[0];
        const next = nextLabel(numId, lv === undefined ? named ?? 0 : Number(lv));
        if (next) {
          // List indents sit between the style's and the paragraph's own.
          const styled = own.some(s => kid(kid(s, "pPr"), "ind") && kid(kid(s, "pPr"), "numPr"));
          if (!styled) pp = para(pp, next.level.ppr);
          if (next.text) label = { text: next.text, props: { ...run(mark, next.level.rpr), underline: false } };
        }
      }
      pp = para(pp, ppr);
      const items: Inline[] = [], boxes: Block[] = [];
      inline(p, rp, items, boxes);
      if (++blockCount > MAX_BLOCKS) throw new DocxError("This document is too long to convert here. Split it into smaller files.");
      return [{ t: "para", style, props: pp, items, mark, ...(label ? { label } : {}) }, ...boxes];
    }

    function table(t: Element): Table {
      const tpr = kid(t, "tblPr");
      const st = chain(val(kid(tpr, "tblStyle")) ?? defaultTable);
      const layers = [...st.map(s => kid(s, "tblPr")), tpr];
      const edges: Record<string, Line | null | undefined> = {};
      let pad: [number, number, number, number] = [0, 5.4, 0, 5.4];
      const padding = (from: [number, number, number, number], e: Element | undefined): [number, number, number, number] => e ? [
        twips(attr(kid(e, "top"), "w")) ?? from[0], twips(attr(kid(e, "end") ?? kid(e, "right"), "w")) ?? from[1],
        twips(attr(kid(e, "bottom"), "w")) ?? from[2], twips(attr(kid(e, "start") ?? kid(e, "left"), "w")) ?? from[3],
      ] : from;
      for (const l of layers) {
        const b = kid(l, "tblBorders");
        for (const [k, names] of Object.entries({ top: ["top"], bottom: ["bottom"], left: ["left", "start"], right: ["right", "end"], insideH: ["insideH"], insideV: ["insideV"] })) {
          for (const n of names) { const v = border(kid(b, n)); if (v !== undefined) edges[k] = v; }
        }
        pad = padding(pad, kid(l, "tblCellMar"));
      }
      const look = kid(tpr, "tblLook");
      const flag = (name: string, bit: number) => { const v = attr(look, name); return v === undefined ? !!(parseInt(val(look) ?? "0", 16) & bit) : ["1", "true", "on"].includes(v); };
      const shown = { firstRow: flag("firstRow", 0x20), lastRow: flag("lastRow", 0x40), firstCol: flag("firstColumn", 0x80), lastCol: flag("lastColumn", 0x100), bands: !flag("noHBand", 0x200), columnBands: !flag("noVBand", 0x400) };
      const parts = new Map<string, Element[]>();
      for (const s of st) for (const x of kids(s, "tblStylePr")) { const k = attr(x, "type") ?? ""; parts.set(k, [...(parts.get(k) ?? []), x]); }
      const bandRows = Math.max(1, Number(st.map(s => val(kid(kid(s, "tblPr"), "tblStyleRowBandSize"))).filter(v => v).at(-1) ?? 1) || 1);
      const bandCols = Math.max(1, Number(st.map(s => val(kid(kid(s, "tblPr"), "tblStyleColBandSize"))).filter(v => v).at(-1) ?? 1) || 1);
      /** The style parts for one cell, weakest first. */
      const partsAt = (row: number, col: number, lastRow: boolean, lastCol: boolean): { type: string; e: Element }[] => {
        const types: string[] = [];
        const inFirst = shown.firstRow && row === 0, inLast = shown.lastRow && lastRow && row > 0;
        const sideFirst = shown.firstCol && col === 0, sideLast = shown.lastCol && lastCol;
        if (shown.columnBands && !sideFirst && !sideLast) types.push(Math.floor((col - (shown.firstCol ? 1 : 0)) / bandCols) % 2 ? "band2Vert" : "band1Vert");
        if (shown.bands && !inFirst && !inLast) types.push(Math.floor((row - (shown.firstRow ? 1 : 0)) / bandRows) % 2 ? "band2Horz" : "band1Horz");
        if (sideFirst) types.push("firstCol");
        if (sideLast) types.push("lastCol");
        if (inFirst) types.push("firstRow");
        if (inLast) types.push("lastRow");
        return types.flatMap(type => (parts.get(type) ?? []).map(e => ({ type, e })));
      };
      const styleRun = st.map(s => kid(s, "rPr")).filter(e => !!e), stylePara = st.map(s => kid(s, "pPr")).filter(e => !!e);

      const widths = kids(kid(t, "tblGrid"), "gridCol").map(g => twips(attr(g, "w")) ?? 0);
      const trs: Element[] = [];
      const gather = (e: Element) => { for (const c of e.children) if (c.localName === "tr") trs.push(c); else if (c.localName === "sdt") { const s = kid(c, "sdtContent"); if (s) gather(s); } else if (["ins", "customXml"].includes(c.localName)) gather(c); };
      gather(t);
      const open = new Map<number, Cell>();
      const rows = trs.filter(tr => !kid(kid(tr, "trPr"), "del")).map((tr, ri): Row => {
        const trpr = kid(tr, "trPr"), h = kid(trpr, "trHeight");
        let col = Number(val(kid(trpr, "gridBefore")) ?? 0);
        const tcs: Element[] = [];
        const cellsIn = (e: Element) => { for (const c of e.children) if (c.localName === "tc") tcs.push(c); else if (c.localName === "sdt") { const s = kid(c, "sdtContent"); if (s) cellsIn(s); } };
        cellsIn(tr);
        const cells = tcs.map((tc): Cell => {
          const tcpr = kid(tc, "tcPr"), merge = kid(tcpr, "vMerge");
          const span = Math.max(1, Math.min(200, Number(val(kid(tcpr, "gridSpan")) ?? 1)));
          const continued = merge && val(merge) !== "restart" ? open.get(col) : undefined;
          const lastCol = col + span >= Math.max(1, widths.length), styled = partsAt(ri, col, ri === trs.length - 1, lastCol);
          let shade: string | undefined;
          for (const s of [...st, ...styled.map(x => x.e)]) shade = hex(attr(kid(kid(s, "tcPr"), "shd"), "fill")) ?? shade;
          const own = kid(tcpr, "shd");
          if (own) shade = hex(attr(own, "fill")) ?? (attr(own, "fill") === "auto" ? undefined : shade);
          const b = kid(tcpr, "tcBorders");
          const styledEdges: Record<string, Line | null | undefined> = {};
          for (const { type, e: part } of styled) {
            const from = kid(kid(part, "tcPr"), "tcBorders"), rowPart = /Row|Horz/.test(type), one = /Row$/.test(type) || bandRows === 1;
            // Inside one part of the table, its own inner lines apply instead of its outline.
            const names = rowPart
              ? { top: one ? "top" : "insideH", bottom: one ? "bottom" : "insideH", left: col === 0 ? "left" : "insideV", right: lastCol ? "right" : "insideV" }
              : { top: ri === 0 ? "top" : "insideH", bottom: ri === trs.length - 1 ? "bottom" : "insideH", left: "left", right: "right" };
            for (const [side, n] of Object.entries(names)) { const v = border(kid(from, n)); if (v !== undefined) styledEdges[side] = v; }
          }
          const edge = (n: string, alt: string, outer: boolean, inside: string) => { const v = border(kid(b, n) ?? kid(b, alt)); const s = v === undefined ? styledEdges[n] : v; return (s === undefined ? edges[outer ? n : inside] : s) ?? undefined; };
          const e: Edges = { top: edge("top", "top", ri === 0, "insideH"), bottom: edge("bottom", "bottom", ri === trs.length - 1, "insideH"), left: edge("left", "start", col === 0, "insideV"), right: edge("right", "end", lastCol, "insideV") };
          const v = val(kid(tcpr, "vAlign"));
          const cell: Cell = { blocks: blocks(tc, [...styleRun, ...styled.map(x => kid(x.e, "rPr")).filter(x => !!x)], stylePara), span, rows: 1, col, edges: e, valign: v === "center" || v === "bottom" ? v : "top", pad: padding(pad, kid(tcpr, "tcMar")), ...(shade ? { shade } : {}) };
          if (continued) { continued.rows++; if (e.bottom) continued.edges.bottom = e.bottom; cell.rows = 0; cell.blocks = []; }
          else if (merge) open.set(col, cell); else open.delete(col);
          col += span;
          return cell;
        });
        return { cells, header: on(kid(trpr, "tblHeader")) ?? false, minHeight: twips(val(h)) ?? 0, exact: attr(h, "hRule") === "exact" };
      });
      const cols = Math.max(widths.length, ...rows.flatMap(r => r.cells.map(c => c.col + c.span)), 1);
      while (widths.length < cols) widths.push(0);
      const jc = val(kid(tpr, "jc"));
      return { t: "table", widths, rows, align: jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : "left", indent: twips(attr(kid(tpr, "tblInd"), "w")) ?? 0 };
    }

    function blocks(e: Element, tableRun?: Element[], tablePara?: Element[]): Block[] {
      const out: Block[] = [];
      for (const c of e.children) switch (c.localName) {
        case "p": out.push(...paragraph(c, tableRun, tablePara)); break;
        case "tbl": out.push(table(c)); break;
        case "sdt": { const s = kid(c, "sdtContent"); if (s) out.push(...blocks(s, tableRun, tablePara)); break; }
        case "ins": case "customXml": case "moveTo": out.push(...blocks(c, tableRun, tablePara)); break;
        case "altChunk": warnings.add("Embedded sub-documents are left out."); break;
      }
      return out;
    }
    return { blocks, paragraph, table };
  }

  // -- Sections, headers and footers
  const body = kid(root, "body");
  if (!body) throw new DocxError("This Word file is damaged and can't be read.");
  const cache = new Map<string, Block[]>();
  const headerOf = (sect: Element | undefined, kind: "headerReference" | "footerReference", type: string): Block[] | undefined => {
    const ref = kids(sect, kind).find(r => (attr(r, "type") ?? "default") === type);
    const path = mainRels.get(attr(ref, "id") ?? "")?.target;
    if (!path) return undefined;
    let b = cache.get(path);
    if (!b) { const e = xml(path); b = e ? reader(path).blocks(e) : []; cache.set(path, b); }
    return b;
  };
  const sections: Section[] = [];
  let previous: Section | undefined;
  const section = (sect: Element | undefined, content: Block[]) => {
    const size = kid(sect, "pgSz"), mar = kid(sect, "pgMar");
    const dim = (s: string | undefined, d: number) => { const n = twips(s); return n && n >= 72 && n <= 3000 ? n : d; };
    const w = dim(attr(size, "w"), 595.3), h = dim(attr(size, "h"), 841.9);
    const m = (n: string, d: number, max: number) => Math.min(max, Math.abs(twips(attr(mar, n)) ?? d));
    const page: PageSetup = { w, h, top: m("top", 72, h * 0.4), bottom: m("bottom", 72, h * 0.4), left: m("left", 72, w * 0.4) + m("gutter", 0, w * 0.1), right: m("right", 72, w * 0.4), header: m("header", 36, h * 0.4), footer: m("footer", 36, h * 0.4) };
    if (Number(attr(kid(sect, "cols"), "num") ?? 1) > 1) warnings.add("Text in columns is set in one column.");
    const s: Section = { page, blocks: content, newPage: val(kid(sect, "type")) !== "continuous" };
    // A section without its own header keeps the previous section's.
    const header = headerOf(sect, "headerReference", "default") ?? previous?.header, footer = headerOf(sect, "footerReference", "default") ?? previous?.footer;
    if (header) s.header = header;
    if (footer) s.footer = footer;
    if (on(kid(sect, "titlePg"))) {
      const fh = headerOf(sect, "headerReference", "first"), ff = headerOf(sect, "footerReference", "first");
      s.first = { ...(fh ? { header: fh } : {}), ...(ff ? { footer: ff } : {}) };
    }
    sections.push(s);
    previous = s;
  };
  const read = reader(main);
  let content: Block[] = [];
  const walk = (e: Element) => {
    for (const c of e.children) {
      if (c.localName === "p") {
        content.push(...read.paragraph(c));
        const sect = kid(kid(c, "pPr"), "sectPr");
        if (sect) { section(sect, content); content = []; }
      } else if (c.localName === "tbl") content.push(read.table(c));
      else if (c.localName === "sdt") { const s = kid(c, "sdtContent"); if (s) walk(s); }
      else if (["ins", "customXml", "moveTo"].includes(c.localName)) walk(c);
      else if (c.localName === "altChunk") warnings.add("Embedded sub-documents are left out.");
    }
  };
  walk(body);
  section(kid(body, "sectPr"), content);

  // -- Footnotes and endnotes, gathered at the end
  const notes: Block[] = [];
  const noteParts = new Map<string, { root: Element; read: ReturnType<typeof reader> }>();
  for (let i = 0; i < noteBodies.length; i++) {
    const n = noteBodies[i]!, path = byType(n.kind + "s");
    if (!path) continue;
    let part = noteParts.get(path);
    if (!part) { const e = xml(path); if (!e) continue; part = { root: e, read: reader(path) }; noteParts.set(path, part); }
    const e = kids(part.root, n.kind).find(x => attr(x, "id") === n.id);
    if (!e) continue;
    const b = part.read.blocks(e);
    const first = b.find((x): x is Para => x.t === "para");
    if (first) first.items.unshift({ t: "text", text: n.mark + " ", props: { ...first.mark, rise: "super" } });
    notes.push(...b);
  }
  if (notes.length) warnings.add("Footnotes and endnotes are placed at the end of the document.");

  const core = [...relsOf("").values()].find(r => r.type === "core-properties")?.target;
  const info = core ? xml(core) : undefined;
  const settings = [...mainRels.values()].find(r => r.type === "settings")?.target;
  const addSpacing = on(kid(kid(settings ? xml(settings) : undefined, "compat"), "doNotUseHTMLParagraphAutoSpacing")) ?? false;
  return { sections, notes, warnings: [...warnings], addSpacing, title: find(info, "title")?.textContent?.trim() ?? "", author: find(info, "creator")?.textContent?.trim() ?? "" };
}

/** Pictures used anywhere in the document, so they can be prepared before typesetting. */
export function picturesIn(model: DocxModel): Picture[] {
  const out: Picture[] = [];
  const visit = (blocks: Block[] | undefined) => {
    for (const b of blocks ?? []) {
      if (b.t === "table") for (const r of b.rows) for (const c of r.cells) visit(c.blocks);
      else for (const i of b.items) if (i.t === "image") out.push(i.image);
    }
  };
  for (const s of model.sections) { visit(s.blocks); visit(s.header); visit(s.footer); visit(s.first?.header); visit(s.first?.footer); for (const x of s.shapes ?? []) { visit(x.blocks); if (x.fill?.picture) out.push(x.fill.picture); } }
  visit(model.notes);
  return out;
}
