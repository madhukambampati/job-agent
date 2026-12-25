import { zip } from "fflate";

export const MM = 300 / 25.4;
export async function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, type: "image/png" | "image/jpeg"): Promise<Uint8Array> {
  const canvas = document.createElement("canvas"); canvas.width = Math.round(w); canvas.height = Math.round(h);
  try {
    const c = canvas.getContext("2d");
    if (!c) throw new Error("Your browser could not draw this. Close other tabs and try again.");
    draw(c);
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, type, 0.93));
    if (!blob) throw new Error("Your browser could not draw this. Close other tabs and try again.");
    return new Uint8Array(await blob.arrayBuffer());
  } finally { canvas.width = canvas.height = 0; }
}
/** One picture to a page, or many small ones on A4 with room to cut. Sizes in millimetres. */
export async function pictureSheets(pictures: Uint8Array[], w: number, h: number, sheet: boolean, title: string): Promise<Blob> {
  const { newPdf, savePdf } = await import("@platform/pdf-tools/engine");
  const pt = 72 / 25.4, doc = await newPdf(); doc.setTitle(title);
  const gap = 4, cols = sheet ? Math.floor((200 + gap) / (w + gap)) : 1, rows = sheet ? Math.floor((287 + gap) / (h + gap)) : 1;
  const x0 = sheet ? (210 - cols * w - (cols - 1) * gap) / 2 : 0, y0 = sheet ? (297 - rows * h - (rows - 1) * gap) / 2 : 0;
  const { rgb } = await import("@cantoo/pdf-lib");
  let page = doc.getPages()[0];
  for (const [i, b] of pictures.entries()) {
    const at = i % (cols * rows);
    if (!at || !page) page = doc.addPage(sheet ? [210 * pt, 297 * pt] : [w * pt, h * pt]);
    const image = b[0] === 0xff ? await doc.embedJpg(b) : await doc.embedPng(b);
    const x = x0 + (at % cols) * (w + gap), y = (sheet ? 297 : h) - y0 - Math.floor(at / cols) * (h + gap) - h;
    page.drawImage(image, { x: x * pt, y: y * pt, width: w * pt, height: h * pt });
    if (sheet) page.drawRectangle({ x: x * pt, y: y * pt, width: w * pt, height: h * pt, borderWidth: 0.4, borderColor: rgb(0.6, 0.6, 0.6) });
  }
  return new Blob([await savePdf(doc) as BlobPart], { type: "application/pdf" });
}
export const zipOf = (files: Record<string, Uint8Array>) => new Promise<Blob>((ok, no) => zip(files, { level: 0 }, (e, b) => e ? no(e) : ok(new Blob([b as BlobPart], { type: "application/zip" }))));
export async function bitmap(file: Blob): Promise<ImageBitmap> {
  if (file.size > 15 * 1024 * 1024) throw new Error("Choose a picture of 15 MB or less.");
  try { return await createImageBitmap(file); } catch { throw new Error("This picture can't be opened. Use a JPG or PNG."); }
}
