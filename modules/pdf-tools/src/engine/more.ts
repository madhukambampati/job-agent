import {
  decodePDFRawStream, degrees, PDFArray, PDFBool, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, PDFString, PDFHexString, rgb,
  StandardFonts, PDFTextField, PDFDropdown, PDFOptionList, type PDFFont, type PDFPage, type PDFEmbeddedPage, type PDFObject,
} from "@cantoo/pdf-lib";
import { MAX_PDF_BYTES, newPdf, PdfError } from "./pdf";

// ---------------------------------------------------------------------------------------------
// Page orders (pure). Indices are 0-based.

export const reverseOrder = (n: number) => Array.from({ length: n }, (_, i) => n - 1 - i);

/** "odd" means pages 1, 3, 5… as people count them (indices 0, 2, 4…). */
export const oddEvenOrder = (n: number, which: "odd" | "even") => Array.from({ length: n }, (_, i) => i).filter((i) => (which === "odd" ? i % 2 === 0 : i % 2 === 1));

/** Pages left after removing `remove`. Throws when nothing would be left. */
export function deleteOrder(n: number, remove: Set<number>): number[] {
  const keep = Array.from({ length: n }, (_, i) => i).filter((i) => !remove.has(i));
  if (!keep.length) throw new PdfError("damaged", "That would remove every page. Leave at least one.");
  return keep;
}

/** Each chosen page repeated `copies` extra times, right after itself or at the end. */
export function duplicateOrder(n: number, pages: Set<number>, copies: number, placement: "after" | "end"): number[] {
  const out: number[] = [];
  const tail: number[] = [];
  for (let i = 0; i < n; i++) {
    out.push(i);
    if (pages.has(i)) for (let c = 0; c < copies; c++) (placement === "after" ? out : tail).push(i);
  }
  return [...out, ...tail];
}

/**
 * Front and back scans: fronts 1..a, backs 1..b (often scanned in reverse when the stack is
 * turned over). Result: front 1, back 1, front 2, back 2… with leftovers at the end.
 */
export function interleaveOrder(a: number, b: number, backsReversed: boolean): { doc: 0 | 1; index: number }[] {
  const backs = Array.from({ length: b }, (_, i) => (backsReversed ? b - 1 - i : i));
  const out: { doc: 0 | 1; index: number }[] = [];
  for (let i = 0; i < Math.max(a, b); i++) {
    if (i < a) out.push({ doc: 0, index: i });
    if (i < b) out.push({ doc: 1, index: backs[i]! });
  }
  return out;
}

/**
 * Saddle-stitch booklet: pages padded with blanks (null) to a multiple of 4, then each sheet side
 * holds [left, right]. Print double-sided (flip on the short edge), fold, staple.
 */
export function bookletOrder(n: number): (number | null)[][] {
  const total = Math.ceil(n / 4) * 4;
  const at = (i: number) => (i < n ? i : null);
  const sides: (number | null)[][] = [];
  for (let s = 0; s < total / 4; s++) {
    sides.push([at(total - 1 - 2 * s), at(2 * s)]);
    sides.push([at(2 * s + 1), at(total - 2 - 2 * s)]);
  }
  return sides;
}

export const N_UP = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3], 16: [4, 4] } as const;
export type NUp = keyof typeof N_UP;

// ---------------------------------------------------------------------------------------------
// Displayed page geometry. Pages can carry /Rotate; users think in the page as shown.

export const rotationOf = (p: PDFPage) => ((p.getRotation().angle % 360) + 360) % 360;

/** Size of the page as displayed (crop box, after rotation). */
export function shownSize(p: PDFPage): [number, number] {
  const b = p.getCropBox();
  return rotationOf(p) % 180 ? [b.height, b.width] : [b.width, b.height];
}

/** Maps a point in displayed coordinates (origin bottom-left) to unrotated page space. */
export function toPageSpace(p: PDFPage, vx: number, vy: number): [number, number] {
  const b = p.getCropBox();
  const [vw, vh] = shownSize(p);
  const r = rotationOf(p);
  let x: number, y: number;
  // /Rotate is clockwise. Undo the viewer rotation before restoring the crop origin.
  if (r === 90) [x, y] = [vh - vy, vx];
  else if (r === 180) [x, y] = [vw - vx, vh - vy];
  else if (r === 270) [x, y] = [vy, vw - vx];
  else [x, y] = [vx, vy];
  return [b.x + x, b.y + y];
}

export function rotatePages(doc: PDFDocument, indices: Iterable<number>, by: 90 | 180 | 270) {
  for (const i of indices) {
    const p = doc.getPage(i);
    p.setRotation(degrees((rotationOf(p) + by) % 360));
  }
}

// ---------------------------------------------------------------------------------------------
// Stamps: watermark, header and footer, dates, Bates numbers

export type StampPosition = "top-left" | "top-center" | "top-right" | "middle-left" | "center" | "middle-right" | "bottom-left" | "bottom-center" | "bottom-right";

export interface Stamp {
  position: StampPosition;
  /** Text with {n}, {total}, {date}, {file}, {bates}. */
  text: string;
}

export interface StampOptions {
  stamps: Stamp[];
  fontSize: number;
  /** 0–1 */
  opacity: number;
  /** Hex colour, #rrggbb */
  color: string;
  /** Extra rotation of the text in degrees, counter-clockwise as displayed (e.g. 45 for a diagonal watermark). */
  angle: number;
  bold: boolean;
  margin: number;
  /** Optional bottom baseline override for running footers. */
  footerMargin?: number;
  /** 0-based pages to stamp; all when empty. */
  pages?: Set<number>;
  date: string;
  file: string;
  bates?: { prefix: string; start: number; digits: number; suffix: string };
}

export const batesLabel = (b: NonNullable<StampOptions["bates"]>, k: number) => `${b.prefix}${String(b.start + k).padStart(b.digits, "0")}${b.suffix}`;

export function fillTemplate(t: string, v: { n: number; total: number; date: string; file: string; bates: string }) {
  return t.replaceAll("{n}", String(v.n)).replaceAll("{total}", String(v.total)).replaceAll("{date}", v.date).replaceAll("{file}", v.file).replaceAll("{bates}", v.bates);
}

/** Characters the standard fonts can't draw (they cover Western European text only). */
export function undrawable(font: PDFFont, text: string): string[] {
  const chars = new Set(font.getCharacterSet());
  return [...new Set([...text.replace(/[\r\n\t]/g, "")].filter((ch) => !chars.has(ch.codePointAt(0)!)))];
}

const hexColor = (h: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h);
  const v = m ? parseInt(m[1]!, 16) : 0x333333;
  return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
};

// The standard-font PDF text operator advances one glyph at a time. Measuring
// pairs with kerning can understate the printed width (for example, "AVAV").
function stampMeasure(font: PDFFont) {
  const widths = new Map<string, number>();
  return (line: string) => {
    let width = 0;
    for (const ch of line) {
      if (!widths.has(ch)) widths.set(ch, font.widthOfTextAtSize(ch, 1));
      width += widths.get(ch)!;
    }
    return width;
  };
}

// Reserve a gap only between populated fields. Short fields give their spare
// space to neighbours, and the centre always stays on the page's midpoint.
function runningWidths(stamps: Stamp[], width: number, measure: (text: string) => number, size: number) {
  const limits = new Map<StampPosition, number>();
  const gap = Math.min(8, width / 10);
  for (const edge of ["top", "bottom"] as const) {
    const need = (side: string) => {
      const stamp = stamps.find(s => s.position === edge + "-" + side);
      return stamp ? measure(stamp.text) * size : 0;
    };
    const left = need("left"), centre = need("center"), right = need("right");
    if (centre && (left || right)) {
      const third = (width - 2 * gap) / 3;
      const side = Math.min(third, Math.max(left, right));
      const mid = Math.min(centre, width - 2 * (gap + side));
      limits.set(`${edge}-center`, mid);
      limits.set(`${edge}-left`, (width - mid) / 2 - gap);
      limits.set(`${edge}-right`, (width - mid) / 2 - gap);
    } else if (left && right) {
      const room = width - gap;
      limits.set(`${edge}-left`, room - Math.min(right, room / 2));
      limits.set(`${edge}-right`, room - Math.min(left, room / 2));
    }
  }
  return limits;
}

// Keep both ends of a long name so that its extension and version remain visible.
function shortenStamp(text: string, measure: (text: string) => number, limit: number) {
  if (measure(text) <= limit) return text;
  if (measure("…") > limit) throw new PdfError("damaged", "This page is too narrow for the selected header or footer fields.");
  const cut = (n: number) => text.slice(0, Math.floor(n / 2)) + "…" + text.slice(text.length - Math.ceil(n / 2));
  let lo = 0, hi = text.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (measure(cut(mid)) <= limit) lo = mid;
    else hi = mid;
  }
  return cut(lo);
}

export async function stampPdf(doc: PDFDocument, o: StampOptions): Promise<number> {
  const font = await doc.embedFont(o.bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
  const sample = o.stamps.map((s) => fillTemplate(s.text, { n: 1, total: 1, date: o.date, file: o.file, bates: o.bates ? batesLabel(o.bates, 0) : "" })).join("");
  const bad = undrawable(font, sample);
  if (bad.length) throw new PdfError("damaged", "These characters can't be drawn with the built-in PDF font: {characters}. Use Latin letters, digits and common punctuation.", { characters: bad.slice(0, 10).join(" ") });
  const pages = doc.getPages();
  const total = pages.length;
  const measure = stampMeasure(font);
  const running = o.angle === 0 && (o.footerMargin !== undefined || o.stamps.length > 1 || o.stamps.some(s => s.text.includes("{file}")));
  let k = 0;
  pages.forEach((page, i) => {
    if (o.pages?.size && !o.pages.has(i)) return;
    const vars = { n: i + 1, total, date: o.date, file: o.file, bates: o.bates ? batesLabel(o.bates, k) : "" };
    k++;
    const stamps = o.stamps.map(s => {
      const text = fillTemplate(s.text, vars);
      const inRow = running && (s.position.startsWith("top-") || s.position.startsWith("bottom-"));
      return { position: s.position, text: inRow ? text.replace(/[\r\n\t]/g, " ") : text, inRow, file: s.text.includes("{file}") };
    }).filter(s => s.text.trim());
    const width = shownSize(page)[0] - 2 * o.margin;
    const limits = running ? runningWidths(stamps, width, measure, o.fontSize) : null;
    for (const s of stamps) {
      const room = limits?.get(s.position) ?? width;
      // Prefer the chosen size for filenames. Allow up to six em of text
      // even at large settings. Preserve labels down to the 4 pt minimum.
      const limit = s.file ? Math.min(room / 4, Math.max(6, room / o.fontSize)) : room / 4;
      const text = s.inRow ? shortenStamp(s.text, measure, limit) : s.text;
      drawStamp(page, font, text, s.position, o, measure, room);
    }
  });
  return k;
}

function drawStamp(page: PDFPage, font: PDFFont, text: string, pos: StampPosition, o: StampOptions, measure: (text: string) => number, room: number) {
  const [vw, vh] = shownSize(page);
  const lines = text.split("\n");
  const a = (o.angle * Math.PI) / 180;
  // Shrink the text when its (rotated) block would not fit inside the margins, so nothing is cut off.
  const w1 = Math.max(...lines.map(measure));
  const h1 = 1.2 * (lines.length - 1) + 1;
  const c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
  const bottom = pos.startsWith("bottom-") ? o.footerMargin ?? o.margin : o.margin;
  if (o.footerMargin !== undefined && pos.startsWith("bottom-") && bottom + o.fontSize >= vh) {
    throw new PdfError("damaged", "The footer would be outside this page. Select a smaller footer distance or text size.");
  }
  const fit = Math.min(room / (w1 * c + h1 * sn), (vh - o.margin - bottom) / (w1 * sn + h1 * c));
  const size = Math.max(4, Math.min(o.fontSize, fit * 0.98));
  const lh = size * 1.2;
  const blockW = w1 * size;
  const blockH = lh * (lines.length - 1) + size;
  const [v, h] = pos === "center" ? ["middle", "center"] : (pos.split("-") as [string, string]);
  // Centre of the text block in displayed coordinates.
  const cx = h === "left" ? o.margin + blockW / 2 : h === "right" ? vw - o.margin - blockW / 2 : vw / 2;
  const cy = v === "bottom" ? bottom + blockH / 2 : v === "top" ? vh - o.margin - blockH / 2 : vh / 2;
  const rot = rotationOf(page);
  lines.forEach((line, li) => {
    const w = measure(line) * size;
    const lx = h === "left" ? -blockW / 2 : h === "right" ? blockW / 2 - w : -w / 2;
    const ly = blockH / 2 - size - li * lh;
    // Rotate the line's start around the block centre, then map into page space.
    const vx = cx + lx * Math.cos(a) - ly * Math.sin(a);
    const vy = cy + lx * Math.sin(a) + ly * Math.cos(a);
    const [x, y] = toPageSpace(page, vx, vy);
    page.drawText(line, { x, y, size, font, color: hexColor(o.color), opacity: o.opacity, rotate: degrees(rot + o.angle) });
  });
}

// ---------------------------------------------------------------------------------------------
// Forms

/** Turns form fields into fixed page content. Returns how many fields were flattened. */
export function flattenForms(doc: PDFDocument): number {
  let form;
  try { form = doc.getForm(); } catch { return 0; }
  const n = form.getFields().length;
  if (!n) return 0;
  try {
    const font = doc.embedStandardFont(StandardFonts.Helvetica);
    const supported = new Set(font.getCharacterSet());
    const refreshAll = form.acroForm.dict.lookupMaybe(PDFName.of("NeedAppearances"), PDFBool)?.asBoolean() === true;
    for (const field of form.getFields()) {
      if (!refreshAll && !field.needsAppearancesUpdate()) continue;
      const values = field instanceof PDFTextField ? [field.getText() ?? ""] : field instanceof PDFDropdown || field instanceof PDFOptionList ? field.getSelected() : [];
      if (values.some((value) => [...value].some((ch) => !/[\n\r\t]/.test(ch) && !supported.has(ch.codePointAt(0)!)))) throw new Error("The fallback font cannot represent a field value");
      if (refreshAll) form.markFieldAsDirty(field.ref);
    }
    form.updateFieldAppearances(font);
    if (form.getFields().some((field) => field.needsAppearancesUpdate())) throw new Error("Missing field appearance");
  } catch {
    throw new Error("This form cannot be safely flattened because a field's visible appearance could not be generated. Keep the original and save it with appearances in a PDF editor first. No flattened file was created.");
  }
  form.flatten({ updateFieldAppearances: false });
  if (!form.getFields().length) doc.catalog.delete(PDFName.of("AcroForm"));
  return n;
}

// ---------------------------------------------------------------------------------------------
// Layout: drawing pages onto new sheets (N-up, booklet, resize, margins)

export const PAPER: Record<string, [number, number]> = {
  A3: [841.89, 1190.55], A4: [595.28, 841.89], A5: [419.53, 595.28], Letter: [612, 792], Legal: [612, 1008], Tabloid: [792, 1224],
};

export function paperName(w: number, h: number): string {
  const [a, b] = w < h ? [w, h] : [h, w];
  for (const [name, [pw, ph]] of Object.entries(PAPER)) if (Math.abs(a - pw) < 3 && Math.abs(b - ph) < 3) return `${name} ${w <= h ? "portrait" : "landscape"}`;
  return "Custom";
}

export interface Cell { index: number | null; x: number; y: number; w: number; h: number }
export interface Sheet { width: number; height: number; cells: Cell[] }

/** Draws an embedded page into a box, keeping its shape, centred, honouring the source page's rotation. */
function drawFitted(sheet: PDFPage, emb: PDFEmbeddedPage, rot: number, c: Cell) {
  const [w, h] = [emb.width, emb.height];
  const [sw, sh] = rot % 180 ? [h, w] : [w, h];
  const s = Math.min(c.w / sw, c.h / sh);
  const bx = c.x + (c.w - sw * s) / 2, by = c.y + (c.h - sh * s) / 2;
  let x = bx, y = by;
  if (rot === 90) y = by + w * s;
  else if (rot === 180) { x = bx + w * s; y = by + h * s; }
  else if (rot === 270) x = bx + h * s;
  sheet.drawPage(emb, { x, y, xScale: s, yScale: s, rotate: degrees(-rot) });
}

export async function layoutPages(src: PDFDocument, sheets: Sheet[]): Promise<PDFDocument> {
  const out = await newPdf();
  const srcPages = src.getPages();
  const used = [...new Set(sheets.flatMap((s) => s.cells.map((c) => c.index)).filter((i): i is number => i !== null))];
  const embedded = new Map<number, PDFEmbeddedPage>();
  for (const i of used) {
    const p = srcPages[i]!;
    const b = p.getCropBox();
    embedded.set(i, await out.embedPage(p, { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height }));
  }
  for (const s of sheets) {
    const page = out.addPage([s.width, s.height]);
    for (const c of s.cells) if (c.index !== null) drawFitted(page, embedded.get(c.index)!, rotationOf(srcPages[c.index]!), c);
  }
  // pdf-lib embeds pages lazily at save time; do it now, before savePdf's clean-up runs.
  await out.flush();
  return out;
}

export function nUpSheets(n: number, per: NUp, size: [number, number], landscape: boolean, gap = 12): Sheet[] {
  let [cols, rows] = N_UP[per] as readonly [number, number];
  let [W, H] = size;
  // 2 and 6 per sheet sit best side by side on a landscape sheet; the user can override.
  if (landscape) [W, H] = [Math.max(W, H), Math.min(W, H)];
  else [W, H] = [Math.min(W, H), Math.max(W, H)];
  if ((W > H) !== (cols >= rows)) [cols, rows] = [rows, cols];
  const cw = (W - gap * (cols + 1)) / cols, ch = (H - gap * (rows + 1)) / rows;
  const sheets: Sheet[] = [];
  for (let start = 0; start < n; start += per) {
    const cells: Cell[] = [];
    for (let k = 0; k < per && start + k < n; k++) {
      const col = k % cols, row = Math.floor(k / cols);
      cells.push({ index: start + k, x: gap + col * (cw + gap), y: H - gap - (row + 1) * ch - row * gap, w: cw, h: ch });
    }
    sheets.push({ width: W, height: H, cells });
  }
  return sheets;
}

export function bookletSheets(n: number, size: [number, number]): Sheet[] {
  const W = Math.max(...size), H = Math.min(...size);
  return bookletOrder(n).map(([l, r]) => ({ width: W, height: H, cells: [{ index: l!, x: 0, y: 0, w: W / 2, h: H }, { index: r!, x: W / 2, y: 0, w: W / 2, h: H }] }));
}

/** Every page scaled onto a fixed paper size (orientation follows each page), with an optional margin. */
export function resizeSheets(src: PDFDocument, size: [number, number] | null, margin: number): Sheet[] {
  return src.getPages().map((p, i) => {
    const [vw, vh] = shownSize(p);
    let W: number, H: number;
    if (size) { const [a, b] = [Math.min(...size), Math.max(...size)]; [W, H] = vw > vh ? [b, a] : [a, b]; }
    else [W, H] = [vw + 2 * margin, vh + 2 * margin];
    return { width: W, height: H, cells: [{ index: i, x: margin, y: margin, w: W - 2 * margin, h: H - 2 * margin }] };
  });
}

// ---------------------------------------------------------------------------------------------
// Cropping

export interface Margins { top: number; right: number; bottom: number; left: number }

/** Crops pages by margins given as the page is displayed (points). */
export function cropPages(doc: PDFDocument, m: Margins, indices?: Set<number>) {
  doc.getPages().forEach((p, i) => {
    if (indices?.size && !indices.has(i)) return;
    const b = p.getCropBox();
    const r = rotationOf(p);
    // Displayed edges → unrotated edges.
    const u = r === 90 ? { left: m.top, top: m.right, right: m.bottom, bottom: m.left }
      : r === 180 ? { left: m.right, right: m.left, top: m.bottom, bottom: m.top }
      : r === 270 ? { left: m.bottom, bottom: m.right, right: m.top, top: m.left }
      : m;
    const w = b.width - u.left - u.right, h = b.height - u.top - u.bottom;
    if (w < 36 || h < 36) throw new PdfError("damaged", "Those margins leave less than half an inch of page {page}.", { page: i + 1 });
    p.setCropBox(b.x + u.left, b.y + u.bottom, w, h);
    p.setTrimBox(b.x + u.left, b.y + u.bottom, w, h);
  });
}

// ---------------------------------------------------------------------------------------------
// Inspection

export interface FontInfo { name: string; type: string; embedded: boolean; subset: boolean; pages: number[] }
export interface Attachment { name: string; size: number; description: string; bytes: () => Uint8Array }
export interface PageInfo { width: number; height: number; rotation: number; paper: string }
export interface SizeBreakdown { images: number; fonts: number; content: number; attachments: number; metadata: number; other: number; imageCount: number }
export interface PdfReport {
  version: string; pages: PageInfo[]; fonts: FontInfo[]; attachments: Attachment[]; tagged: boolean; linearized: boolean;
  hasForms: boolean; annotations: Record<string, number>; colorSpaces: Record<string, number>; size: SizeBreakdown; fileSize: number;
}

const nameOf = (o: PDFObject | undefined) => (o instanceof PDFName ? o.decodeText() : "");
const textOf = (o: PDFObject | undefined) => (o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : "");

// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
function lookup<T extends PDFObject>(doc: PDFDocument, o: PDFObject | undefined, type: Function & { prototype: T }): T | undefined {
  const v = o instanceof PDFRef ? doc.context.lookup(o) : o;
  return v instanceof type ? (v as T) : undefined;
}

function colourSpaceName(doc: PDFDocument, cs: PDFObject | undefined): string {
  const v = cs instanceof PDFRef ? doc.context.lookup(cs) : cs;
  if (v instanceof PDFName) return v.decodeText().replace(/^Device/, "");
  if (v instanceof PDFArray) {
    const kind = nameOf(v.get(0));
    if (kind === "ICCBased") {
      const s = lookup(doc, v.get(1), PDFStream);
      const n = s?.dict.get(PDFName.of("N"));
      const comps = n instanceof PDFNumber ? n.asNumber() : 0;
      return comps === 4 ? "CMYK (ICC)" : comps === 1 ? "Gray (ICC)" : "RGB (ICC)";
    }
    return kind || "Unknown";
  }
  return "Unknown";
}

function nameTreeEntries(doc: PDFDocument, node: PDFDict | undefined, out: [string, PDFObject][], depth = 0) {
  if (!node || depth > 20) return;
  const names = lookup(doc, node.get(PDFName.of("Names")), PDFArray);
  if (names) for (let i = 0; i + 1 < names.size(); i += 2) out.push([textOf(names.get(i)) || nameOf(names.get(i)), names.get(i + 1)]);
  const kids = lookup(doc, node.get(PDFName.of("Kids")), PDFArray);
  if (kids) for (let i = 0; i < kids.size(); i++) nameTreeEntries(doc, lookup(doc, kids.get(i), PDFDict), out, depth + 1);
}

function streamBytes(s: PDFStream): Uint8Array {
  if (s instanceof PDFRawStream) {
    try { return decodePDFRawStream(s).decode(); } catch { return s.getContents(); }
  }
  return s.getContents();
}

export function attachmentsOf(doc: PDFDocument): Attachment[] {
  const names = lookup(doc, doc.catalog.get(PDFName.of("Names")), PDFDict);
  const tree = lookup(doc, names?.get(PDFName.of("EmbeddedFiles")), PDFDict);
  const entries: [string, PDFObject][] = [];
  nameTreeEntries(doc, tree, entries);
  const out: Attachment[] = [];
  for (const [key, val] of entries) {
    const spec = lookup(doc, val, PDFDict);
    const ef = lookup(doc, spec?.get(PDFName.of("EF")), PDFDict);
    const file = ef ? (doc.context.lookup(ef.get(PDFName.of("F")) ?? ef.get(PDFName.of("UF")) ?? PDFName.of("x")) as PDFObject | undefined) : undefined;
    if (!(file instanceof PDFStream)) continue;
    const name = textOf(spec?.get(PDFName.of("UF"))) || textOf(spec?.get(PDFName.of("F"))) || key || "attachment";
    const params = lookup(doc, file.dict.get(PDFName.of("Params")), PDFDict);
    const sz = params?.get(PDFName.of("Size"));
    out.push({ name: name.replace(/[\\/]/g, "_").slice(0, 200), size: sz instanceof PDFNumber ? sz.asNumber() : file.getContentsSize(), description: textOf(spec?.get(PDFName.of("Desc"))), bytes: () => streamBytes(file) });
  }
  return out;
}

export function inspectPdf(doc: PDFDocument, bytes: Uint8Array): PdfReport {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  const headerVersion = /%PDF-(\d\.\d)/.exec(head)?.[1] ?? "unknown";
  const catVersion = nameOf(doc.catalog.get(PDFName.of("Version")));
  const version = catVersion && catVersion > headerVersion ? catVersion : headerVersion;
  const pages = doc.getPages().map((p) => { const [w, h] = shownSize(p); return { width: w, height: h, rotation: rotationOf(p), paper: paperName(w, h) }; });

  // Fonts and colour spaces, page by page (including nested form XObjects).
  const fonts = new Map<string, FontInfo>();
  const colorSpaces: Record<string, number> = {};
  const annotations: Record<string, number> = {};
  const seenImages = new Set<string>();
  const visitResources = (res: PDFDict | undefined, pageNo: number, depth: number) => {
    if (!res || depth > 8) return;
    const fdict = lookup(doc, res.get(PDFName.of("Font")), PDFDict);
    if (fdict) for (const [, ref] of fdict.entries()) {
      const f = lookup(doc, ref, PDFDict);
      if (!f) continue;
      const key = ref instanceof PDFRef ? ref.toString() : nameOf(f.get(PDFName.of("BaseFont")));
      let info = fonts.get(key);
      if (!info) {
        const base = nameOf(f.get(PDFName.of("BaseFont"))) || "(unnamed)";
        const type = nameOf(f.get(PDFName.of("Subtype")));
        let desc = lookup(doc, f.get(PDFName.of("FontDescriptor")), PDFDict);
        if (type === "Type0") {
          const desc0 = lookup(doc, lookup(doc, f.get(PDFName.of("DescendantFonts")), PDFArray)?.get(0), PDFDict);
          desc = lookup(doc, desc0?.get(PDFName.of("FontDescriptor")), PDFDict);
        }
        const embedded = type === "Type3" || !!desc && ["FontFile", "FontFile2", "FontFile3"].some((k) => desc!.has(PDFName.of(k)));
        info = { name: base.replace(/^[A-Z]{6}\+/, ""), type, embedded, subset: /^[A-Z]{6}\+/.test(base), pages: [] };
        fonts.set(key, info);
      }
      if (!info.pages.includes(pageNo)) info.pages.push(pageNo);
    }
    const xo = lookup(doc, res.get(PDFName.of("XObject")), PDFDict);
    if (xo) for (const [, ref] of xo.entries()) {
      const s = ref instanceof PDFRef ? doc.context.lookup(ref) : ref;
      if (!(s instanceof PDFStream)) continue;
      const sub = nameOf(s.dict.get(PDFName.of("Subtype")));
      if (sub === "Image") {
        const k = ref instanceof PDFRef ? ref.toString() : String(Math.random());
        if (seenImages.has(k)) continue;
        seenImages.add(k);
        const mask = s.dict.get(PDFName.of("ImageMask"));
        const cs = mask ? "Stencil mask" : colourSpaceName(doc, s.dict.get(PDFName.of("ColorSpace")));
        colorSpaces[cs] = (colorSpaces[cs] ?? 0) + 1;
      } else if (sub === "Form") visitResources(lookup(doc, s.dict.get(PDFName.of("Resources")), PDFDict), pageNo, depth + 1);
    }
  };
  doc.getPages().forEach((p, i) => {
    visitResources(p.node.Resources(), i + 1, 0);
    const annots = p.node.Annots();
    if (annots) for (let k = 0; k < annots.size(); k++) {
      const a = lookup(doc, annots.get(k), PDFDict);
      const t = nameOf(a?.get(PDFName.of("Subtype"))) || "Unknown";
      annotations[t] = (annotations[t] ?? 0) + 1;
    }
  });

  // Collect actual page references. ICC profiles, CMaps and unreferenced streams
  // must not count as page content. A shared stream only consumes its bytes once.
  const pageStreams = new Set<PDFObject>();
  for (const page of doc.getPages()) {
    const contents = page.node.Contents();
    if (contents instanceof PDFArray) {
      for (let i = 0; i < contents.size(); i++) {
        const part = doc.context.lookup(contents.get(i));
        if (part) pageStreams.add(part);
      }
    } else if (contents) pageStreams.add(contents);
  }
  const fontFiles = new Set<string>();
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (o instanceof PDFDict && nameOf(o.get(PDFName.of("Type"))) === "FontDescriptor") {
      for (const k of ["FontFile", "FontFile2", "FontFile3"]) { const r = o.get(PDFName.of(k)); if (r instanceof PDFRef) fontFiles.add(r.toString()); }
    }
  }
  const size: SizeBreakdown = { images: 0, fonts: 0, content: 0, attachments: 0, metadata: 0, other: 0, imageCount: 0 };
  for (const [ref, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFStream)) continue;
    const n = o.getContentsSize();
    const sub = nameOf(o.dict.get(PDFName.of("Subtype"))), type = nameOf(o.dict.get(PDFName.of("Type")));
    if (sub === "Image") { size.images += n; size.imageCount++; }
    else if (fontFiles.has(ref.toString())) size.fonts += n;
    else if (type === "EmbeddedFile") size.attachments += n;
    else if (type === "Metadata" || sub === "XML") size.metadata += n;
    else if (pageStreams.has(o) || sub === "Form") size.content += n;
  }
  size.other = Math.max(0, bytes.length - size.images - size.fonts - size.content - size.attachments - size.metadata);

  let hasForms = false;
  try { hasForms = doc.getForm().getFields().length > 0; } catch { /* no form */ }
  const mark = lookup(doc, doc.catalog.get(PDFName.of("MarkInfo")), PDFDict);
  return {
    version, pages, fonts: [...fonts.values()].sort((a, b) => a.name.localeCompare(b.name)), attachments: attachmentsOf(doc),
    tagged: String(mark?.get(PDFName.of("Marked"))) === "true" || doc.catalog.has(PDFName.of("StructTreeRoot")),
    linearized: /\/Linearized/.test(head), hasForms, annotations, colorSpaces, size, fileSize: bytes.length,
  };
}

// ---------------------------------------------------------------------------------------------
// Embedded images

export type ExtractedImage =
  | { kind: "jpeg" | "jpx"; bytes: Uint8Array; width: number; height: number }
  | { kind: "pixels"; pixels: Uint8Array; channels: 1 | 3; width: number; height: number };

/** Decode only the outer filter. DCT data must stay compressed and byte-identical.
 * Check the size first because each ASCII85 'z' expands to four zero bytes. */
function wrappedJpeg(doc: PDFDocument, encoded: Uint8Array, remaining: number) {
  let count = 0, digits = 0, value = 0;
  for (let i = 0; i < encoded.length; i++) {
    const c = encoded[i]!;
    if (c === 9 || c === 10 || c === 13 || c === 32) continue;
    if (c === 126) { // ~>
      if (encoded[i + 1] !== 62 || digits === 1) return;
      count += Math.max(0, digits - 1);
      if (count < 4 || count > remaining) return;
      const bytes = decodePDFRawStream(doc.context.stream(encoded, { Filter: "ASCII85Decode" })).decode();
      if (bytes.length === count && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
        && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9) return bytes;
      return;
    }
    if (c === 122 && !digits) { count += 4; continue; }
    if (c < 33 || c > 117) return;
    value = 85 * value + c - 33;
    if (++digits === 5) {
      if (value > 0xffffffff) return;
      count += 4;
      digits = value = 0;
    }
  }
}

/**
 * Images stored inside the PDF, as stored: JPEGs (and JPEG 2000) byte for byte, and 8-bit RGB or
 * grey Flate images as pixels. Other encodings (CMYK, indexed colours, CCITT, JBIG2) are counted
 * as skipped rather than guessed at.
 */
export function extractImages(doc: PDFDocument, minSide = 16): { images: ExtractedImage[]; skipped: number } {
  const images: ExtractedImage[] = [];
  let skipped = 0;
  let remaining = MAX_PDF_BYTES;
  // Transparency masks (/SMask) are stored as images too, but they belong to another image.
  const masks = new Set<string>();
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    const m = o instanceof PDFRawStream ? o.dict.get(PDFName.of("SMask")) : undefined;
    if (m instanceof PDFRef) masks.add(m.toString());
  }
  for (const [ref, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || nameOf(o.dict.get(PDFName.of("Subtype"))) !== "Image" || masks.has(ref.toString())) continue;
    const num = (k: string) => { const v = o.dict.get(PDFName.of(k)); return v instanceof PDFNumber ? v.asNumber() : 0; };
    const width = num("Width"), height = num("Height");
    if (width < minSide || height < minSide || o.dict.get(PDFName.of("ImageMask"))) continue;
    const f = o.dict.lookup(PDFName.of("Filter"));
    const filters = f instanceof PDFName ? [f.decodeText()] : f instanceof PDFArray ? f.asArray().map(nameOf) : [];
    const cs = colourSpaceName(doc, o.dict.get(PDFName.of("ColorSpace")));
    try {
      if (filters.length === 1 && filters[0] === "DCTDecode") { images.push({ kind: "jpeg", bytes: o.getContents(), width, height }); continue; }
      if (filters.length === 2 && filters[0] === "ASCII85Decode" && filters[1] === "DCTDecode") {
        const bytes = wrappedJpeg(doc, o.getContents(), remaining);
        if (bytes) { remaining -= bytes.length; images.push({ kind: "jpeg", bytes, width, height }); continue; }
      }
      if (filters.length === 1 && filters[0] === "JPXDecode") { images.push({ kind: "jpx", bytes: o.getContents(), width, height }); continue; }
      const channels = /^(RGB|RGB \(ICC\))$/.test(cs) ? 3 : /^(Gray|Gray \(ICC\))$/.test(cs) ? 1 : 0;
      if (channels && num("BitsPerComponent") === 8 && filters.every((x) => x === "FlateDecode") && !o.dict.get(PDFName.of("DecodeParms"))) {
        const pixels = decodePDFRawStream(o).decode();
        if (pixels.length >= width * height * channels) { images.push({ kind: "pixels", pixels, channels: channels as 1 | 3, width, height }); continue; }
      }
    } catch { /* fall through */ }
    skipped++;
  }
  return { images, skipped };
}
