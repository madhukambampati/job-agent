/**
 * Typesets the document model from docx.ts with pdf-lib. Text uses the built-in PDF fonts, chosen
 * to match the document's (sans, serif or monospaced). Text those fonts can't write, such as Telugu,
 * Hindi or Arabic, is drawn by the browser and placed as a sharp picture of the words.
 */
import { appendBezierCurve, clip, closePath, lineTo, moveTo, concatTransformationMatrix, drawObject, endPath, PDFDocument, PDFHexString, PDFName, PDFString, popGraphicsState, pushGraphicsState, rgb, setCharacterSqueeze, setWordSpacing, StandardFonts, PDFDict, PDFOperator, PDFOperatorNames, type PDFFont, type PDFImage, type PDFPage, type PDFRef } from "@cantoo/pdf-lib";
import { newPdf } from "./pdf";
import { pathSteps } from "./shapes";
import { DocxError, type Block, type Bookmark, type DocxModel, type Inline, type Line, type PageSetup, type Para, type Picture, type RunProps, type Shape, type Table } from "./docx";

export type Family = "sans" | "serif" | "mono";
export interface DrawnStyle { size: number; bold: boolean; italic: boolean; family: Family; color: string; rtl: boolean }
/** A drawn phrase: its coverage, one byte per pixel, or a PNG when it has colours of its own (emoji). */
export interface DrawnText { png?: Uint8Array; mask?: { data: Uint8Array | Uint8ClampedArray; width: number; height: number }; /** Points. */ w: number; h: number; /** Distance from the top of the picture to the baseline. */ ascent: number }

/** What the page needs from the browser; tests pass a stand-in. */
export interface DrawEnv {
  measure(text: string, style: DrawnStyle): number;
  draw(text: string, style: DrawnStyle): Promise<DrawnText>;
  progress?(page: number): void | Promise<void>;
}

export interface PreparedPicture { bytes: Uint8Array; kind: "jpeg" | "png" }
export interface DocxPdfOptions { family: "auto" | Family; pageSize: "document" | "a4" | "letter" | "a5"; pictures: Map<Picture, PreparedPicture> }
export interface DocxPdfResult { doc: PDFDocument; pages: number; /** Some words were drawn as pictures. */ drawn: boolean }

export const MAX_DOCX_PAGES = 2000;
const SERIF = /times|serif|cambria|georgia|garamond|palatino|book antiqua|bookman|century|constantia|minion|baskerville|didot|liberation serif|song|ming|mincho/i;
const MONO = /courier|consolas|mono|menlo|lucida console|cascadia/i;
/** Fonts noticeably narrower than Helvetica; text is condensed to match so that lines break in similar places. */
const NARROW: [RegExp, number][] = [[/arial narrow/i, 0.82], [/calibri|carlito/i, 0.9], [/aptos|segoe|candara|corbel/i, 0.95], [/garamond/i, 0.92]];

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const STRONG = /[\p{L}]/u;
const CJK = /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
const FONT_IDS: Record<Family, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

export function familyOf(font: string): Family {
  if (MONO.test(font)) return "mono";
  return SERIF.test(font) && !/sans/i.test(font) ? "serif" : "sans";
}

/** Characters with a plain equivalent in the built-in fonts. */
export const plainText = (s: string) => s.normalize("NFC").replace(/[\u00AD\u200B\u2060\uFEFF]/g, "").replace(/[\u2010\u2011]/g, "-").replace(/\u2212/g, "–").replace(/[\u2002-\u200A\u202F]/g, " ").replace(/\u2015/g, "—").replace(/[\r\n]/g, " ");

const color = (h: string | undefined) => h ? rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255) : rgb(0, 0, 0);

interface Look { size: number; props: RunProps; family: Family; font: PDFFont; squeeze: number; shift: number; href?: string }
interface Word { k: "word"; text: string; look: Look; w: number; drawn: boolean }
interface Space { k: "space"; text: string; look: Look; w: number }
interface Tab { k: "tab"; look: Look; w: number; dots?: boolean }
interface Pic { k: "pic"; image: PDFImage; w: number; h: number; alt: string }
interface Field { k: "field"; field: "PAGE" | "NUMPAGES"; look: Look; w: number }
type Atom = Word | Space | Tab | Pic | Field;

interface At { page: PDFPage; x: number; /** Top edge, in PDF coordinates (from the bottom). */ y: number }
/** One unbreakable strip of a page: a line, a gap, or a table row. */
interface Box { h: number; draw?: (at: At) => Promise<void>; /** Keep on the same page as the next box. */ keep?: boolean; gap?: boolean; pageBreak?: boolean; split?: (h: number) => [Box, Box] | undefined; repeat?: Box }

const clone = (a: Atom, w: number): Atom => ({ ...a, w });
const height = (b: Box[]) => b.reduce((n, x) => n + x.h, 0);

export async function typeset(model: DocxModel, o: DocxPdfOptions, env: DrawEnv): Promise<DocxPdfResult> {
  const doc = await newPdf();
  if (model.title) doc.setTitle(model.title);
  const fonts = new Map<StandardFonts, PDFFont>();
  for (const id of Object.values(FONT_IDS).flat()) fonts.set(id, await doc.embedFont(id));
  const chars = new Set([...fonts.values()][0]!.getCharacterSet());
  const images = new Map<Picture, PDFImage>();
  const embedded = new Map<Uint8Array, PDFImage>();
  for (const [p, b] of o.pictures) {
    const image = embedded.get(b.bytes) ?? (b.kind === "jpeg" ? await doc.embedJpg(b.bytes) : await doc.embedPng(b.bytes));
    embedded.set(b.bytes, image);
    images.set(p, image);
  }
  const places = new Map<string, { page: PDFPage; y: number }>(), jumps: { page: PDFPage; rect: number[]; to: string }[] = [];
  const headings: (Bookmark & { at: { page: PDFPage; y: number } })[] = [];
  let drawn = false, pageNumber = 0, pageTotal = 0;

  const canWrite = (s: string) => { for (const c of s) if (!chars.has(c.codePointAt(0)!)) return false; return true; };
  function look(props: RunProps, href?: string): Look {
    const family = o.family === "auto" ? familyOf(props.font) : o.family;
    const small = props.rise ? 0.65 : 1, size = props.size * small;
    const id = FONT_IDS[family][(props.bold ? 1 : 0) + (props.italic ? 2 : 0)]!;
    const squeeze = o.family === "auto" ? NARROW.find(([re]) => re.test(props.font))?.[1] ?? 1 : 1;
    return { size, props, family, font: fonts.get(id)!, squeeze, shift: props.rise === "super" ? props.size * 0.33 : props.rise === "sub" ? -props.size * 0.14 : 0, ...(href ? { href } : {}) };
  }
  const fieldText = (f: Field["field"]) => String(f === "PAGE" ? pageNumber : pageTotal);
  const drawnStyle = (l: Look, rtl: boolean): DrawnStyle => ({ size: l.size, bold: l.props.bold, italic: l.props.italic, family: l.family, color: l.props.color ?? "000000", rtl });
  /** One dot of the text's colour behind a 16-level mask: far smaller and quicker than a full picture. */
  function words(m: NonNullable<DrawnText["mask"]>, rgb: string): PDFRef {
    const row = Math.ceil(m.width / 2), packed = new Uint8Array(row * m.height);
    for (let y = 0, i = 0; y < m.height; y++) for (let x = 0; x < m.width; x++, i++) packed[y * row + (x >> 1)]! |= Math.round(m.data[i]! / 17) << (x & 1 ? 0 : 4);
    const image = { Type: "XObject", Subtype: "Image" };
    const mask = doc.context.register(doc.context.flateStream(packed, { ...image, Width: m.width, Height: m.height, ColorSpace: "DeviceGray", BitsPerComponent: 4 }));
    return doc.context.register(doc.context.stream(Uint8Array.from([0, 2, 4], i => parseInt(rgb.slice(i, i + 2), 16)), { ...image, Width: 1, Height: 1, ColorSpace: "DeviceRGB", BitsPerComponent: 8, SMask: mask }));
  }
  // Letter by letter: pdf-lib's own measure counts kerning, which it doesn't draw.
  const letters = new Map<PDFFont, Map<string, number>>();
  const plain = (s: string, font: PDFFont) => {
    let known = letters.get(font), n = 0;
    if (!known) letters.set(font, known = new Map());
    for (const c of s) { let w = known.get(c); if (w === undefined) known.set(c, w = font.widthOfTextAtSize(c, 1)); n += w; }
    return n;
  };
  const width = (s: string, l: Look, asPicture: boolean) => asPicture ? env.measure(s, drawnStyle(l, false)) : plain(s, l.font) * l.size * l.squeeze;

  function atoms(items: Inline[], maxW: number, maxH: number): (Atom | "br" | "page")[] {
    const out: (Atom | "br" | "page")[] = [];
    const text = (raw: string, l: Look) => {
      for (const piece of plainText(raw).split(/( +)/)) {
        if (!piece) continue;
        if (piece[0] === " ") { out.push({ k: "space", text: piece, look: l, w: width(piece, l, false) }); continue; }
        // Chinese, Japanese and Korean lines may break between any two characters.
        for (const part of CJK.test(piece) ? piece.match(new RegExp(`${CJK.source}|[^${CJK.source.slice(1, -1)}]+`, "g")) ?? [] : piece.split(/(?<=[-/])(?=\p{L})/u)) {
          const asPicture = !canWrite(part);
          out.push({ k: "word", text: part, look: l, w: width(part, l, asPicture), drawn: asPicture });
        }
      }
    };
    for (const i of items) {
      if (i.t === "br") out.push("br");
      else if (i.t === "page") out.push("page");
      else if (i.t === "tab") out.push({ k: "tab", look: look(i.props), w: 0 });
      else if (i.t === "field") { const l = look(i.props); out.push({ k: "field", field: i.field, look: l, w: width("00", l, false) }); }
      else if (i.t === "image") {
        const image = images.get(i.image);
        if (!image) continue;
        let w = i.image.w || (i.image.h ? i.image.h * image.width / image.height : image.width * 0.75), h = i.image.h || w * image.height / image.width;
        const f = Math.min(1, maxW / w, maxH / h);
        w *= f; h *= f;
        out.push({ k: "pic", image, w, h, alt: i.image.alt });
      } else {
        const p = i.props;
        if (p.caps) text(i.text.toUpperCase(), look(p, i.href));
        else if (p.smallCaps) for (const part of i.text.match(/\p{Ll}+|[^\p{Ll}]+/gu) ?? []) text(part.toUpperCase(), look(/\p{Ll}/u.test(part) ? { ...p, size: p.size * 0.8 } : p, i.href));
        else text(i.text, look(p, i.href));
      }
    }
    return out;
  }

  /** Gives each tab its width, now that the text after it is known. */
  function setTabs(line: Atom[], start: number, para: Para, w: number): Atom[] {
    if (!line.some(a => a.k === "tab")) return line;
    const { tabs, left, first } = para.props;
    const stops = first < 0 && !tabs.some(t => t.at === left) ? [...tabs, { at: left, align: "left" as const, dots: false }].sort((a, b) => a.at - b.at) : tabs;
    const out: Atom[] = [];
    let x = start;
    line.forEach((a, i) => {
      if (a.k !== "tab") { out.push(a); x += a.w; return; }
      const stop = stops.find(t => t.at > x + 0.5) ?? { at: (Math.floor(x / 36 + 0.02) + 1) * 36, align: "left" as const, dots: false };
      let after = 0;
      if (stop.align !== "left") for (const b of line.slice(i + 1)) { if (b.k === "tab") break; after += b.w; }
      const at = Math.min(stop.at, Math.max(x, left + w));
      const gap = Math.max(stop.align === "left" ? 1 : 0, at - x - (stop.align === "center" ? after / 2 : after));
      out.push({ ...a, w: gap, dots: stop.dots });
      x += gap;
    });
    return out;
  }

  function paragraph(p: Para, avail: number, maxH: number): Box[] {
    const pr = p.props;
    const left = Math.max(0, Math.min(pr.left, avail - 36)), right = Math.max(0, Math.min(pr.right, avail - left - 36));
    const w = avail - left - right;
    const firstX = Math.max(-left, Math.min(pr.first, w - 24));
    const all = atoms(p.items, w, maxH * 0.98);
    const strong = p.items.map(i => i.t === "text" ? i.text : "").join("").match(STRONG)?.[0];
    const rtl = pr.rtl || (strong !== undefined && RTL.test(strong));
    const align = rtl ? pr.align === "left" ? "right" : pr.align === "right" ? "left" : pr.align : pr.align;
    const lineHeight = (size: number, font: string) => {
      const natural = size * (/calibri|carlito|aptos|cambria/i.test(font) ? 1.22 : 1.15);
      return pr.line.kind === "auto" ? natural * pr.line.value : pr.line.kind === "exact" ? pr.line.value : Math.max(pr.line.value, natural);
    };
    const boxes: Box[] = [];
    if (pr.pageBreakBefore) boxes.push({ h: 0, pageBreak: true });
    if (pr.before) boxes.push({ h: pr.before, gap: true, keep: true });

    // Label of a list item: drawn at the first-line indent, with the text starting at the hanging indent.
    let label: Atom[] = [], labelW = 0;
    if (p.label) {
      label = atoms([{ t: "text", text: p.label.text, props: p.label.props }], w, maxH).filter((a): a is Atom => typeof a !== "string");
      labelW = label.reduce((n, a) => n + a.w, 0);
      const x = left + firstX, stops = [...pr.tabs.map(t => t.at), ...(firstX < 0 ? [left] : [])].filter(s => s > x + labelW + 1);
      labelW = (stops.length ? Math.min(...stops) : x + labelW + 6) - x;
    }

    const lines: { atoms: Atom[]; last: boolean; page?: boolean }[] = [];
    let cur: Atom[] = [];
    const startX = () => lines.length === 0 ? left + firstX + labelW : left;
    const used = (a: Atom[]) => setTabs(a, startX(), p, w).reduce((n, x) => n + x.w, 0);
    const room = () => left + w - startX();
    const trim = (a: Atom[]) => { let n = a.length; while (n && a[n - 1]!.k === "space") n--; return a.slice(0, n); };
    const flush = (last: boolean, page = false) => { lines.push({ atoms: setTabs(trim(cur), startX(), p, w), last, page }); cur = []; };
    // Words from neighbouring runs with no space between them stay together.
    for (let i = 0; i < all.length;) {
      const a = all[i]!;
      if (a === "br") { flush(true); i++; continue; }
      if (a === "page") { flush(true, true); i++; continue; }
      if (a.k === "space" || a.k === "tab") {
        // Keep a leading space only at the start of the paragraph.
        if (cur.length || lines.length === 0 || a.k === "tab") cur.push(a);
        i++; continue;
      }
      const group: Atom[] = [a];
      let j = i + 1;
      if (!(a.k === "word" && /[-/]$/.test(a.text)) && !(a.k === "word" && CJK.test(a.text))) {
        for (; j < all.length; j++) {
          const b = all[j]!;
          if (typeof b === "string" || b.k === "space" || b.k === "tab" || b.k === "pic" || (b.k === "word" && CJK.test(b.text))) break;
          group.push(b);
          if (b.k === "word" && /[-/]$/.test(b.text)) { j++; break; }
        }
      }
      i = j;
      if (used([...cur, ...group]) <= room() + 0.01) { cur.push(...group); continue; }
      if (trim(cur).length) flush(false);
      cur = [];
      for (const g of group) {
        if (used([...cur, g]) <= room() + 0.01 || g.k !== "word") { cur.push(g); continue; }
        // One word wider than the line: break it between characters.
        let part = "";
        const units = typeof Intl.Segmenter === "function" ? Array.from(new Intl.Segmenter().segment(g.text), s => s.segment) : [...g.text];
        for (const u of units) {
          if (part && used([...cur, clone(g, width(part + u, g.look, g.drawn))]) > room()) {
            cur.push({ ...g, text: part, w: width(part, g.look, g.drawn) });
            flush(false);
            part = "";
          }
          part += u;
        }
        cur.push({ ...g, text: part, w: width(part, g.look, g.drawn) });
      }
    }
    // A trailing page break leaves no empty line behind.
    if (trim(cur).length || !lines.length || !lines.at(-1)!.page) flush(true);

    lines.forEach((ln, n) => {
      const texts = ln.atoms.filter((a): a is Exclude<Atom, Pic> => a.k !== "pic");
      const biggest = texts.reduce<{ size: number; font: string } | undefined>((m, a) => !m || a.look.props.size > m.size ? { size: a.look.props.size, font: a.look.props.font } : m, undefined) ?? { size: p.mark.size, font: p.mark.font };
      const textH = lineHeight(biggest.size, biggest.font);
      const picH = Math.max(0, ...ln.atoms.map(a => a.k === "pic" ? a.h : 0));
      const h = picH ? Math.max(textH, picH + biggest.size * 0.25) : textH;
      const x0 = n === 0 ? left + firstX + labelW : left, space = left + w - x0;
      const content = ln.atoms.reduce((s, a) => s + a.w, 0), slack = Math.max(0, space - content);
      const spaces = ln.atoms.filter(a => a.k === "space").length;
      const stretch = align === "justify" && !ln.last && spaces && !ln.atoms.some(a => a.k === "tab") && slack < space * 0.4 ? slack / spaces : 0;
      const dx = align === "center" ? slack / 2 : align === "right" || (align === "justify" && rtl && !stretch) ? slack : 0;
      const isFirst = n === 0, isLast = n === lines.length - 1;
      boxes.push({
        h,
        // Never leave a single first or last line alone on a page.
        keep: (pr.keepNext && !ln.page) || (lines.length > 1 && !ln.page && (isFirst || n === lines.length - 2)),
        draw: async ({ page, x, y }) => {
          if (isFirst) {
            for (const a of p.anchors ?? []) if (!places.has(a)) places.set(a, { page, y });
            if (p.outline) headings.push({ ...p.outline, at: { page, y } });
          }
          if (pr.shade) page.drawRectangle({ x: x + left, y: y - h, width: w, height: h + 0.3, color: color(pr.shade) });
          if (isFirst && pr.top) rule(page, x + left, y + 1, x + left + w, y + 1, pr.top);
          if (isLast && pr.bottom) rule(page, x + left, y - h - 1, x + left + w, y - h - 1, pr.bottom);
          const base = y - h + (h - (picH ? 0 : biggest.size)) * (picH ? 0 : 0.5) + biggest.size * 0.22;
          if (isFirst && label.length) {
            const lw = label.reduce((s, a) => s + a.w, 0);
            await drawLine(page, label, rtl ? x + avail - left - firstX - lw : x + left + firstX, base, 0, rtl);
          }
          // Page numbers get their real width only now, so place the line again around them.
          const line = ln.atoms.some(a => a.k === "field") ? setTabs(ln.atoms.map(a => a.k === "field" ? { ...a, w: width(fieldText(a.field), a.look, false) } : a), x0, p, w) : ln.atoms;
          const change = content - line.reduce((s, a) => s + a.w, 0);
          await drawLine(page, line, x + x0 + dx + (align === "center" ? change / 2 : align === "right" ? change : 0), base, stretch, rtl);
        },
      });
      if (ln.page) boxes.push({ h: 0, pageBreak: true });
    });
    if (pr.after) boxes.push({ h: pr.after, gap: true, ...(pr.keepNext ? { keep: true } : {}) });
    return boxes;
  }

  const rule = (page: PDFPage, x1: number, y1: number, x2: number, y2: number, l: Line) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: l.width, color: color(l.color) });

  async function drawLine(page: PDFPage, line: Atom[], x: number, base: number, stretch: number, rtl: boolean): Promise<void> {
    // Join neighbours with the same look, so that the PDF holds phrases rather than loose words.
    interface Piece { atoms: Atom[]; w: number; text: string; drawn: boolean }
    const pieces: Piece[] = [];
    for (const a of line) {
      const w = a.w + (a.k === "space" ? stretch : 0);
      const last = pieces.at(-1), lead = last?.atoms[0];
      const text = a.k === "word" || a.k === "space" ? a.text : "";
      const joinable = text && last?.text && lead && lead.k !== "pic" && a.k !== "pic" && lead.look === a.look;
      if (joinable && (a.k === "space" || (a.k === "word" && a.drawn === last.drawn) || !last.text.trim())) {
        last.atoms.push(a); last.w += w; last.text += text;
        if (a.k === "word") last.drawn = a.drawn;
      } else pieces.push({ atoms: [a], w, text, drawn: a.k === "word" && a.drawn });
    }
    if (rtl) pieces.reverse();
    for (const piece of pieces) {
      const a = piece.atoms[0]!;
      if (a.k === "pic") {
        page.drawImage(a.image, { x, y: base - 1, width: a.w, height: a.h });
      } else if (a.k === "tab") {
        if (a.dots) {
          const dot = a.look.font.widthOfTextAtSize(".", a.look.size) * 1.6, count = Math.floor((a.w - 4) / dot);
          for (let i = 0; i < count; i++) page.drawCircle({ x: x + a.w - 3 - i * dot, y: base + 0.6, size: a.look.size * 0.045, color: color(a.look.props.color) });
        }
      } else {
        const l = a.look, y = base + l.shift;
        const text = a.k === "field" ? fieldText(a.field) : piece.text;
        if (l.props.background && text) page.drawRectangle({ x, y: y - l.size * 0.22, width: piece.w, height: l.size * 1.12, color: color(l.props.background) });
        if (piece.drawn) {
          drawn = true;
          const style = drawnStyle(l, rtl), lead = /^ */.exec(text)![0].length;
          const t = await env.draw(text.trim(), style), natural = env.measure(text.trim(), style);
          // Spaces around the words keep their own width; the picture takes the rest.
          const space = l.font.widthOfTextAtSize(" ", l.size) * l.squeeze + stretch, tail = /( *)$/.exec(text)![1]!.length;
          // The browser's own spaces differ from the PDF font's, so fit the phrase to the room it was given.
          const fit = natural > 0 ? Math.max(0.7, Math.min(1.6, (piece.w - (lead + tail) * space) / natural)) : 1;
          const px = x + (rtl ? tail : lead) * space, py = y + t.ascent - t.h;
          if (t.mask) {
            const name = page.node.newXObject("Words", words(t.mask, l.props.color ?? "000000"));
            page.pushOperators(pushGraphicsState(), concatTransformationMatrix(t.w * fit, 0, 0, t.h, px, py), drawObject(name), popGraphicsState());
          } else if (t.png) page.drawImage(await doc.embedPng(t.png), { x: px, y: py, width: t.w * fit, height: t.h });
        } else if (text.trim()) {
          page.pushOperators(pushGraphicsState(), setCharacterSqueeze(l.squeeze * 100), setWordSpacing(stretch / l.squeeze));
          page.drawText(text, { x, y, size: l.size, font: l.font, color: color(l.props.color) });
          page.pushOperators(popGraphicsState());
        }
        const lineAt = (dy: number) => page.drawLine({ start: { x, y: y + dy }, end: { x: x + piece.w, y: y + dy }, thickness: Math.max(0.4, l.size * 0.05), color: color(l.props.color) });
        if (l.props.underline && text) lineAt(-l.size * 0.12);
        if (l.props.strike && text) lineAt(l.size * 0.28);
        const rect = [x, y - l.size * 0.2, x + piece.w, y + l.size * 0.85];
        if (l.href?.startsWith("#")) jumps.push({ page, rect, to: l.href.slice(1) });
        else if (l.href) {
          const ref = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(encodeURI(decodeSafe(l.href))) } }));
          page.node.addAnnot(ref);
        }
      }
      x += piece.w;
    }
  }

  function table(t: Table, avail: number, maxH: number): Box[] {
    const cols = t.widths.length;
    let widths = t.widths;
    const known = widths.reduce((a, b) => a + b, 0);
    if (!known || widths.some(w => w <= 0)) widths = widths.map(w => w > 0 ? Math.min(w, avail / cols) : avail / cols);
    const total = widths.reduce((a, b) => a + b, 0), scale = Math.min(1, avail / total);
    widths = widths.map(w => w * scale);
    const tw = total * scale;
    // Word moves a table left by its cell padding; keep it inside the page here.
    const x0 = t.align === "center" ? (avail - tw) / 2 : t.align === "right" ? avail - tw : Math.max(0, Math.min(t.indent, avail - tw));
    const lefts = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
    interface Laid { x: number; w: number; content: Box[]; cell: Table["rows"][number]["cells"][number]; row: number }
    const laid: Laid[][] = t.rows.map((r, ri) => r.cells.filter(c => c.rows > 0).map(cell => {
      const x = lefts[cell.col] ?? 0, w = widths.slice(cell.col, cell.col + cell.span).reduce((a, b) => a + b, 0);
      const inner = Math.max(12, w - cell.pad[1] - cell.pad[3]);
      // Break marks have no meaning inside a cell.
      return { x, w, cell, row: ri, content: flow(cell.blocks, inner, maxH).filter(b => !b.pageBreak) };
    }));
    const need = (l: Laid) => height(l.content) + l.cell.pad[0] + l.cell.pad[2];
    const heights = t.rows.map((r, i) => Math.max(r.minHeight, r.exact ? 0 : 6, ...laid[i]!.filter(l => l.cell.rows === 1).map(l => r.exact ? 0 : need(l))));
    laid.flat().filter(l => l.cell.rows > 1).forEach(l => {
      const end = Math.min(t.rows.length, l.row + l.cell.rows), has = heights.slice(l.row, end).reduce((a, b) => a + b, 0);
      if (need(l) > has) heights[end - 1]! += need(l) - has;
    });

    const paint = async (l: Laid, content: Box[], h: number, { page, x, y }: At, edges = l.cell.edges) => {
      const cx = x + x0 + l.x;
      if (l.cell.shade) page.drawRectangle({ x: cx, y: y - h, width: l.w, height: h, color: color(l.cell.shade) });
      const free = Math.max(0, h - l.cell.pad[0] - l.cell.pad[2] - height(content));
      let cy = y - l.cell.pad[0] - (l.cell.valign === "center" ? free / 2 : l.cell.valign === "bottom" ? free : 0);
      for (const b of content) { await b.draw?.({ page, x: cx + l.cell.pad[3], y: cy }); cy -= b.h; }
      if (edges.top) rule(page, cx, y, cx + l.w, y, edges.top);
      if (edges.bottom) rule(page, cx, y - h, cx + l.w, y - h, edges.bottom);
      if (edges.left) rule(page, cx, y, cx, y - h, edges.left);
      if (edges.right) rule(page, cx + l.w, y, cx + l.w, y - h, edges.right);
    };
    const rowBox = (cells: { l: Laid; content: Box[] }[], h: number): Box => ({
      h,
      draw: async at => { for (const c of cells) await paint(c.l, c.content, h, at); },
      split: room => {
        const top: Box[][] = [], rest: Box[][] = [];
        for (const { l, content } of cells) {
          let used = l.cell.pad[0] + l.cell.pad[2], n = 0;
          while (n < content.length && used + content[n]!.h <= room) used += content[n++]!.h;
          top.push(content.slice(0, n)); rest.push(content.slice(n));
        }
        if (top.every(c => !c.some(b => b.draw)) || rest.every(c => !c.length)) return undefined;
        const box = (c: Box[][]) => { const list = cells.map(({ l }, i) => ({ l, content: c[i]! })); return rowBox(list, Math.max(6, ...list.map(x => height(x.content) + x.l.cell.pad[0] + x.l.cell.pad[2]))); };
        return [box(top), box(rest)];
      },
    });

    const out: Box[] = [];
    for (let i = 0; i < t.rows.length;) {
      // Rows joined by merged cells move together.
      let end = i + 1;
      for (let r = i; r < end; r++) for (const l of laid[r]!) end = Math.max(end, Math.min(t.rows.length, r + l.cell.rows));
      const h = heights.slice(i, end).reduce((a, b) => a + b, 0), from = i, to = end;
      if (end - i === 1) out.push(rowBox(laid[i]!.map(l => ({ l, content: l.content })), h));
      else if (h <= maxH) out.push({ h, draw: async at => {
        let y = at.y;
        for (let r = from; r < to; r++) {
          for (const l of laid[r]!) await paint(l, l.content, heights.slice(r, Math.min(to, r + l.cell.rows)).reduce((a, b) => a + b, 0), { ...at, y });
          y -= heights[r]!;
        }
      } });
      else for (let r = i; r < end; r++) out.push(rowBox(laid[r]!.map(l => ({ l, content: l.content })), Math.max(heights[r]!, ...laid[r]!.map(need))));
      i = end;
    }
    if (t.rows[0]?.header && out.length > 1 && out[0]!.h < maxH / 3) for (const b of out.slice(1)) b.repeat = out[0]!;
    return out;
  }

  function flow(blocks: Block[], avail: number, maxH: number): Box[] {
    const out: Box[] = [];
    let after = 0;
    blocks.forEach((b, i) => {
      const previous = after;
      after = 0;
      if (b.t === "table") { out.push(...table(b, avail, maxH)); return; }
      const near = (n: Block | undefined) => b.props.contextual && n?.t === "para" && n.style === b.style;
      const before = near(blocks[i - 1]) ? 0 : b.props.before;
      after = near(blocks[i + 1]) ? 0 : b.props.after;
      const p = { ...b, props: { ...b.props, after, before: model.addSpacing ? before : Math.max(0, before - previous) } };
      // Word requires an empty paragraph after a table that ends a cell; it takes no space here.
      if (!b.items.length && !b.label && blocks[i - 1]?.t === "table" && i === blocks.length - 1) return;
      out.push(...paragraph(p, avail, maxH));
    });
    return out;
  }

  // -- Shapes placed on the page (slides)
  const outline = (d: string) => pathSteps(d).map(({ op, p }) => op === "Z" ? closePath() : op === "M" ? moveTo(p[0]!, p[1]!) : op === "L" ? lineTo(p[0]!, p[1]!) : appendBezierCurve(p[0]!, p[1]!, p[2]!, p[3]!, p[4]!, p[5]!));
  async function drawShape(page: PDFPage, s: Shape, pageH: number): Promise<void> {
    const top = pageH - s.y, turn = (deg: number, fh = false, fv = false) => {
      const a = -deg * Math.PI / 180, cx = s.x + s.w / 2, cy = top - s.h / 2, sx = fh ? -1 : 1, sy = fv ? -1 : 1, [p, q, r, t] = [Math.cos(a) * sx, Math.sin(a) * sx, -Math.sin(a) * sy, Math.cos(a) * sy];
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(p, q, r, t, cx - p * cx - r * cy, cy - q * cx - t * cy));
    };
    const f = s.fill, border = s.line ? { borderColor: color(s.line.color), borderWidth: s.line.width } : {};
    if (s.path) {
      turn(s.rot ?? 0, s.flipH, s.flipV);
      const image = f?.picture && images.get(f.picture), even = f && f.stops.length > 1;
      if (image || even) {
        page.pushOperators(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, -1, s.x, top), ...outline(s.path), clip(), endPath());
        if (image) page.pushOperators(concatTransformationMatrix(1, 0, 0, -1, -s.x, top));
        if (image) page.drawImage(image, { x: s.x, y: top - s.h, width: s.w, height: s.h });
        else if (even) {
          const rgbOf = (h: string) => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255), st = f.stops, a = (f.angle ?? 90) * Math.PI / 180;
          const reach = (Math.abs(s.w * Math.cos(a)) + Math.abs(s.h * Math.sin(a))) / 2, dx = Math.cos(a) * reach, dy = Math.sin(a) * reach;
          const parts = st.slice(1).map((n, i) => ({ FunctionType: 2, Domain: [0, 1], C0: rgbOf(st[i]!.hex), C1: rgbOf(n.hex), N: 1 }));
          const steps = st.slice(1, -1).map(x => x.at), from = st[0]!.at, to = Math.max(from + 0.001, st.at(-1)!.at);
          const fn = { FunctionType: 3, Domain: [0, 1], Functions: parts, Bounds: steps.map(x => (x - from) / (to - from)), Encode: parts.flatMap(() => [0, 1]) };
          const at = (k: number) => [s.w / 2 + dx * (2 * k - 1), s.h / 2 + dy * (2 * k - 1)];
          const shade = doc.context.register(doc.context.obj({ ShadingType: 2, ColorSpace: "DeviceRGB", Coords: [...at(from), ...at(to)], Function: fn, Extend: [true, true] }));
          const resources = page.node.Resources()!, key = PDFName.of("Shading");
          let dict = resources.lookupMaybe(key, PDFDict);
          if (!dict) resources.set(key, dict = doc.context.obj({}) as PDFDict);
          const name = `Sh${shade.objectNumber}`;
          dict.set(PDFName.of(name), shade);
          page.pushOperators(PDFOperator.of(PDFOperatorNames.ShadingFill, [PDFName.of(name)]));
        }
        page.pushOperators(popGraphicsState());
      }
      const solid = f && f.stops.length === 1 ? { color: color(f.stops[0]!.hex), opacity: f.stops[0]!.alpha } : {};
      if (s.line || "color" in solid) page.drawSvgPath(s.path, { x: s.x, y: top, ...solid, ...border });
      page.pushOperators(popGraphicsState());
    }
    if (!s.blocks) return;
    const extra = s.turn ?? 0, swap = extra !== 0, w = swap ? s.h : s.w, h = swap ? s.w : s.h, x = s.x + (s.w - w) / 2, y = top - (s.h - h) / 2;
    const [pt, pr, pb, pl] = s.pad ?? [0, 0, 0, 0], room = Math.max(12, w - pl - pr), columns = s.columns ?? 1, gap = 12, each = (room - gap * (columns - 1)) / columns;
    const wide = s.noWrap ? 5000 : each, boxes = flow(s.blocks, wide, Math.max(72, pageH)).filter(b => !b.pageBreak), full = height(boxes);
    const align = s.blocks[0]?.t === "para" ? s.blocks[0].props.align : "left", shift = !s.noWrap ? 0 : align === "center" ? (room - wide) / 2 : align === "right" ? room - wide : 0;
    const perColumn = columns > 1 ? Math.max(h - pt - pb, full / columns) : Infinity, free = h - pt - pb - Math.min(full, perColumn);
    turn((s.rot ?? 0) + extra);
    const start = y - pt - (s.valign === "center" ? free / 2 : s.valign === "bottom" ? free : 0);
    let at = start, column = 0;
    for (const b of boxes) {
      if (start - at + b.h > perColumn + 0.5 && column < columns - 1) { column++; at = start; }
      await b.draw?.({ page, x: x + pl + shift + column * (each + gap), y: at });
      at -= b.h;
    }
    page.pushOperators(popGraphicsState());
  }

  // -- Pages
  const pages: { page: PDFPage; setup: PageSetup; header?: Box[]; footer?: Box[] }[] = [];
  let y = 0, current: (typeof pages)[number] | undefined, top = 0, bottom = 0;
  for (const s of [...model.sections, ...(model.notes.length ? [{ ...model.sections.at(-1)!, blocks: model.notes, newPage: false, first: undefined }] : [])]) {
    const size = o.pageSize === "a4" ? [595.28, 841.89] : o.pageSize === "letter" ? [612, 792] : o.pageSize === "a5" ? [419.53, 595.28] : [s.page.w, s.page.h];
    const landscape = s.page.w > s.page.h;
    const setup: PageSetup = { ...s.page, w: landscape ? Math.max(...size) : size[0]!, h: landscape ? Math.min(...size) : size[1]! };
    const avail = Math.max(72, setup.w - setup.left - setup.right);
    const std = { header: s.header && flow(s.header, avail, setup.h / 3), footer: s.footer && flow(s.footer, avail, setup.h / 3) };
    const firstOnes = s.first && { header: s.first.header && flow(s.first.header, avail, setup.h / 3), footer: s.first.footer && flow(s.first.footer, avail, setup.h / 3) };
    let opened = false;
    const open = async () => {
      if (pages.length >= MAX_DOCX_PAGES) throw new DocxError(`This document needs more than ${MAX_DOCX_PAGES.toLocaleString("en")} pages. Split it into smaller files.`);
      const page = doc.addPage([setup.w, setup.h]);
      const use = !opened && firstOnes ? firstOnes : std;
      opened = true;
      current = { page, setup, ...(use.header ? { header: use.header } : {}), ...(use.footer ? { footer: use.footer } : {}) };
      pages.push(current);
      // A tall header or footer pushes the text, as in Word.
      top = setup.h - Math.max(setup.top, use.header ? setup.header + height(use.header) + 4 : 0);
      bottom = Math.max(setup.bottom, use.footer ? setup.footer + height(use.footer) + 4 : 0);
      if (top - bottom < 72) { top = setup.h - 36; bottom = 36; }
      y = top;
      await env.progress?.(pages.length);
    };
    if (!current || s.newPage || current.setup.w !== setup.w || current.setup.h !== setup.h) await open(); else opened = true;
    if (model.notes.length && s.blocks === model.notes) {
      if (y - 40 < bottom) await open();
      rule(current!.page, setup.left, y - 12, setup.left + 144, y - 12, { width: 0.5 });
      y -= 20;
    }
    if (s.bookmark) headings.push({ title: s.bookmark, level: 0, at: { page: current!.page, y: setup.h } });
    for (const x of s.shapes ?? []) await drawShape(current!.page, x, setup.h);
    const maxH = Math.max(72, top - bottom);
    const queue = flow(s.blocks, avail, maxH);
    for (let i = 0; i < queue.length; i++) {
      let b = queue[i]!;
      if (b.pageBreak) { if (y < top || queue.slice(0, i).some(x => x.pageBreak)) { if (queue.slice(i + 1).some(x => x.draw)) await open(); } continue; }
      if (b.gap && y === top && pages.length > 1 && i > 0) continue;
      // Boxes to keep with this one.
      let group = b.h, n = i;
      while (queue[n]!.keep && queue[n + 1] && !queue[n + 1]!.pageBreak && n - i < 30) group += queue[++n]!.h;
      if (y - (group <= top - bottom ? group : b.h) < bottom - 0.5) {
        const parts = b.split && b.h > (top - bottom) * 0.5 ? b.split(y - bottom) : undefined;
        if (parts) { b = parts[0]; queue.splice(i + 1, 0, { ...parts[1], ...(queue[i]!.repeat ? { repeat: queue[i]!.repeat } : {}) }); }
        else if (b.gap) { y = bottom; continue; }
        else if (y < top) {
          await open();
          const head = queue[i]!.repeat;
          if (head) { await head.draw?.({ page: current!.page, x: setup.left, y }); y -= head.h; }
          if (b.h > y - bottom) { const again = b.split?.(y - bottom); if (again) { b = again[0]; queue.splice(i + 1, 0, { ...again[1], ...(head ? { repeat: head } : {}) }); } }
        }
      }
      await b.draw?.({ page: current!.page, x: setup.left, y });
      y -= b.h;
    }
  }

  pageTotal = pages.length;
  for (const [i, p] of pages.entries()) {
    pageNumber = i + 1;
    let hy = p.setup.h - p.setup.header;
    for (const b of p.header ?? []) { await b.draw?.({ page: p.page, x: p.setup.left, y: hy }); hy -= b.h; }
    let fy = p.setup.footer + height(p.footer ?? []);
    for (const b of p.footer ?? []) { await b.draw?.({ page: p.page, x: p.setup.left, y: fy }); fy -= b.h; }
  }
  const dest = (at: { page: PDFPage; y: number }) => doc.context.obj([at.page.ref, PDFName.of("XYZ"), null, at.y + 4, null]);
  for (const j of jumps) {
    const at = places.get(j.to);
    if (at) j.page.node.addAnnot(doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: j.rect, Border: [0, 0, 0], Dest: dest(at) })));
  }
  bookmarks(model.outline ? model.outline.flatMap(b => { const at = places.get(b.anchor); return at ? [{ ...b, at }] : []; }) : headings);

  function bookmarks(list: (Bookmark & { at: { page: PDFPage; y: number } })[]) {
    if (!list.length) return;
    interface Node { ref: PDFRef; level: number; title: string; at: { page: PDFPage; y: number }; kids: Node[] }
    const root: Node = { ref: doc.context.nextRef(), level: -Infinity, title: "", at: list[0]!.at, kids: [] }, open = [root];
    for (const b of list) {
      const n: Node = { ...b, ref: doc.context.nextRef(), kids: [] };
      while (open.at(-1)!.level >= b.level) open.pop();
      open.at(-1)!.kids.push(n);
      open.push(n);
    }
    const ends = (n: Node) => n.kids.length ? { First: n.kids[0]!.ref, Last: n.kids.at(-1)!.ref } : {};
    const write = (n: Node) => n.kids.forEach((k, i) => {
      doc.context.assign(k.ref, doc.context.obj({
        Title: PDFHexString.fromText(k.title), Parent: n.ref, Dest: dest(k.at), ...ends(k),
        // Negative: the entry starts closed.
        ...(k.kids.length ? { Count: -k.kids.length } : {}),
        ...(n.kids[i - 1] ? { Prev: n.kids[i - 1]!.ref } : {}), ...(n.kids[i + 1] ? { Next: n.kids[i + 1]!.ref } : {}),
      }));
      write(k);
    });
    write(root);
    doc.context.assign(root.ref, doc.context.obj({ Type: "Outlines", Count: root.kids.length, ...ends(root) }));
    doc.catalog.set(PDFName.of("Outlines"), root.ref);
    doc.catalog.set(PDFName.of("PageMode"), PDFName.of("UseOutlines"));
  }
  doc.catalog.set(PDFName.of("ViewerPreferences"), doc.context.obj({ DisplayDocTitle: Boolean(model.title) }));
  return { doc, pages: pages.length, drawn };
}

function decodeSafe(s: string) { try { return decodeURI(s); } catch { return s; } }
