import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PdfError, type RasterPage } from "../engine";

type PdfJs = typeof import("pdfjs-dist");
let lib: Promise<PdfJs> | null = null;

/** pdf.js, loaded on first use (about 450 KB plus its worker). */
export function pdfjs(): Promise<PdfJs> {
  lib ??= import("pdfjs-dist").then((m) => {
    m.GlobalWorkerOptions.workerSrc = workerUrl;
    return m;
  });
  return lib;
}

const assets = () => `${import.meta.env.BASE_URL.replace(/\/?$/, "/")}pdfjs/`;

/**
 * Opens a PDF for viewing, rendering and reading text. Nothing is fetched from other sites:
 * data files (fonts, character maps, decoders) come from this site. PDF scripts never run.
 */
export async function openForView(bytes: Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  try {
    return await m.getDocument({
      data: bytes.slice(), // pdf.js takes ownership of the buffer
      password,
      cMapUrl: `${assets()}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${assets()}standard_fonts/`,
      wasmUrl: `${assets()}wasm/`,
      iccUrl: `${assets()}iccs/`,
      stopAtErrors: false,
    }).promise;
  } catch (e) {
    const err = e as { name?: string; code?: number; message?: string };
    if (err?.name === "PasswordException") {
      throw err.code === m.PasswordResponses.INCORRECT_PASSWORD
        ? new PdfError("wrong-password", "That password doesn't open this PDF.")
        : new PdfError("needs-password", "This PDF is protected with a password. Enter it to continue.");
    }
    if (err?.name === "InvalidPDFException") throw new PdfError("damaged", "This file isn't a valid PDF, or it is damaged.");
    throw new PdfError("damaged", `This PDF couldn't be read. (${String(err?.message ?? e).slice(0, 120)})`);
  }
}

/** Most pixels a rendered page may have (about 36 megapixels), so a huge page can't exhaust memory. */
export const MAX_RENDER_PIXELS = 36_000_000;

/**
 * Draws page `index` (0-based) onto a new canvas at `dpi` (72 = the PDF's own size), on white.
 * The resolution is lowered if the page would exceed MAX_RENDER_PIXELS.
 */
export async function renderPage(doc: PDFDocumentProxy, index: number, dpi: number): Promise<{ canvas: HTMLCanvasElement; dpi: number }> {
  const page = await doc.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  let scale = dpi / 72;
  const pixels = base.width * base.height * scale * scale;
  if (pixels > MAX_RENDER_PIXELS) scale *= Math.sqrt(MAX_RENDER_PIXELS / pixels);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport, intent: "print" }).promise;
  page.cleanup();
  return { canvas, dpi: scale * 72 };
}

/** The text pdf.js finds on a page (empty for scanned pages and pages that are pictures). */
export async function pageText(doc: PDFDocumentProxy, index: number): Promise<string> {
  const page = await doc.getPage(index + 1);
  const tc = await page.getTextContent();
  return tc.items.map((i) => ("str" in i ? i.str : "")).join(" ").trim();
}

export function canvasToBlob(c: HTMLCanvasElement, type: "image/jpeg" | "image/png", quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new PdfError("damaged", "The browser couldn't encode this page as an image."))), type, quality));
}

/** A box in page points, measured from the top-left of the page as displayed. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Renders a page to a JPEG picture for a "pages as pictures" PDF, with optional solid black
 * boxes painted over it (redaction: what is under a box is gone from the picture).
 */
export async function rasterize(doc: PDFDocumentProxy, index: number, dpi: number, quality: number, boxes: Box[] = []): Promise<RasterPage> {
  const page = await doc.getPage(index + 1);
  const vp = page.getViewport({ scale: 1 });
  const r = await renderPage(doc, index, dpi);
  if (boxes.length) {
    const ctx = r.canvas.getContext("2d")!;
    const k = r.canvas.width / vp.width;
    ctx.fillStyle = "#000000";
    for (const b of boxes) ctx.fillRect(Math.floor(b.x * k) - 1, Math.floor(b.y * k) - 1, Math.ceil(b.width * k) + 2, Math.ceil(b.height * k) + 2);
  }
  const blob = await canvasToBlob(r.canvas, "image/jpeg", quality);
  const out: RasterPage = { bytes: new Uint8Array(await blob.arrayBuffer()), kind: "jpeg", px: [r.canvas.width, r.canvas.height], pt: [vp.width, vp.height] };
  r.canvas.width = r.canvas.height = 0;
  return out;
}

/** Positions of every occurrence of `query` on a page, as boxes (case-insensitive). */
export async function findText(doc: PDFDocumentProxy, index: number, query: string): Promise<Box[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const page = await doc.getPage(index + 1);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const m = await pdfjs();
  const boxes: Box[] = [];
  for (const item of tc.items) {
    if (!("str" in item) || !item.str) continue;
    const text = item.str.toLowerCase();
    // The item's baseline-to-top box in viewport space.
    const t = m.Util.transform(vp.transform, item.transform);
    const fontHeight = Math.hypot(t[2], t[3]);
    const left = t[4], baseline = t[5];
    const width = item.width * vp.scale;
    for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + 1)) {
      // Character positions are estimated in proportion to the string; the box is padded so it
      // covers the match even when glyph widths vary.
      const x0 = left + (width * at) / text.length, x1 = left + (width * (at + q.length)) / text.length;
      const pad = fontHeight * 0.15;
      boxes.push({ x: x0 - pad, y: baseline - fontHeight - pad, width: x1 - x0 + 2 * pad, height: fontHeight * 1.3 + 2 * pad });
    }
  }
  return boxes;
}

/** The text of a page with line breaks where pdf.js reports the end of a line. */
export async function pageLines(doc: PDFDocumentProxy, index: number): Promise<string> {
  const page = await doc.getPage(index + 1);
  const tc = await page.getTextContent();
  let out = "";
  for (const it of tc.items) {
    if (!("str" in it)) continue;
    out += it.str;
    if (it.hasEOL) out += "\n";
  }
  page.cleanup();
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
