/**
 * Sample PDFs and checks shared by the unit tests and the browser tests. Everything here is made
 * from scratch: no real documents are used.
 */
import { crc32, deflateSync } from "node:zlib";
import { PDFDocument, PDFName, StandardFonts } from "@cantoo/pdf-lib";

export interface SampleOptions {
  /** Text drawn on page i (defaults to "PAGE-<i+1>"). */
  text?: (i: number) => string;
  title?: string;
  /** Adds a noisy picture to each page, making the file large (about `noise` KB per page). */
  noise?: number;
  password?: string;
  rotate?: number[];
  size?: [number, number];
}

export async function samplePdf(pages: number, o: SampleOptions = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const [w, h] = o.size ?? [300, 400];
  const png = o.noise ? await doc.embedPng(noisePng(o.noise)) : null;
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([w, h]);
    if (png) p.drawImage(png, { x: 0, y: 0, width: w, height: h * 0.6 });
    p.drawText(o.text ? o.text(i) : `PAGE-${i + 1}`, { x: 20, y: h - 50, size: 14, font });
    if (o.rotate?.[i]) p.node.set(PDFName.of("Rotate"), doc.context.obj(o.rotate[i]!));
  }
  if (o.title) {
    doc.setTitle(o.title);
    doc.setAuthor("Jane Example");
    doc.setCreator("Example Writer 1.0");
  }
  if (o.password) doc.encrypt({ userPassword: o.password, ownerPassword: o.password + "-owner", permissions: {} });
  return new Uint8Array(await doc.save());
}

/** An RGB PNG of 8-pixel random blocks, about `kb` KB, which deflate can't shrink much. */
export function noisePng(kb: number): Uint8Array {
  const side = Math.max(16, Math.round(Math.sqrt((kb * 1024) / 3) / 8) * 8);
  let seed = 12345;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) & 0xff;
  const row = side * 3 + 1;
  const raw = Buffer.alloc(row * side);
  const blocks = side / 8;
  const colours = Array.from({ length: blocks * blocks }, () => [rand(), rand(), rand()]);
  for (let y = 0; y < side; y++) {
    raw[y * row] = 0;
    for (let x = 0; x < side; x++) {
      const c = colours[Math.floor(y / 8) * blocks + Math.floor(x / 8)]!;
      const j = rand() & 0x1f; // fine grain on top of the blocks
      raw.set([c[0]! ^ j, c[1]! ^ j, c[2]! ^ j], y * row + 1 + x * 3);
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(side, 0);
  ihdr.writeUInt32BE(side, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}

/** The text of every page, read with pdf.js (as a viewer would). */
export async function pdfText(bytes: Uint8Array, password?: string): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice(), password, verbosity: 0, useSystemFonts: false }).promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push(tc.items.map((it) => ("str" in it ? it.str : "")).join(" ").trim());
  }
  await doc.loadingTask.destroy();
  return out;
}

/** Independent saved-output pixel check, using pdf.js's Node canvas factory. */
export async function pdfRegionPixels(bytes: Uint8Array, boxes: { x: number; y: number; width: number; height: number }[], scale = 2): Promise<Uint8ClampedArray[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  try {
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale });
    type Drawing = { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D };
    // pdf.js exposes the platform-specific factory as `object` in its declarations.
    const factory = doc.canvasFactory as { create(width: number, height: number): Drawing; destroy(drawing: Drawing): void };
    const drawing = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    try {
      await page.render({ canvas: drawing.canvas, canvasContext: drawing.context, viewport }).promise;
      return boxes.map((b) => drawing.context.getImageData(Math.ceil(b.x * scale), Math.ceil(b.y * scale), Math.floor(b.width * scale), Math.floor(b.height * scale)).data);
    } finally { factory.destroy(drawing); }
  } finally { await doc.loadingTask.destroy(); }
}

/** Check the vertical placement of selectable text independently of the writer. */
export async function firstPageTextRows(bytes: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0, useSystemFonts: false }).promise;
  try {
    const content = await (await doc.getPage(1)).getTextContent();
    return content.items.flatMap(it => "str" in it ? [{ text: it.str, y: it.transform[5] as number }] : []);
  } finally {
    await doc.loadingTask.destroy();
  }
}
