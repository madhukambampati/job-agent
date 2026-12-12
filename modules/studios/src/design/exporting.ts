/** Turning designs into files, in the browser. */
import { makeZip } from "@platform/image-tools/ui";
import { canvas, canvasBlob, ctx2d, loadImageEl, measureText, type ExportFormat } from "../browser";
import { pageToSvg, type Doc } from "./model";

export type DesignFormat = ExportFormat | "svg" | "pdf";

export const FORMATS: { id: DesignFormat; label: string }[] = [
  { id: "png", label: "PNG (sharp, supports transparency)" },
  { id: "jpeg", label: "JPG (smaller, no transparency)" },
  { id: "webp", label: "WebP" },
  { id: "svg", label: "SVG (vector)" },
  { id: "pdf", label: "PDF (pages as pictures)" },
];

/** The page's SVG, optionally without its background (for transparent PNG/WebP). */
export function svgFor(doc: Doc, page: number, transparent = false): string {
  const svg = pageToSvg(doc, page, measureText);
  return transparent ? svg.replace(/\n {2}<rect width="100%" height="100%" fill="[^"]*"\/>/, "") : svg;
}

/** Draws one page onto a canvas at `scale` (2 = twice the pixels). */
export async function renderPage(doc: Doc, page: number, scale: number, transparent: boolean): Promise<HTMLCanvasElement> {
  const w = Math.round(doc.width * scale), h = Math.round(doc.height * scale);
  if (w * h > 64_000_000) throw new Error("That export would be over 64 megapixels. Choose a smaller scale.");
  const url = URL.createObjectURL(new Blob([svgFor(doc, page, transparent)], { type: "image/svg+xml" }));
  try {
    const img = await loadImageEl(url);
    const c = canvas(w, h);
    const x = ctx2d(c);
    if (!transparent) {
      x.fillStyle = doc.pages[page].background;
      x.fillRect(0, 0, w, h);
    }
    x.drawImage(img, 0, 0, w, h);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const safe = (s: string) => s.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().replace(/\s+/g, "-") || "design";

/** Builds the export: one file, or a ZIP when several pages go to an image format. */
export async function exportDesign(doc: Doc, pages: number[], format: DesignFormat, scale: number, transparent: boolean): Promise<{ name: string; blob: Blob }> {
  const base = safe(doc.title);
  if (format === "pdf") {
    const { newPdf, openPdf, savePdf } = await import("@platform/pdf-tools/engine");
    const pdf = await newPdf();
    pdf.setTitle(doc.title);
    pdf.setProducer("Design Studio (in the browser)");
    for (const p of pages) {
      const c = await renderPage(doc, p, scale, false);
      const png = await pdf.embedPng(new Uint8Array(await (await canvasBlob(c, "png")).arrayBuffer()));
      c.width = c.height = 0;
      // 96 px per inch on screen → 72 points per inch.
      const pg = pdf.addPage([doc.width * 0.75, doc.height * 0.75]);
      pg.drawImage(png, { x: 0, y: 0, width: doc.width * 0.75, height: doc.height * 0.75 });
    }
    const bytes = await savePdf(pdf);
    const check = await openPdf(bytes);
    if (check.getPageCount() !== pages.length || check.getPages().some(page => page.getWidth() !== doc.width * 0.75 || page.getHeight() !== doc.height * 0.75)) {
      throw new Error("The PDF could not be verified. Try a smaller size or download images.");
    }
    return { name: `${base}.pdf`, blob: new Blob([bytes as BlobPart], { type: "application/pdf" }) };
  }
  const files: { name: string; blob: Blob }[] = [];
  for (const p of pages) {
    const suffix = pages.length > 1 || doc.pages.length > 1 ? `-page-${p + 1}` : "";
    if (format === "svg") files.push({ name: `${base}${suffix}.svg`, blob: new Blob([svgFor(doc, p, transparent)], { type: "image/svg+xml" }) });
    else {
      const c = await renderPage(doc, p, scale, transparent && format !== "jpeg");
      files.push({ name: `${base}${suffix}.${format === "jpeg" ? "jpg" : format}`, blob: await canvasBlob(c, format, 0.92) });
    }
  }
  if (files.length === 1) return files[0];
  return { name: `${base}-pages.zip`, blob: await makeZip(files) };
}
