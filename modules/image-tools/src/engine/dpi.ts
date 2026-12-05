import { ascii, concat, u32be } from "./bytes";
import { readExif } from "./exif";
import { isExif, isJfif, jpegSegments } from "./jpeg";
import { sniff } from "./sniff";
import { pngChunk } from "./strip";

/**
 * Changes the DPI (print resolution) written in the file without touching any pixels. DPI only
 * affects printed size; forms that ask for "300 DPI" usually check this value.
 */

const rational = (dpi: number) => (Number.isInteger(dpi) ? [dpi, 1] : [Math.round(dpi * 100), 100]);

function writeU32(b: Uint8Array, at: number, v: number, le: boolean) {
  const bytes = le ? [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255] : [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  b.set(bytes, at);
}

/** Updates EXIF/TIFF XResolution, YResolution and ResolutionUnit in place, if those tags exist. */
function patchExifResolution(out: Uint8Array, tiffStart: number, dpi: number): boolean {
  const exif = readExif(out, tiffStart);
  if (!exif || exif.offsets.xres === undefined) return false;
  const [num, den] = rational(dpi);
  for (const at of [exif.offsets.xres, exif.offsets.yres]) {
    if (at === undefined) continue;
    writeU32(out, tiffStart + at, num, exif.littleEndian);
    writeU32(out, tiffStart + at + 4, den, exif.littleEndian);
  }
  if (exif.offsets.unit !== undefined) {
    const a = tiffStart + exif.offsets.unit;
    if (exif.littleEndian) out.set([2, 0], a);
    else out.set([0, 2], a);
  }
  return true;
}

function jpeg(b: Uint8Array, dpi: number): Uint8Array | null {
  const parsed = jpegSegments(b);
  if (!parsed) return null;
  const d = Math.min(65535, Math.round(dpi));
  const out = b.slice();
  const jfif = parsed.segments.find((s) => isJfif(s, b));
  const exif = parsed.segments.find((s) => isExif(s, b));
  if (exif) patchExifResolution(out, exif.data + 6, d);
  if (jfif) {
    out[jfif.data + 7] = 1;
    out.set([d >> 8, d & 255, d >> 8, d & 255], jfif.data + 8);
    return out;
  }
  // Insert a JFIF segment right after SOI.
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 2, 1, d >> 8, d & 255, d >> 8, d & 255, 0, 0]);
  return concat([out.subarray(0, 2), app0, out.subarray(2)]);
}

function png(b: Uint8Array, dpi: number): Uint8Array | null {
  const ppm = Math.round(dpi / 0.0254);
  const data = new Uint8Array(9);
  new DataView(data.buffer).setUint32(0, ppm);
  new DataView(data.buffer).setUint32(4, ppm);
  data[8] = 1;
  const chunk = pngChunk("pHYs", data);
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let p = 8;
  let inserted = false;
  while (p + 12 <= b.length) {
    const len = u32be(b, p)!;
    const type = ascii(b, p + 4, 4);
    const end = p + 12 + len;
    if (end > b.length) return null;
    if (type === "pHYs") {
      p = end;
      continue;
    }
    if (!inserted && (type === "IDAT" || type === "IEND")) {
      parts.push(chunk);
      inserted = true;
    }
    parts.push(b.subarray(p, end));
    p = end;
    if (type === "IEND") break;
  }
  return inserted ? concat(parts) : null;
}

function bmp(b: Uint8Array, dpi: number): Uint8Array | null {
  const header = new DataView(b.buffer, b.byteOffset).getUint32(14, true);
  if (header < 40) return null;
  const out = b.slice();
  const ppm = Math.round(dpi / 0.0254);
  const v = new DataView(out.buffer);
  v.setInt32(38, ppm, true);
  v.setInt32(42, ppm, true);
  return out;
}

function tiff(b: Uint8Array, dpi: number): Uint8Array | null {
  const out = b.slice();
  return patchExifResolution(out, 0, dpi) ? out : null;
}

export const DPI_FORMATS = ["jpeg", "png", "bmp", "tiff"] as const;

/** Returns a copy of the file with the new DPI, or null if the format (or this file) doesn't support it. */
export function setDpi(b: Uint8Array, dpi: number): Uint8Array | null {
  if (!(dpi >= 1 && dpi <= 65535)) return null;
  try {
    switch (sniff(b).kind) {
      case "jpeg": return jpeg(b, dpi);
      case "png": return png(b, dpi);
      case "bmp": return bmp(b, dpi);
      case "tiff": return tiff(b, dpi);
      default: return null;
    }
  } catch {
    return null;
  }
}
