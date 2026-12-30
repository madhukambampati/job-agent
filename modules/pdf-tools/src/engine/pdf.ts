import {
  concatTransformationMatrix,
  degrees,
  drawObject,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRef,
  PDFStream,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFObject,
  type PDFPage,
} from "@cantoo/pdf-lib";
import { formatMessage, type Vars } from "@platform/i18n";
import { readImageInfo, stripMetadata as stripImageMetadata } from "@platform/image-tools/engine";

export const MAX_PDF_BYTES = 200 * 1024 * 1024;
export const MAX_PAGES = 2000;

export type PdfErrorCode = "not-pdf" | "needs-password" | "wrong-password" | "damaged" | "too-large" | "too-many-pages";

export class PdfError extends Error {
  constructor(public code: PdfErrorCode, readonly source: string, readonly vars?: Vars) {
    super(formatMessage(source, "en", vars));
  }
}

const slash = "/".charCodeAt(0);
const percent = "%".charCodeAt(0);

// Check nearby bytes directly so dense runs of delimiters do not need a
// native search call per byte. Let indexOf skip long stretches of image data.
function nextByte(bytes: Uint8Array, byte: number, from: number): number {
  const end = Math.min(from + 8, bytes.length);
  for (let i = from; i < end; i++) if (bytes[i] === byte) return i;
  return bytes.indexOf(byte, end);
}

/** The caller has already matched the marker's first byte. */
function matchesMarker(bytes: Uint8Array, at: number, marker: string): boolean {
  if (at + marker.length > bytes.length) return false;
  for (let j = 1; j < marker.length; j++) {
    if (bytes[at + j] !== marker.charCodeAt(j)) return false;
  }
  return true;
}

export interface PdfScan {
  isPdf: boolean;
  version: string | null;
  encrypted: boolean;
  /** Has a digital signature field (/ByteRange). Changing the file invalidates the signature. */
  signed: boolean;
  /** The file was edited after it was first saved (more than one %%EOF): older versions may be inside. */
  revisions: number;
  hasJavaScript: boolean;
}

/** A quick look at the raw bytes, before parsing. */
export function scanPdf(b: Uint8Array): PdfScan {
  const head = new TextDecoder("latin1").decode(b.subarray(0, 1024));
  const at = head.indexOf("%PDF-");
  if (at < 0) return { isPdf: false, version: null, encrypted: false, signed: false, revisions: 0, hasJavaScript: false };
  const version = /^%PDF-(\d\.\d)/.exec(head.slice(at))?.[1] ?? null;
  // Group by prefix instead of walking the whole file once for each marker.
  let encrypted = false, signed = false, hasJavaScript = false, revisions = 0;
  for (let i = b.indexOf(slash); i >= 0; i = nextByte(b, slash, i + 1)) {
    switch (b[i + 1]) {
      case "E".charCodeAt(0):
        encrypted ||= matchesMarker(b, i, "/Encrypt");
        break;
      case "B".charCodeAt(0):
        signed ||= matchesMarker(b, i, "/ByteRange");
        break;
      case "J".charCodeAt(0):
        hasJavaScript ||= matchesMarker(b, i, "/JS") || matchesMarker(b, i, "/JavaScript");
        break;
    }
    if (encrypted && signed && hasJavaScript) break;
  }
  for (let i = b.indexOf(percent); i >= 0; i = nextByte(b, percent, i + 1)) {
    if (matchesMarker(b, i, "%%EOF")) revisions++;
  }
  return { isPdf: true, version, encrypted, signed, revisions: Math.max(1, revisions), hasJavaScript };
}

/** Opens a PDF for editing. Throws PdfError with a code the UI can explain. */
export async function openPdf(b: Uint8Array, password?: string): Promise<PDFDocument> {
  if (b.length > MAX_PDF_BYTES) throw new PdfError("too-large", "This PDF is larger than 200 MB, the most these tools handle.");
  const scan = scanPdf(b);
  if (!scan.isPdf) throw new PdfError("not-pdf", "This file is not a PDF.");
  let doc: PDFDocument;
  try {
    // A file with only an owner password (restrictions, no open password) opens with the empty password.
    const load = (pw: string | undefined) => PDFDocument.load(b, { password: pw, updateMetadata: false, ignoreEncryption: false, throwOnInvalidObject: false });
    doc = password === undefined && scan.encrypted ? await load("").catch(() => load(undefined)) : await load(password);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/encrypt|password/i.test(msg)) {
      throw password
        ? new PdfError("wrong-password", "That password doesn't open this PDF.")
        : new PdfError("needs-password", "This PDF is protected with a password. Enter it to continue.");
    }
    throw new PdfError("damaged", "This PDF couldn't be read. It may be damaged. ({detail})", { detail: msg.slice(0, 120) });
  }
  let pages: number;
  try {
    pages = doc.getPageCount();
  } catch {
    pages = 0;
  }
  if (pages === 0) throw new PdfError("damaged", "This PDF couldn't be read: no pages were found. It may be damaged.");
  if (doc.isEncrypted && !doc.context.isDecrypted) {
    throw password ? new PdfError("wrong-password", "That password doesn't open this PDF.") : new PdfError("needs-password", "This PDF is protected with a password. Enter it to continue.");
  }
  if (pages > MAX_PAGES) throw new PdfError("too-many-pages", "This PDF has {count} pages. The limit is {max}.", { count: pages, max: MAX_PAGES });
  return doc;
}

/** A new, empty document that writes no producer or dates of its own. */
export const newPdf = () => PDFDocument.create({ updateMetadata: false });

/**
 * Removes every object not reachable from the document's root. pdf-lib writes all parsed objects,
 * including pages removed from the page tree and objects left over from earlier edits of the
 * file; without this, "removed" content would still be inside the saved PDF.
 */
export function collectGarbage(doc: PDFDocument): number {
  const ctx = doc.context;
  const seen = new Set<string>();
  const stack: PDFObject[] = [];
  const t = ctx.trailerInfo;
  for (const o of [t.Root, t.Info]) if (o) stack.push(o);
  while (stack.length) {
    const o = stack.pop()!;
    if (o instanceof PDFRef) {
      const key = o.toString();
      if (seen.has(key)) continue;
      seen.add(key);
      const target = ctx.lookup(o);
      if (target) stack.push(target);
    } else if (o instanceof PDFDict) {
      for (const [, v] of o.entries()) stack.push(v);
    } else if (o instanceof PDFArray) {
      for (let i = 0; i < o.size(); i++) stack.push(o.get(i));
    } else if (o instanceof PDFStream) {
      stack.push(o.dict);
    }
  }
  let removed = 0;
  for (const [ref] of ctx.enumerateIndirectObjects()) {
    if (!seen.has(ref.toString())) {
      ctx.delete(ref);
      removed++;
    }
  }
  return removed;
}

export interface SaveOptions {
  /** Encrypt with AES-256. */
  password?: { user: string; owner?: string; allowPrinting: boolean; allowCopying: boolean; allowEditing: boolean };
}

/** Saves with garbage collection and object streams (smaller files). */
export async function savePdf(doc: PDFDocument, o: SaveOptions = {}): Promise<Uint8Array> {
  collectGarbage(doc);
  if (o.password) {
    const p = o.password;
    doc.encrypt({
      userPassword: p.user,
      ownerPassword: p.owner || p.user + "\u0000owner",
      permissions: {
        printing: p.allowPrinting ? "highResolution" : false,
        copying: p.allowCopying,
        modifying: p.allowEditing,
        annotating: p.allowEditing,
        fillingForms: true,
        contentAccessibility: true,
        documentAssembly: p.allowEditing,
      },
    });
  }
  return doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
}

// ---------------------------------------------------------------------------------------------
// Pages

export interface PagePick {
  /** 0-based index in the source document. */
  index: number;
  /** Extra clockwise rotation in degrees (multiple of 90). */
  rotate?: number;
}

/**
 * Removes references from the annotations on the pages being copied to pages that are not, so
 * that copying a page doesn't drag another page's content into the new file (a link to page 9
 * would otherwise copy page 9 along with it, invisibly).
 */
function pruneCrossPageRefs(src: PDFDocument, keep: Set<number>) {
  const pageRefs = src.getPages().map((p) => p.ref.toString());
  const dropped = new Set(pageRefs.filter((_, i) => !keep.has(i)));
  const pointsToDropped = (o: PDFObject | undefined): boolean => {
    if (!o) return false;
    if (o instanceof PDFRef) return dropped.has(o.toString());
    if (o instanceof PDFArray) return o.size() > 0 && pointsToDropped(o.get(0));
    return false;
  };
  for (const i of keep) {
    const page = src.getPage(i);
    const annots = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
    if (!annots) continue;
    for (let k = 0; k < annots.size(); k++) {
      const a = annots.lookupMaybe(k, PDFDict);
      if (!a) continue;
      a.delete(PDFName.of("P"));
      if (pointsToDropped(a.get(PDFName.of("Dest")))) a.delete(PDFName.of("Dest"));
      const action = a.lookupMaybe(PDFName.of("A"), PDFDict);
      if (action && pointsToDropped(action.get(PDFName.of("D")))) a.delete(PDFName.of("A"));
      // Popups and replies point at other annotations, which may live on dropped pages.
      a.delete(PDFName.of("Popup"));
      a.delete(PDFName.of("IRT"));
    }
  }
}

/** A new document with the chosen pages, in the given order, rotated as asked. */
export async function pickPages(src: PDFDocument, picks: PagePick[], target?: PDFDocument): Promise<PDFDocument> {
  const out = target ?? (await newPdf());
  pruneCrossPageRefs(src, new Set(picks.map((p) => p.index)));
  const copied = await out.copyPages(src, picks.map((p) => p.index));
  copied.forEach((page, i) => {
    const extra = picks[i]!.rotate ?? 0;
    if (extra) page.setRotation(degrees((((page.getRotation().angle + extra) % 360) + 360) % 360));
    out.addPage(page);
  });
  return out;
}

export async function mergePdfs(docs: PDFDocument[]): Promise<PDFDocument> {
  const out = await newPdf();
  for (const d of docs) await pickPages(d, d.getPageIndices().map((index) => ({ index })), out);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Page numbers

export type NumberPosition = "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";

export interface PageNumberOptions {
  position: NumberPosition;
  /** "{n}", "Page {n}", "Page {n} of {total}", "{n} / {total}". */
  format: string;
  /** Number given to the first numbered page. */
  start: number;
  /** Pages (0-based) to leave unnumbered, e.g. a cover. They still count unless `countSkipped` is false. */
  skip: Set<number>;
  countSkipped: boolean;
  fontSize: number;
  /** Distance from the page edge, in points. */
  margin: number;
}

export function pageLabel(format: string, n: number, total: number): string {
  return format.replaceAll("{n}", String(n)).replaceAll("{total}", String(total));
}

/** Draws page numbers. Positions are relative to the page as displayed, whatever its rotation. */
export async function addPageNumbers(doc: PDFDocument, o: PageNumberOptions): Promise<void> {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const numbered = pages.map((_, i) => !o.skip.has(i));
  const total = (o.countSkipped ? pages.length : numbered.filter(Boolean).length) + o.start - 1;
  let n = o.start;
  pages.forEach((page, i) => {
    if (!numbered[i]) {
      if (o.countSkipped) n++;
      return;
    }
    drawLabel(page, font, pageLabel(o.format, n, total), o);
    n++;
  });
}

function drawLabel(page: PDFPage, font: PDFFont, text: string, o: PageNumberOptions) {
  const box = page.getCropBox();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  // Size of the page as the reader sees it.
  const [vw, vh] = rot === 90 || rot === 270 ? [box.height, box.width] : [box.width, box.height];
  const w = font.widthOfTextAtSize(text, o.fontSize);
  const [vert, horiz] = o.position.split("-") as ["top" | "bottom", "left" | "center" | "right"];
  const vx = horiz === "left" ? o.margin : horiz === "right" ? vw - o.margin - w : (vw - w) / 2;
  const vy = vert === "bottom" ? o.margin : vh - o.margin - o.fontSize;
  // Map the viewed point to unrotated page space, and turn the text with the page.
  let x: number, y: number;
  if (rot === 90) [x, y] = [vy, vw - vx];
  else if (rot === 180) [x, y] = [vw - vx, vh - vy];
  else if (rot === 270) [x, y] = [vh - vy, vx];
  else [x, y] = [vx, vy];
  page.drawText(text, { x: box.x + x, y: box.y + y, size: o.fontSize, font, color: rgb(0.1, 0.1, 0.1), rotate: degrees(rot) });
}

// ---------------------------------------------------------------------------------------------
// Metadata

export interface PdfMetadata {
  info: Record<string, string>;
  hasXmp: boolean;
  pageCount: number;
  attachments: number;
  hasForms: boolean;
}

const INFO_KEYS = ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate", "Trapped"];

function decodeText(o: PDFObject | undefined): string | null {
  if (!o) return null;
  const v = o as unknown as { decodeText?: () => string; asString?: () => string; toString(): string };
  try {
    return v.decodeText ? v.decodeText() : v.asString ? v.asString() : v.toString();
  } catch {
    return o.toString();
  }
}

/** Turns "D:20240102030405+05'30'" into "2024-01-02 03:04:05 +05:30". */
export function pdfDate(s: string): string {
  const m = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Zz+-])?(\d{2})?'?(\d{2})?/.exec(s);
  if (!m) return s;
  const [, y, mo = "01", d = "01", h = "00", mi = "00", se = "00", z, zh, zm] = m;
  const zone = !z ? "" : z.toUpperCase() === "Z" ? " UTC" : ` ${z}${zh ?? "00"}:${zm ?? "00"}`;
  return `${y}-${mo}-${d} ${h}:${mi}:${se}${zone}`;
}

export function readMetadata(doc: PDFDocument): PdfMetadata {
  const info: Record<string, string> = {};
  const infoDict = doc.context.lookupMaybe(doc.context.trailerInfo.Info, PDFDict);
  if (infoDict) {
    for (const [k, v] of infoDict.entries()) {
      const key = k.decodeText();
      const text = decodeText(doc.context.lookup(v) ?? v);
      if (text && text.trim()) info[key] = /Date$/.test(key) ? pdfDate(text) : text;
    }
  }
  const names = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
  const files = names?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict)?.lookupMaybe(PDFName.of("Names"), PDFArray);
  return {
    info,
    hasXmp: doc.catalog.has(PDFName.of("Metadata")),
    pageCount: doc.getPageCount(),
    attachments: files ? Math.floor(files.size() / 2) : 0,
    hasForms: doc.catalog.has(PDFName.of("AcroForm")),
  };
}

/**
 * Removes document information (title, author, software, dates), XMP metadata streams on the
 * document and its pages, and private application data (PieceInfo). Returns what was removed.
 */
export function stripMetadata(doc: PDFDocument): string[] {
  const removed: string[] = [];
  const ctx = doc.context;
  const infoDict = ctx.lookupMaybe(ctx.trailerInfo.Info, PDFDict);
  if (infoDict) {
    for (const [k] of infoDict.entries()) {
      const key = k.decodeText();
      removed.push(INFO_KEYS.includes(key) ? key : `${key} (custom)`);
    }
  }
  // An empty Info dictionary, not none: some viewers expect one.
  ctx.trailerInfo.Info = ctx.register(ctx.obj({}));
  const drop = (dict: PDFDict, key: string, label: string) => {
    if (dict.has(PDFName.of(key))) {
      dict.delete(PDFName.of(key));
      if (!removed.includes(label)) removed.push(label);
    }
  };
  drop(doc.catalog, "Metadata", "XMP metadata");
  drop(doc.catalog, "PieceInfo", "Application data (PieceInfo)");
  for (const page of doc.getPages()) {
    drop(page.node, "Metadata", "Page XMP metadata");
    drop(page.node, "PieceInfo", "Application data (PieceInfo)");
  }
  return removed;
}

// ---------------------------------------------------------------------------------------------
// Images to PDF

export interface PdfImage {
  bytes: Uint8Array;
  kind: "jpeg" | "png";
  /** Stored pixel size. */
  width: number;
  height: number;
  /** EXIF orientation 1–8 (JPEG). Applied without re-encoding. */
  orientation?: number;
  /** For "image size" pages: pixels per inch. Defaults to 96. */
  dpi?: number;
}

export type PageSizeName = "fit" | "a4" | "letter" | "legal";
export const PAGE_SIZES: Record<Exclude<PageSizeName, "fit">, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008] };

export interface ImagesToPdfOptions {
  pageSize: PageSizeName;
  orientation: "auto" | "portrait" | "landscape";
  /** Margin in points (on fixed page sizes). */
  margin: number;
}

/** The matrix that draws the stored image so it appears upright in a w × h box at x, y. */
export function orientationMatrix(o: number, x: number, y: number, w: number, h: number): [number, number, number, number, number, number] {
  switch (o) {
    case 2: return [-w, 0, 0, h, x + w, y];
    case 3: return [-w, 0, 0, -h, x + w, y + h];
    case 4: return [w, 0, 0, -h, x, y + h];
    case 5: return [0, -h, -w, 0, x + w, y + h];
    case 6: return [0, -h, w, 0, x, y + h];
    case 7: return [0, h, w, 0, x, y];
    case 8: return [0, h, -w, 0, x + w, y];
    default: return [w, 0, 0, h, x, y];
  }
}

const unsafePhoto = () => new Error("Could not verify that photo details were removed. Try another copy of the image.");

/** The page transform handles orientation. Never embed the original JPEG, even on cleanup failure. */
function pdfJpeg(bytes: Uint8Array): Uint8Array {
  const clean = stripImageMetadata(bytes, { keepOrientation: false, keepColorProfile: false });
  const info = clean && readImageInfo(clean.bytes);
  if (!clean || !info || info.kind !== "jpeg" || info.metadata.length) throw unsafePhoto();
  return clean.bytes;
}

export async function imagesToPdf(images: PdfImage[], o: ImagesToPdfOptions): Promise<PDFDocument> {
  const doc = await newPdf();
  for (const img of images) {
    // PNG embedding extracts pixels. JPEG embedding stores the supplied stream verbatim.
    const embedded = img.kind === "jpeg" ? await doc.embedJpg(pdfJpeg(img.bytes)) : await doc.embedPng(img.bytes);
    const turned = (img.orientation ?? 1) >= 5;
    const [iw, ih] = turned ? [img.height, img.width] : [img.width, img.height];
    let pw: number, ph: number, w: number, h: number;
    if (o.pageSize === "fit") {
      const scale = 72 / (img.dpi && img.dpi > 0 ? img.dpi : 96);
      [pw, ph] = [iw * scale, ih * scale];
      [w, h] = [pw, ph];
    } else {
      let [a, b] = PAGE_SIZES[o.pageSize];
      const landscape = o.orientation === "landscape" || (o.orientation === "auto" && iw > ih);
      if (landscape) [a, b] = [b, a];
      [pw, ph] = [a, b];
      const s = Math.min((pw - 2 * o.margin) / iw, (ph - 2 * o.margin) / ih);
      [w, h] = [iw * s, ih * s];
    }
    const page = doc.addPage([pw, ph]);
    const name = page.node.newXObject("Image", embedded.ref);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...orientationMatrix(img.orientation ?? 1, (pw - w) / 2, (ph - h) / 2, w, h)), drawObject(name), popGraphicsState());
  }
  return doc;
}

/** Reopen the saved PDF and check the actual embedded JPEG streams before offering it. */
export async function saveImagePdf(images: PdfImage[], options: ImagesToPdfOptions): Promise<Uint8Array> {
  const bytes = await savePdf(await imagesToPdf(images, options));
  const saved = await openPdf(bytes);
  if (saved.getPageCount() !== images.length) throw new Error("The saved PDF is missing pages.");
  let remaining = images.filter((img) => img.kind === "jpeg").length;
  for (const [, obj] of saved.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFStream) || obj.dict.get(PDFName.of("Filter")) !== PDFName.of("DCTDecode")) continue;
    const info = readImageInfo(obj.getContents());
    if (!info || info.kind !== "jpeg" || info.metadata.length) throw unsafePhoto();
    remaining--;
  }
  if (remaining !== 0) throw unsafePhoto();
  return bytes;
}

// ---------------------------------------------------------------------------------------------
// Text to PDF

export interface TextToPdfOptions {
  font: "helvetica" | "courier" | "times";
  fontSize: number;
  pageSize: Exclude<PageSizeName, "fit">;
  margin: number;
}

const FONTS = { helvetica: StandardFonts.Helvetica, courier: StandardFonts.Courier, times: StandardFonts.TimesRoman } as const;

/** Characters the built-in PDF fonts can't draw (they cover Western European text only). */
export function unsupportedChars(font: PDFFont, text: string): string[] {
  const bad = new Set<string>();
  const chars = font.getCharacterSet();
  for (const ch of text.replace(/[\r\n\t\f]/g, "")) {
    if (!chars.includes(ch.codePointAt(0)!)) bad.add(ch);
    if (bad.size >= 12) break;
  }
  return [...bad];
}

/** Wraps a paragraph to `maxWidth`, breaking long words when they don't fit on a line. */
export function wrapLine(line: string, maxWidth: number, width: (s: string) => number): string[] {
  if (line === "") return [""];
  const out: string[] = [];
  let cur = "";
  for (const word of line.split(/(?<=\s)/)) {
    if (width(cur + word) <= maxWidth) {
      cur = cur ? cur + word : word.trimStart();
      continue;
    }
    if (cur) out.push(cur.trimEnd());
    cur = "";
    let w = word;
    while (width(w) > maxWidth) {
      let k = w.length - 1;
      while (k > 1 && width(w.slice(0, k)) > maxWidth) k--;
      out.push(w.slice(0, k));
      w = w.slice(k);
    }
    cur = w.trimStart();
  }
  out.push(cur.trimEnd());
  return out;
}

export async function textToPdf(text: string, o: TextToPdfOptions): Promise<PDFDocument> {
  const doc = await newPdf();
  const font = await doc.embedFont(FONTS[o.font]);
  const bad = unsupportedChars(font, text);
  if (bad.length) throw new PdfError("damaged", "These characters can't be written with the built-in PDF fonts: {characters}. For other scripts, open the text in the browser and print it to PDF instead.", { characters: bad.join(" ") });
  const [pw, ph] = PAGE_SIZES[o.pageSize];
  const lineHeight = o.fontSize * 1.35;
  const maxWidth = pw - 2 * o.margin;
  const width = (s: string) => font.widthOfTextAtSize(s, o.fontSize);
  let page = doc.addPage([pw, ph]);
  let y = ph - o.margin - o.fontSize;
  const blocks = text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\f");
  blocks.forEach((block, bi) => {
    if (bi > 0) {
      page = doc.addPage([pw, ph]);
      y = ph - o.margin - o.fontSize;
    }
    for (const para of block.split("\n")) {
      for (const line of wrapLine(para, maxWidth, width)) {
        if (y < o.margin) {
          page = doc.addPage([pw, ph]);
          y = ph - o.margin - o.fontSize;
        }
        if (line) page.drawText(line, { x: o.margin, y, size: o.fontSize, font, color: rgb(0, 0, 0) });
        y -= lineHeight;
      }
    }
  });
  return doc;
}

// ---------------------------------------------------------------------------------------------
// Pages as pictures (strong compression, redaction)

export interface RasterPage {
  /** JPEG (or PNG) of the page as displayed. */
  bytes: Uint8Array;
  kind: "jpeg" | "png";
  /** Pixel size of the picture. */
  px: [number, number];
  /** Size of the displayed page in points. */
  pt: [number, number];
}

/** Adds a page that is just a picture of the original page, at the original page's size. */
export async function addRasterPage(doc: PDFDocument, r: RasterPage): Promise<void> {
  const img = r.kind === "jpeg" ? await doc.embedJpg(r.bytes) : await doc.embedPng(r.bytes);
  const page = doc.addPage(r.pt);
  page.drawImage(img, { x: 0, y: 0, width: r.pt[0], height: r.pt[1] });
}

/** Rough size of a PDF made of these pictures: their bytes plus about 600 bytes of structure per page. */
export const estimateRasterPdfSize = (sizes: number[]) => sizes.reduce((a, b) => a + b, 0) + 600 * sizes.length + 1000;
