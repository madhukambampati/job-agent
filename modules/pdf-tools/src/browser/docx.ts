import { unzip } from "fflate";
import { listZip } from "@platform/image-tools/engine";
import { DocxError, picturesIn, readDocx, type DocxModel, type Parts, type Picture } from "../engine/docx";
import type { DrawEnv, DrawnStyle, PreparedPicture } from "../engine/docx-pdf";

export const MAX_DOCX_BYTES = 50 * 1024 * 1024;
const MAX_EXPANDED = 300 * 1024 * 1024;
const MAX_PIXELS = 24_000_000;

/** Checks a .docx by its contents and reads it. Only the parts Word needs are unpacked. */
export async function openDocx(file: File): Promise<{ model: DocxModel; parts: Parts }> {
  if (file.size > MAX_DOCX_BYTES) throw new DocxError("This Word file is larger than 50 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) throw new DocxError("This is an old .doc file or a password-protected document. Open it in Word, remove the password if it has one, and save it as .docx first.");
  const list = bytes[0] === 0x50 && bytes[1] === 0x4b ? listZip(bytes) : null;
  if (!list || !list.entries.some(e => e.name === "[Content_Types].xml")) throw new DocxError("This isn't a Word document (.docx).");
  if (list.totalEntries > 5000 || list.totalSize > MAX_EXPANDED) throw new DocxError("This Word file unpacks to too much data to open safely.");
  let total = 0;
  const parts = await new Promise<Parts>((resolve, reject) => {
    unzip(bytes, { filter: f => /^(_rels\/|docProps\/core\.xml|word\/)/.test(f.name) && !/^word\/(embeddings|fonts|activeX)\//.test(f.name) && (total += f.originalSize) <= MAX_EXPANDED }, (e, data) => e ? reject(new DocxError("This Word file is damaged and can't be read.")) : resolve(data));
  });
  return { parts, model: readDocx(parts, xml => new DOMParser().parseFromString(xml, "application/xml")) };
}

export const jpeg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8;
export const png = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50;

/** Whether the EXIF orientation tag (0x0112, a short) says anything but "upright". The browser then turns the picture first. */
export function turned(b: Uint8Array): boolean {
  for (let i = 0; i < Math.min(b.length, 4096) - 10; i++) {
    const big = b[i] === 0x01 && b[i + 1] === 0x12 && b[i + 2] === 0 && b[i + 3] === 3 && b[i + 7] === 1;
    const little = b[i] === 0x12 && b[i + 1] === 0x01 && b[i + 2] === 3 && b[i + 3] === 0 && b[i + 4] === 1;
    if (big || little) { const v = big ? b[i + 9]! : b[i + 8]!; return v > 1 && v <= 8; }
  }
  return false;
}

export async function redraw(bytes: Uint8Array, type: string, crop?: Picture["crop"]): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let w = img.naturalWidth || 800, h = img.naturalHeight || 600;
    if (type === "image/svg+xml") { const s = 1600 / Math.max(w, h); w *= s; h *= s; }
    const [l, t, r, b] = crop ?? [0, 0, 0, 0];
    const cw = Math.max(1, w * (1 - l - r)), ch = Math.max(1, h * (1 - t - b));
    const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (cw * ch)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(cw * scale)); canvas.height = Math.max(1, Math.round(ch * scale));
    canvas.getContext("2d")!.drawImage(img, -l * w * scale, -t * h * scale, w * scale, h * scale);
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/png"));
    canvas.width = canvas.height = 0;
    if (!blob) throw new Error("no picture");
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}

/** Makes every picture a JPEG or PNG. Returns how many couldn't be read (EMF and WMF drawings, mostly). */
export async function preparePictures(model: DocxModel, parts: Parts): Promise<{ pictures: Map<Picture, PreparedPicture>; skipped: number }> {
  const pictures = new Map<Picture, PreparedPicture>(), same = new Map<string, PreparedPicture | null>();
  let skipped = 0;
  for (const p of picturesIn(model)) {
    const key = p.path + (p.crop?.join() ?? "");
    let ready = same.get(key);
    if (ready === undefined) {
      try {
        const bytes = parts[p.path]!;
        if ((jpeg(bytes) || png(bytes)) && !p.crop && !(jpeg(bytes) && turned(bytes))) ready = { bytes, kind: jpeg(bytes) ? "jpeg" : "png" };
        else {
          const ext = p.path.split(".").pop()!.toLowerCase();
          ready = { bytes: await redraw(bytes, ext === "svg" ? "image/svg+xml" : jpeg(bytes) ? "image/jpeg" : `image/${ext}`, p.crop), kind: "png" };
        }
      } catch { ready = null; }
      same.set(key, ready);
    }
    if (ready) pictures.set(p, ready); else skipped++;
  }
  return { pictures, skipped };
}

const FALLBACK = '"Noto Sans Telugu Variable", "Noto Sans Devanagari Variable", "Noto Sans Arabic Variable"';
const css = (s: DrawnStyle, px: number) => `${s.italic ? "italic " : ""}${s.bold ? "700 " : "400 "}${px}px ${s.family === "serif" ? "Georgia, " : s.family === "mono" ? "ui-monospace, " : "Arial, "}${FALLBACK}, ${s.family === "serif" ? "serif" : s.family === "mono" ? "monospace" : "sans-serif"}`;

/** Draws words the built-in PDF fonts lack, with the browser's own text shaping. */
export async function browserText(model: DocxModel, progress?: (page: number) => void): Promise<DrawEnv> {
  // Load the site's Telugu, Hindi and Arabic fonts first, or measurements would use another font.
  const letters = new Set<string>();
  const visit = (blocks: DocxModel["notes"] | undefined): void => {
    for (const b of blocks ?? []) {
      if (b.t === "table") for (const r of b.rows) for (const c of r.cells) visit(c.blocks);
      else for (const i of b.label ? [...b.items, { t: "text" as const, text: b.label.text }] : b.items) if (i.t === "text") for (const c of i.text) if (c > "\u024F") letters.add(c);
    }
  };
  for (const s of model.sections) { visit(s.blocks); visit(s.header); visit(s.footer); visit(s.first?.header); visit(s.first?.footer); for (const x of s.shapes ?? []) visit(x.blocks); }
  visit(model.notes);
  if (letters.size) {
    const sample = [...letters].slice(0, 5000).join("");
    await Promise.all(["400", "700"].map(w => document.fonts.load(`${w} 16px ${FALLBACK}`, sample).catch(() => []))); // offline without the font: the system's is used
  }
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const SCALE = 3; // 216 dots per inch
  const widths = new Map<string, number>();
  return {
    measure(text, s) {
      const font = css(s, 100), key = font + "\n" + text;
      let w = widths.get(key);
      if (w === undefined) { ctx.font = font; w = ctx.measureText(text).width / 100; widths.set(key, w); }
      return w * s.size;
    },
    async draw(text, s) {
      const px = s.size * SCALE, font = css(s, px);
      ctx.font = font;
      const m = ctx.measureText(text);
      const over = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)), up = Math.ceil(Math.max(m.actualBoundingBoxAscent, px * 0.8)) + 2, down = Math.ceil(Math.max(m.actualBoundingBoxDescent, px * 0.2)) + 2;
      canvas.width = Math.max(1, Math.min(8000, Math.ceil(Math.max(m.width, m.actualBoundingBoxRight)) + over + 2));
      canvas.height = up + down;
      ctx.font = font;
      ctx.fillStyle = `#${s.color}`;
      ctx.direction = s.rtl ? "rtl" : "ltr";
      ctx.textAlign = "left";
      ctx.fillText(text, over, up);
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height), at = { w: width / SCALE, h: height / SCALE, ascent: up / SCALE };
      const mask = new Uint8Array(width * height), [r, g, b] = [0, 2, 4].map(i => parseInt(s.color.slice(i, i + 2), 16)) as [number, number, number];
      let plain = true;
      for (let i = 0; i < mask.length; i++) {
        const k = i * 4, a = mask[i] = data[k + 3]!;
        if (a > 128 && Math.abs(data[k]! - r) + Math.abs(data[k + 1]! - g) + Math.abs(data[k + 2]! - b) > 24) { plain = false; break; }
      }
      if (plain) return { mask: { data: mask, width, height }, ...at };
      const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/png"));
      if (!blob) throw new DocxError("Your browser couldn't draw some of the text.");
      return { png: new Uint8Array(await blob.arrayBuffer()), ...at };
    },
    async progress(page) {
      progress?.(page);
      if (page % 5 === 0) await new Promise(r => setTimeout(r, 0));
    },
  };
}
