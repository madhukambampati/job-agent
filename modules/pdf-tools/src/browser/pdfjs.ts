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

/** Prepare only the reader and its worker on PDF tool visits. Wait for control so
 * the first visit also caches the dynamic import for an offline reload. */
export function prepareOfflineReader() {
  try {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const warm = () => {
      sw.controller?.postMessage({ type: "warm", urls: [new URL(workerUrl, location.href).pathname] });
      void pdfjs().catch(() => { lib = null; });
    };
    if (sw.controller) warm();
    else {
      sw.addEventListener("controllerchange", warm, { once: true });
      return () => sw.removeEventListener("controllerchange", warm);
    }
  } catch { /* Storage may be unavailable in a sandboxed frame. */ }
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
    throw new PdfError("damaged", "This PDF couldn't be read. ({detail})", { detail: String(err?.message ?? e).slice(0, 120) });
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
 * Renders a page as a picture for a "pages as pictures" PDF, with optional solid black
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
  // Redaction stays lossless: JPEG can introduce ringing around solid mask edges.
  const kind = boxes.length ? "png" : "jpeg";
  const blob = await canvasToBlob(r.canvas, kind === "png" ? "image/png" : "image/jpeg", quality);
  const out: RasterPage = { bytes: new Uint8Array(await blob.arrayBuffer()), kind, px: [r.canvas.width, r.canvas.height], pt: [vp.width, vp.height] };
  r.canvas.width = r.canvas.height = 0;
  return out;
}

/** Positions of every occurrence of `query` on a page, as boxes (case-insensitive). */
export async function findText(doc: PDFDocumentProxy, index: number, query: string, wholeItems = false): Promise<Box[]> {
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
      if (wholeItems) {
        // A PDF text run has an exact advance width, but no reliable per-character positions.
        // For redaction cover the whole run, including rotated text, instead of estimating
        // character widths. The larger marked area is shown before the user applies it.
        const advance = Math.hypot(t[0], t[1]);
        if (!(advance > 0 && fontHeight > 0 && width > 0)) throw new PdfError("damaged", "This text's position could not be marked safely. Draw a box over it instead.");
        const style = tc.styles[item.fontName];
        const ascent = Math.max(1, style?.ascent ?? 1), descent = Math.min(-0.3, style?.descent ?? -0.3);
        const corners = [0, width].flatMap((along) => [descent, ascent].map((up) => ({ x: left + along * t[0] / advance + up * t[2], y: baseline + along * t[1] / advance + up * t[3] })));
        const pad = Math.max(2, fontHeight * 0.2);
        const x0 = Math.max(0, Math.min(...corners.map((p) => p.x)) - pad), y0 = Math.max(0, Math.min(...corners.map((p) => p.y)) - pad);
        const x1 = Math.min(vp.width, Math.max(...corners.map((p) => p.x)) + pad), y1 = Math.min(vp.height, Math.max(...corners.map((p) => p.y)) + pad);
        boxes.push({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
        continue;
      }
      // Character positions are estimated in proportion to the string; the box is padded so it
      // covers the match even when glyph widths vary.
      const x0 = left + (width * at) / text.length, x1 = left + (width * (at + q.length)) / text.length;
      const pad = fontHeight * 0.15;
      boxes.push({ x: x0 - pad, y: baseline - fontHeight - pad, width: x1 - x0 + 2 * pad, height: fontHeight * 1.3 + 2 * pad });
    }
  }
  return boxes;
}

/** Re-render the saved PDF and require each marked area's interior to be solid black. */
export async function redactionAreasAreBlack(doc: PDFDocumentProxy, index: number, boxes: Box[]): Promise<boolean> {
  const vp = (await doc.getPage(index + 1)).getViewport({ scale: 1 });
  const { canvas } = await renderPage(doc, index, 150);
  try {
    const kx = canvas.width / vp.width, ky = canvas.height / vp.height;
    for (const b of boxes) {
      const x = Math.max(0, Math.ceil(b.x * kx) + 1), y = Math.max(0, Math.ceil(b.y * ky) + 1);
      const endX = Math.min(canvas.width, Math.floor((b.x + b.width) * kx) - 1), endY = Math.min(canvas.height, Math.floor((b.y + b.height) * ky) - 1);
      if (endX <= x || endY <= y) return false;
      const px = canvas.getContext("2d")!.getImageData(x, y, endX - x, endY - y).data;
      for (let p = 0; p < px.length; p += 4) if (px[p]! > 16 || px[p + 1]! > 16 || px[p + 2]! > 16 || px[p + 3] !== 255) return false;
    }
    return true;
  } finally { canvas.width = canvas.height = 0; }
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
