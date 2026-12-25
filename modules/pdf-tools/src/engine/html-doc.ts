/**
 * Turns HTML into the document model that docx-pdf.ts typesets. Books, web pages, Markdown,
 * OpenDocument and RTF all pass through here. The document is only read: nothing in it runs or loads.
 */
import { cssColor, cssLength, styleMap, type Decls } from "./css";
import { BASE_PARA, BASE_RUN, DocxError, formatNumber, type Block, type Cell, type DocxModel, type Edges, type Inline, type Line, type PageSetup, type Para, type ParaProps, type Row, type RunProps, type Section } from "./docx";

export interface HtmlOptions {
  /** Width of the text, in points. */
  avail: number;
  sheets?: string[];
  /** Normal text size in points, and how much absolute sizes in the document are scaled. */
  size: number;
  zoom?: number;
  font: string;
  /** Finds a picture's file. */
  picture?: (src: string) => string | undefined;
  /** Stores a drawing written inside the page. */
  drawing?: (svg: string) => string;
  /** "#name" for a place in the document, a web address, or undefined for no link. */
  link?: (href: string) => string | undefined;
  /** Name of a place in the document, from an element's id. */
  anchor?: (id: string) => string;
  /** Names for the first paragraph. */
  start?: string[];
  /** Turn headings into bookmarks. */
  outline?: boolean;
  warnings?: Set<string>;
}

interface Style {
  run: RunProps;
  align: ParaProps["align"];
  indent: number;
  left: number;
  right: number;
  line: number;
  pre: boolean;
  rtl: boolean;
  shade?: string;
  href?: string;
  list?: string;
  depth: number;
  keepNext: boolean;
  tabs: ParaProps["tabs"];
  avail: number;
}

const SKIP = new Set(["script", "style", "head", "template", "noscript", "title", "meta", "link", "audio", "video", "iframe", "object", "embed", "canvas", "input", "select", "textarea", "progress", "meter", "dialog", "datalist", "colgroup", "col"]);
const BLOCK = new Set(["address", "article", "aside", "blockquote", "body", "center", "dd", "details", "div", "dl", "dt", "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hgroup", "hr", "html", "legend", "li", "main", "menu", "nav", "ol", "p", "pre", "section", "summary", "table", "ul"]);
const HEADINGS: Record<string, [size: number, margin: number]> = { h1: [2, 0.67], h2: [1.5, 0.83], h3: [1.17, 1], h4: [1, 1.33], h5: [0.9, 1.5], h6: [0.8, 1.7] };
const SIZES: Record<string, number> = { "xx-small": 0.6, "x-small": 0.7, small: 0.83, medium: 1, large: 1.2, "x-large": 1.5, "xx-large": 2 };
const MARKERS: Record<string, string> = { decimal: "decimal", "decimal-leading-zero": "decimalZero", "lower-roman": "lowerRoman", "upper-roman": "upperRoman", "lower-alpha": "lowerLetter", "lower-latin": "lowerLetter", "upper-alpha": "upperLetter", "upper-latin": "upperLetter" };
const OL_TYPES: Record<string, string> = { "1": "decimal", a: "lower-alpha", A: "upper-alpha", i: "lower-roman", I: "upper-roman" };
const MAX_BLOCKS = 200_000, MAX_DEPTH = 200;

const GREY: Line = { width: 0.5, color: "B0B0B0" };

/** Keeps the spaces of preformatted text: ordinary ones would vanish at the start of a line. */
export const fixed = (line: string, start = true) => {
  const t = line.replace(/\t/g, "    ").replace(/ {2,}/g, s => "\u00A0".repeat(s.length - 1) + " ");
  return start ? t.replace(/^[ \u00A0]+/, s => "\u00A0".repeat(s.length)) : t;
};
/** A rough width of a word, in ems. */
const wordWidth = (w: string) => [...w].reduce((n, c) => n + (/[MWmw@%]/.test(c) ? 0.95 : /[A-Z]/.test(c) ? 0.76 : /[iljtfr.,:;|!'()[\]]/.test(c) ? 0.4 : /\p{M}/u.test(c) ? 0.2 : c.charCodeAt(0) > 0x2e80 ? 1 : 0.62), 0);

export function readHtml(root: Element, o: HtmlOptions): Block[] {
  const styleOf = styleMap(root.ownerDocument, o.sheets ?? []);
  const zoom = o.zoom ?? 1;
  const names = [...(o.start ?? [])];
  let total = 0, breakNext = false;

  function apply(e: Element, tag: string, s: Style, d: Decls): Style {
    const run = { ...s.run }, out: Style = { ...s, run, keepNext: s.keepNext };
    const heading = HEADINGS[tag];
    if (heading) { run.size = s.run.size * heading[0]; run.bold = true; out.keepNext = true; }
    if (/^(b|strong|th|dt)$/.test(tag)) run.bold = true;
    if (/^(i|em|cite|dfn|var|address)$/.test(tag)) run.italic = true;
    if (/^(u|ins)$/.test(tag)) run.underline = true;
    if (/^(s|strike|del)$/.test(tag)) run.strike = true;
    if (/^(code|kbd|samp|tt|pre)$/.test(tag)) { run.font = "monospace"; if (!MONO_SET.test(s.run.font)) run.size = s.run.size * 0.9; }
    if (tag === "small") run.size *= 0.83;
    if (tag === "big") run.size *= 1.2;
    if (tag === "mark") run.background = "FFF59D";
    if (tag === "sup" || tag === "sub") run.rise = tag === "sup" ? "super" : "sub";
    if (tag === "center" || tag === "th" || tag === "caption") out.align = "center";
    if (tag === "td" && s.align === "justify") out.align = "left";
    if (tag === "pre") out.pre = true;
    if (tag === "font") { const c = cssColor(e.getAttribute("color") ?? undefined); if (c) run.color = c; }
    if (tag === "a") {
      const to = e.getAttribute("href") ?? e.getAttributeNS("http://www.w3.org/1999/xlink", "href"), link = to ? o.link?.(to) : undefined;
      if (link) { out.href = link; if (!link.startsWith("#")) { run.underline = true; run.color = "1A56A8"; } }
    }
    const at = e.getAttribute("align")?.toLowerCase();
    if (at && /^(left|right|center|justify)$/.test(at) && tag !== "img" && tag !== "table") out.align = at as Style["align"];
    const dir = d.direction ?? e.getAttribute("dir");
    if (dir) out.rtl = dir.toLowerCase() === "rtl";

    const size = d["font-size"]?.toLowerCase();
    if (size) {
      const n = size === "smaller" ? s.run.size * 0.83 : size === "larger" ? s.run.size * 1.2 : SIZES[size] ? o.size * SIZES[size]! : cssLength(size, s.run.size, s.run.size, o.size, zoom);
      if (n) run.size = n;
    }
    run.size = Math.min(96, Math.max(4, run.size));
    const weight = d["font-weight"];
    if (weight) run.bold = weight === "bold" || weight === "bolder" || Number(weight) >= 600;
    if (d["font-style"]) run.italic = /italic|oblique/.test(d["font-style"]);
    if (d["font-family"] && !/^(inherit|initial|unset)$/.test(d["font-family"])) run.font = d["font-family"].replace(/["']/g, "");
    if (d["font-variant"] ?? d["font-variant-caps"]) run.smallCaps = /small-caps/.test(d["font-variant"] ?? d["font-variant-caps"]!);
    if (d["text-transform"]) run.caps = d["text-transform"] === "uppercase";
    const deco = d["text-decoration"];
    if (deco) { run.underline = /underline/.test(deco); run.strike = /line-through/.test(deco); }
    // Raised and lowered text is made smaller when it is drawn, and "baseline" there goes with a shift by position.
    if (run.rise && !s.run.rise) run.size = s.run.size;
    if (d["vertical-align"] && !/^(td|th|img|tr|sup|sub)$/.test(tag)) {
      if (/super|sub/.test(d["vertical-align"])) run.rise = d["vertical-align"].includes("super") ? "super" : "sub"; else delete run.rise;
    }
    if (d.color) { const c = cssColor(d.color); if (c) run.color = c; }
    const lh = d["line-height"];
    if (lh) {
      const n = /^[\d.]+$/.test(lh) ? Number(lh) : (cssLength(lh, run.size, run.size, o.size, zoom) ?? 0) / run.size;
      if (n) out.line = Math.min(2.5, Math.max(0.85, n / 1.15));
    }
    if (d["text-align"]) out.align = /^(right|end)$/.test(d["text-align"]) ? "right" : /center/.test(d["text-align"]) ? "center" : d["text-align"] === "justify" ? "justify" : "left";
    if (d["text-indent"]) out.indent = Math.max(-72, Math.min(120, cssLength(d["text-indent"], run.size, s.avail, o.size, zoom) ?? 0));
    if (d["white-space"]) out.pre = /^pre/.test(d["white-space"]) && d["white-space"] !== "pre-line";
    if (/avoid/.test(d["page-break-after"] ?? "")) out.keepNext = true;
    if (d["list-style-type"]) out.list = d["list-style-type"].toLowerCase();
    return out;
  }

  /** Reads an element's content into its own list of blocks. */
  function read(parent: Element, first: Style, inTable = false): Block[] {
    const blocks: Block[] = [];
    let items: Inline[] = [], spaced = true, gap = 0, label: Para["label"], bookmark: Para["outline"], fresh = true;

    const color = (run: RunProps, s: Style) => {
      // Pale text meant for a dark background we don't print would be invisible.
      if (!run.color || s.shade || run.background) return run;
      const [r, g, b] = [0, 2, 4].map(i => parseInt(run.color!.slice(i, i + 2), 16)) as [number, number, number];
      if (r * 0.3 + g * 0.59 + b * 0.11 < 215) return run;
      const { color: _, ...rest } = run;
      return rest;
    };
    const flush = (s: Style, end = false) => {
      const last = items.at(-1);
      if (last?.t === "text" && !s.pre) { last.text = last.text.replace(/ $/, ""); if (!last.text) items.pop(); }
      // A line break that ends a block adds no empty line.
      if (items.length > 1 && items.at(-1)?.t === "br") items.pop();
      const list = items;
      items = []; spaced = true;
      // A list marker waits for its text, which may be in a block of its own.
      if (!list.length && !(label && end)) return;
      if (++total > MAX_BLOCKS) throw new DocxError("This document is too long to convert in one go. Split it into smaller files.");
      const props: ParaProps = {
        ...BASE_PARA, align: s.align, before: gap, line: { kind: "auto", value: s.line }, left: s.left, right: s.right,
        first: label ? -Math.min(s.left, s.run.size * 1.6) : fresh ? s.indent : 0, pageBreakBefore: breakNext, keepNext: s.keepNext, rtl: s.rtl, tabs: s.tabs, ...(s.shade ? { shade: s.shade } : {}),
      };
      blocks.push({ t: "para", style: "", props, items: list, mark: s.run, ...(label ? { label } : {}), ...(names.length ? { anchors: names.splice(0) } : {}), ...(bookmark ? { outline: bookmark } : {}) });
      gap = 0; breakNext = false; label = undefined; bookmark = undefined; fresh = false;
    };
    const text = (raw: string, s: Style) => {
      const props = color(s.run, s), add = (t: string) => { if (t) items.push({ t: "text", text: t, props, ...(s.href ? { href: s.href } : {}) }); };
      if (s.pre) {
        raw.replace(/\r\n?/g, "\n").split("\n").forEach((l, i) => { if (i) items.push({ t: "br", props }); add(fixed(l, items.length === 0 || items.at(-1)?.t === "br")); });
        spaced = false;
        return;
      }
      let t = raw.replace(/[ \t\r\n\f]+/g, " ");
      if (spaced) t = t.replace(/^ /, "");
      if (!t) return;
      spaced = t.endsWith(" ");
      add(t);
    };

    function walk(e: Element, s: Style, level: number): void {
      if (level > MAX_DEPTH) return;
      for (const n of e.childNodes) {
        if (n.nodeType === 3 || n.nodeType === 4) text(n.nodeValue ?? "", s);
        else if (n.nodeType === 1) element(n as Element, s, level + 1);
      }
    }

    function element(e: Element, s: Style, level: number): void {
      const tag = e.localName.toLowerCase();
      if (SKIP.has(tag) || e.hasAttribute("hidden")) return;
      const d = styleOf(e);
      if (d.display === "none" || d.visibility === "hidden") return;
      const id = e.getAttribute("id") ?? (tag === "a" ? e.getAttribute("name") : null);
      if (tag === "br") { items.push({ t: "br", props: s.run }); spaced = true; return; }
      if (tag === "wbr") return;
      if (tag === "x-tab") { items.push({ t: "tab", props: s.run }); spaced = true; return; }
      if (tag === "x-page" || tag === "x-pages") { items.push({ t: "field", field: tag === "x-page" ? "PAGE" : "NUMPAGES", props: s.run }); spaced = false; return; }
      if (tag === "x-break") { flush(s); breakNext = true; return; }
      if (tag === "math") o.warnings?.add("Equations became plain text. Check them against the original.");
      const st = apply(e, tag, s, d);
      // An anchor inside a paragraph belongs to that paragraph, a block's own to its first one.
      const name = () => { if (id && o.anchor) names.push(o.anchor(id)); };
      if (tag === "img" || tag === "svg" || tag === "image") { name(); picture(e, tag, st, d); return; }

      const block = d.display ? /^(block|list-item|table|flex|grid|flow-root)/.test(d.display) || (BLOCK.has(tag) && !/^inline/.test(d.display)) : BLOCK.has(tag);
      if (!block) { name(); walk(e, st, level); return; }

      flush(s);
      name();
      fresh = true;
      const len = (v: string | undefined, or = 0) => cssLength(v, st.run.size, s.avail, o.size, zoom) ?? or;
      const h = HEADINGS[tag], em = st.run.size;
      const outer = h ? h[1] * em : /^(p|blockquote|dl|figure|pre)$/.test(tag) || (/^(ul|ol|menu)$/.test(tag) && !e.parentElement?.closest("li")) ? em : tag === "hr" ? em * 0.5 : 0;
      const side = /^(blockquote|figure)$/.test(tag) ? 30 * zoom : 0;
      const listy = /^(ul|ol|menu)$/.test(tag);
      const top = Math.max(0, len(d["margin-top"], outer)) + Math.max(0, len(d["padding-top"])), bottom = Math.max(0, len(d["margin-bottom"], outer)) + Math.max(0, len(d["padding-bottom"]));
      const left = Math.max(0, len(d["margin-left"], tag === "dd" ? 30 * zoom : side) + len(d["padding-left"], listy ? em * 2 : 0));
      const right = Math.max(0, len(d["margin-right"], side) + len(d["padding-right"]));
      st.left = Math.min(s.left + left, o.avail * 0.6);
      st.right = Math.min(s.right + right, o.avail * 0.3);
      st.avail = Math.max(36, s.avail - left - right);
      const bg = cssColor(d["background-color"] ?? e.getAttribute("bgcolor") ?? undefined);
      if (bg && bg !== "FFFFFF" && !/^(body|html)$/.test(tag)) st.shade = bg;
      gap = Math.max(gap, Math.min(top, 144));
      if (/always|page|left|right|recto|verso|column/.test(d["page-break-before"] ?? "") && !/avoid/.test(d["page-break-before"]!) && !inTable) breakNext = true;

      if (tag === "hr") {
        delete st.shade;
        items = [{ t: "text", text: "\u00A0", props: { ...st.run, size: 4 } }];
        const n = blocks.length;
        flush({ ...st, run: { ...st.run, size: 4 }, align: "left" });
        const p = blocks[n];
        if (p?.t === "para") p.props.bottom = { width: 0.75, color: "808080" };
      } else if (tag === "table") {
        table(e, st);
      } else {
        const outlineLevel = h ? Number(tag[1]) : Number(e.getAttribute("data-level") ?? 0);
        if (outlineLevel && outlineLevel <= 4 && o.outline) {
          const title = (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
          if (title) bookmark = { title, level: outlineLevel };
        }
        if (listy) { st.depth = s.depth + 1; if (!d["list-style-type"]) st.list = tag === "ol" ? OL_TYPES[e.getAttribute("type") ?? "1"] ?? "decimal" : "disc"; st.indent = 0; }
        if (tag === "li") { st.indent = 0; label = marker(e, st); }
        const tabs = e.getAttribute("data-tabs");
        // Written by the OpenDocument and RTF readers: position from the paragraph's indent, alignment, dots.
        if (tabs) st.tabs = tabs.split(",").map(t => t.split(":")).map(([at, align, dots]): ParaProps["tabs"][number] => ({ at: Number(at) + (e.hasAttribute("data-tabs-page") ? 0 : st.left), align: align === "right" || align === "center" ? align : ("left" as const), dots: dots === "1" })).filter(t => t.at > 0).sort((a, b) => a.at - b.at);
        walk(e, st, level);
        // An empty list item still shows its marker; other empty blocks take no space.
        flush(st, tag === "li");
        bookmark = undefined; label = undefined;
      }
      gap = Math.max(gap, Math.min(bottom, 144));
      if (/always|page|left|right|recto|verso/.test(d["page-break-after"] ?? "") && !/avoid/.test(d["page-break-after"]!) && !inTable) breakNext = true;
      fresh = false;
    }

    function marker(e: Element, s: Style): Para["label"] {
      const type = s.list ?? "disc";
      const props: RunProps = { ...s.run, underline: false, strike: false };
      if (type === "none") return undefined;
      const format = MARKERS[type];
      if (!format) return { text: s.depth % 2 === 0 ? "–" : "•", props: color(props, s) };
      const siblings = [...e.parentElement?.children ?? []].filter(c => c.localName.toLowerCase() === "li");
      let n = Number(e.parentElement?.getAttribute("start") ?? 1) || 1;
      if (e.parentElement?.hasAttribute("start") && e.parentElement.getAttribute("start") === "0") n = 0;
      for (const c of siblings) { const v = c.getAttribute("value"); if (v && /^-?\d+$/.test(v)) n = Number(v); if (c === e) break; n++; }
      return { text: `${formatNumber(n, format)}.`, props: color(props, s) };
    }

    function picture(e: Element, tag: string, s: Style, d: Decls): void {
      let path: string | undefined, alt = e.getAttribute("alt") ?? "";
      if (tag === "svg") {
        // Covers are often one picture inside an svg element.
        const images = [...e.getElementsByTagNameNS("*", "image")];
        if (images.length === 1 && !e.querySelector("path, rect, circle, polygon, text")) { picture(images[0]!, "image", s, {}); return; }
        alt = e.getElementsByTagNameNS("*", "title")[0]?.textContent ?? "";
        path = o.drawing?.(new (e.ownerDocument.defaultView?.XMLSerializer ?? XMLSerializer)().serializeToString(e));
      } else {
        const src = tag === "img" ? e.getAttribute("src") : e.getAttribute("href") ?? e.getAttributeNS("http://www.w3.org/1999/xlink", "href") ?? e.getAttribute("xlink:href");
        path = src ? o.picture?.(src) : undefined;
      }
      if (!path) {
        if (alt.trim()) text(`[${alt.trim()}]`, { ...s, run: { ...s.run, italic: true } });
        return;
      }
      const attr = (n: string) => { const v = e.getAttribute(n); return v && tag !== "image" ? /^\d+(\.\d+)?$/.test(v) ? v + "px" : v : undefined; };
      const whole = Math.max(36, s.avail);
      const size = (n: "width" | "height") => { const v = d[n] ?? attr(n); return v && !(n === "height" && v.endsWith("%")) ? Math.max(0, cssLength(v, s.run.size, whole, o.size, zoom) ?? 0) : 0; };
      let w = size("width");
      const max = cssLength(d["max-width"], s.run.size, whole, o.size, zoom);
      if (w && max && w > max) w = max;
      items.push({ t: "image", image: { path, w, h: w && d.height === "auto" ? 0 : size("height"), alt } });
      spaced = false;
    }

    function table(e: Element, s: Style): void {
      const caption = [...e.children].find(c => c.localName.toLowerCase() === "caption");
      if (caption) { const c = apply(caption, "caption", s, styleOf(caption)); walk(caption, { ...c, keepNext: true }, 1); flush({ ...c, keepNext: true }); }
      const own = (n: Element): Element[] => [...n.children].flatMap(c => { const t = c.localName.toLowerCase(); return t === "tr" ? [c] : /^(thead|tbody|tfoot)$/.test(t) ? own(c) : []; });
      const trs = own(e);
      if (!trs.length) return;
      const cells: { e: Element; row: number; col: number; span: number; rows: number }[] = [], taken: boolean[][] = trs.map(() => []);
      let cols = 0;
      trs.forEach((tr, r) => {
        let c = 0;
        for (const td of tr.children) {
          if (!/^t[dh]$/i.test(td.localName)) continue;
          while (taken[r]![c]) c++;
          const span = Math.min(100, Math.max(1, Number(td.getAttribute("colspan")) || 1)), rows = Math.min(trs.length - r, Math.max(1, Number(td.getAttribute("rowspan")) || 1));
          for (let y = r; y < r + rows; y++) for (let x = c; x < c + span; x++) taken[y]![x] = true;
          cells.push({ e: td, row: r, col: c, span, rows });
          c += span;
          cols = Math.max(cols, c);
        }
      });
      if (!cols || cols > 200) { walk(e, s, 1); return; }
      flush(s);
      const avail = Math.max(36, o.avail - s.left - s.right), one = trs.length === 1 && cols === 1;
      const pad = Math.min(5, Math.max(2, s.run.size * 0.4));
      // Column widths: as much as the content asks for, shared out when there isn't room.
      const least = Array<number>(cols).fill(pad * 2 + 6), most = Array<number>(cols).fill(pad * 2 + 6);
      for (const c of cells) {
        const t = (c.e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 2000), unit = s.run.size, extra = pad * 2 + 2;
        const pic = c.e.querySelector("img, svg") ? Math.min(avail / cols, 120) : 0;
        const word = Math.min(avail / 2, Math.max(0, ...t.split(/[ -]/).map(wordWidth)) * unit + extra), full = Math.min(400, wordWidth(t.slice(0, 200)) * unit + extra);
        for (let i = c.col; i < c.col + c.span; i++) { least[i] = Math.max(least[i]!, word / c.span, pic); most[i] = Math.max(most[i]!, full / c.span, pic); }
      }
      const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
      const given = e.getAttribute("data-widths")?.split(",").map(Number);
      const wide = styleOf(e).width ?? e.getAttribute("width") ?? "";
      const target = /%$/.test(wide) ? avail * Math.min(1, parseFloat(wide) / 100) : Math.min(avail, cssLength(/^\d+$/.test(wide) ? wide + "px" : wide, s.run.size, avail, o.size, zoom) ?? 0);
      let widths = most;
      if (given?.length === cols && given.every(w => w > 0)) widths = given;
      else if (sum(most) > avail) {
        const low = sum(least), room = Math.max(0, avail - low), want = sum(most) - low;
        widths = low >= avail ? least.map(w => w * avail / low) : least.map((w, i) => w + (want > 0 ? room * (most[i]! - w) / want : 0));
      } else if (target > sum(most)) widths = most.map(w => w * target / sum(most));

      const plain = e.getAttribute("role") === "presentation" || e.getAttribute("border") === "0" || one;
      const line = (v: string | undefined): Line | undefined | null => {
        if (v === undefined) return undefined;
        if (/none|hidden|^0\b/.test(v)) return null;
        const w = cssLength(/[\d.]+(?:px|pt|em|in|cm|mm)/.exec(v)?.[0], s.run.size, 0, o.size, zoom) ?? 0.75, c = cssColor(/#[0-9a-f]{3,8}|rgba?\([^)]*\)|\b(?!solid|dashed|dotted|double|thin|medium|thick)[a-z]+$/i.exec(v)?.[0]);
        return { width: Math.min(3, Math.max(0.25, w)), ...(c ? { color: c } : {}) };
      };
      const mark = breakNext;
      if (mark || names.length || gap) {
        // Tables have no spacing or page break of their own: a tiny empty line carries them.
        blocks.push({ t: "para", style: "", props: { ...BASE_PARA, before: Math.max(0, gap - 1), line: { kind: "exact", value: 1 }, pageBreakBefore: mark, keepNext: true }, items: [], mark: { ...BASE_RUN, size: 1 }, ...(names.length ? { anchors: names.splice(0) } : {}) });
        breakNext = false; gap = 0;
      }
      const rows: Row[] = trs.map((tr, r) => {
        const trStyle = apply(tr, "tr", { ...s, left: 0, right: 0, indent: 0 }, styleOf(tr)), rowBg = cssColor(styleOf(tr)["background-color"] ?? tr.getAttribute("bgcolor") ?? undefined);
        const inHead = tr.parentElement?.localName.toLowerCase() === "thead";
        const headAll = r === 0 && [...tr.children].length > 0 && [...tr.children].every(c => c.localName.toLowerCase() === "th");
        const list: Cell[] = cells.filter(c => c.row === r).map(c => {
          const tag = c.e.localName.toLowerCase(), d = styleOf(c.e), cs = apply(c.e, tag, trStyle, d);
          const w = sum(widths.slice(c.col, c.col + c.span)) - pad * 2;
          cs.avail = Math.max(12, w);
          const bg = cssColor(d["background-color"] ?? c.e.getAttribute("bgcolor") ?? undefined) ?? rowBg;
          if (bg && bg !== "FFFFFF") cs.shade = bg;
          const edges: Edges = {};
          for (const side of ["top", "right", "bottom", "left"] as const) { const l = line(d[`border-${side}`]) ?? (d[`border-${side}`] === undefined && !plain ? GREY : undefined); if (l) edges[side] = l; }
          const inner = read(c.e, cs, true), va = d["vertical-align"] ?? c.e.getAttribute("valign") ?? "";
          for (const b of inner) if (b.t === "para") delete b.props.shade;
          return { blocks: inner, span: c.span, rows: c.rows, col: c.col, ...(cs.shade ? { shade: cs.shade } : {}), edges, valign: /middle|center/.test(va) ? "center" : va === "bottom" ? "bottom" : "top", pad: [pad * 0.7, pad, pad * 0.7, pad] };
        });
        return { cells: list, header: inHead || headAll, minHeight: 0, exact: false };
      });
      total += cells.length;
      if (total > MAX_BLOCKS) throw new DocxError("This document has too many table cells to convert in one go. Split it into smaller files.");
      blocks.push({ t: "table", widths, rows, align: s.align === "center" || /auto/.test(styleOf(e)["margin-left"] ?? "") ? "center" : "left", indent: s.left });
      gap = Math.max(gap, s.run.size * 0.5);
    }

    walk(parent, first, 0);
    flush(first);
    return blocks;
  }

  const base: Style = { run: { ...BASE_RUN, size: o.size, font: o.font }, align: "left", indent: 0, left: 0, right: 0, line: 1.15, pre: false, rtl: false, depth: 0, keepNext: false, tabs: [], avail: o.avail };
  const doc = root.ownerDocument.documentElement;
  let style = base;
  for (const e of doc !== root ? [doc, root] : [root]) {
    const d = styleOf(e), next = apply(e, e.localName.toLowerCase(), style, d);
    // Page margins come from the page, not from the document's screen margins.
    style = { ...next, left: 0, right: 0 };
  }
  delete style.shade;
  const out = read(root, style);
  if (names.length) {
    const last = out.filter(b => b.t === "para").at(-1);
    if (last?.t === "para") last.anchors = [...last.anchors ?? [], ...names];
  }
  return out;
}
const MONO_SET = /mono|courier/i;

export type PageSize = "a4" | "letter" | "a5";
export const SHEETS: Record<PageSize, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792], a5: [419.53, 595.28] };
export function pageOf(size: PageSize, landscape = false, margin = size === "a5" ? 45 : 60): PageSetup {
  const [a, b] = SHEETS[size];
  return { w: landscape ? b : a, h: landscape ? a : b, top: margin, right: margin, bottom: margin, left: margin, header: margin / 2, footer: margin / 2 };
}
/** A centred page number. */
export function numberFooter(size: number, font: string): Block[] {
  const run: RunProps = { ...BASE_RUN, size: Math.max(8, size * 0.8), font, color: "555555" };
  return [{ t: "para", style: "", props: { ...BASE_PARA, align: "center" }, items: [{ t: "field", field: "PAGE", props: run }], mark: run }];
}
/** A small centred line, such as a notice that must stay with the paper. */
export function textFooter(text: string, font: string): Block[] {
  const run: RunProps = { ...BASE_RUN, size: 7.5, font, color: "555555" };
  return [{ t: "para", style: "", props: { ...BASE_PARA, align: "center" }, items: [{ t: "text", text, props: run }], mark: run }];
}
export function docOf(sections: Section[], extra: Partial<DocxModel> = {}): DocxModel {
  return { sections, notes: [], warnings: [], title: "", author: "", addSpacing: false, ...extra };
}
/** A link that can be kept in a PDF. */
export const webLink = (href: string) => /^(https?:\/\/|mailto:|tel:)/i.test(href.trim()) ? href.trim() : undefined;
