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
/** One picture on one page. Sizes in millimetres. */
export async function picturePage(picture: Uint8Array, w: number, h: number, title: string): Promise<Blob> {
  const { newPdf, savePdf } = await import("@platform/pdf-tools/engine");
  const pt = 72 / 25.4, doc = await newPdf(); doc.setTitle(title);
  doc.addPage([w * pt, h * pt]).drawImage(await doc.embedPng(picture), { x: 0, y: 0, width: w * pt, height: h * pt });
  return new Blob([await savePdf(doc) as BlobPart], { type: "application/pdf" });
}
