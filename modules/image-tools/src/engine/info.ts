import { ascii, i32le, u16be, u16le, u32be, u32le } from "./bytes";
import { readExif, TiffReader, type ExifData } from "./exif";
import { readHeif } from "./heif";
import { isAdobe, isExif, isIcc, isJfif, isSof, isXmp, jpegSegments } from "./jpeg";
import { sniff, type FileKind } from "./sniff";

const addOnce = (list: string[], item: string) => {
  if (!list.includes(item)) list.push(item);
};

/**
 * PNG and BMP store resolution in whole pixels per metre, so 72 DPI is saved as 2835 (72.009 DPI).
 * One step is 0.0254 DPI: a value that close to a whole number was meant to be that number.
 */
export function ppmToDpi(ppm: number): number {
  const dpi = ppm * 0.0254;
  return Math.abs(dpi - Math.round(dpi)) < 0.0254 ? Math.round(dpi) : Math.round(dpi * 100) / 100;
}

export interface Dpi {
  x: number;
  y: number;
  /** Where the value came from. */
  source: "JFIF" | "EXIF" | "PNG pHYs" | "BMP header" | "TIFF tags";
}

export interface ImageInfo {
  kind: FileKind;
  /** Stored pixel size. */
  width: number;
  height: number;
  /** Size as displayed, after EXIF orientation or HEIF rotation. */
  displayWidth: number;
  displayHeight: number;
  /** EXIF orientation 1–8 (1 = upright), or 1 when absent. */
  orientation: number;
  dpi: Dpi | null;
  hasAlpha: boolean | null;
  animated: boolean;
  frames: number | null;
  bitDepth: number | null;
  /** Component count from the JPEG frame header, e.g. 1 for grey or 4 for CMYK. */
  jpegComponents?: number;
  progressive: boolean;
  exif: ExifData | null;
  /** Metadata blocks present in the file, e.g. "EXIF", "GPS location", "XMP", "ICC colour profile", "Comment", "Text: Author". */
  metadata: string[];
  /** Notes for the user, e.g. unusual structure. */
  notes: string[];
}

const swaps = (o: number) => o >= 5 && o <= 8;

function base(kind: FileKind, width: number, height: number): ImageInfo {
  return { kind, width, height, displayWidth: width, displayHeight: height, orientation: 1, dpi: null, hasAlpha: null, animated: false, frames: null, bitDepth: null, progressive: false, exif: null, metadata: [], notes: [] };
}

function applyExif(info: ImageInfo, exif: ExifData | null, dpiFromExif = true) {
  if (!exif) return;
  info.exif = exif;
  if (!info.metadata.includes("EXIF")) info.metadata.push("EXIF");
  if (exif.hasGpsIfd) info.metadata.push(exif.gps ? "GPS location" : "GPS data");
  if (exif.orientation) info.orientation = exif.orientation;
  if (dpiFromExif && !info.dpi && exif.dpi) info.dpi = { ...exif.dpi, source: "EXIF" };
}

function finish(info: ImageInfo): ImageInfo {
  if (swaps(info.orientation)) [info.displayWidth, info.displayHeight] = [info.height, info.width];
  info.dpi = info.dpi && { ...info.dpi, x: Math.round(info.dpi.x * 100) / 100, y: Math.round(info.dpi.y * 100) / 100 };
  return info;
}

function jpeg(b: Uint8Array): ImageInfo | null {
  const parsed = jpegSegments(b);
  if (!parsed) return null;
  let info: ImageInfo | null = null;
  let exif: ExifData | null = null;
  let jfifDpi: Dpi | null = null;
  const meta: string[] = [];
  let progressive = false;
  for (const s of parsed.segments) {
    if (isSof(s.marker) && !info) {
      const h = u16be(b, s.data + 1), w = u16be(b, s.data + 3);
      if (!h || !w) return null;
      info = base("jpeg", w, h);
      info.bitDepth = b[s.data];
      if (s.data + 5 < s.end) info.jpegComponents = b[s.data + 5];
      progressive = s.marker === 0xc2 || s.marker === 0xc6 || s.marker === 0xca || s.marker === 0xce;
    } else if (isJfif(s, b)) {
      const unit = b[s.data + 7], x = u16be(b, s.data + 8) ?? 0, y = u16be(b, s.data + 10) ?? 0;
      if ((unit === 1 || unit === 2) && x > 0 && y > 0) jfifDpi = { x: unit === 2 ? x * 2.54 : x, y: unit === 2 ? y * 2.54 : y, source: "JFIF" };
    } else if (isExif(s, b)) exif ??= readExif(b, s.data + 6);
    else if (isXmp(s, b)) addOnce(meta, "XMP");
    else if (isIcc(s, b)) addOnce(meta, "ICC colour profile");
    else if (s.marker === 0xfe) addOnce(meta, "Comment");
    else if (s.marker === 0xe2 && ascii(b, s.data, 4) === "MPF\0") meta.push("Multi-picture data (extra images)");
    else if (s.marker === 0xed) addOnce(meta, "IPTC / Photoshop");
    else if (s.marker >= 0xe3 && s.marker <= 0xef && !isAdobe(s, b)) meta.push(`APP${s.marker - 0xe0} data`);
  }
  if (!info) return null;
  info.progressive = progressive;
  info.hasAlpha = false;
  info.dpi = jfifDpi;
  applyExif(info, exif);
  info.metadata.push(...meta);
  return finish(info);
}

function png(b: Uint8Array): ImageInfo | null {
  if (ascii(b, 12, 4) !== "IHDR") return null;
  const w = u32be(b, 16), h = u32be(b, 20);
  if (!w || !h) return null;
  const info = base("png", w, h);
  info.bitDepth = b[24];
  const colorType = b[25];
  info.hasAlpha = colorType === 4 || colorType === 6;
  let o = 8;
  for (let n = 0; o + 12 <= b.length && n < 100000; n++) {
    const len = u32be(b, o)!;
    const type = ascii(b, o + 4, 4);
    const d = o + 8;
    if (d + len + 4 > b.length) {
      info.notes.push("The file ends early (truncated).");
      break;
    }
    if (type === "pHYs" && b[d + 8] === 1) {
      const x = u32be(b, d)!, y = u32be(b, d + 4)!;
      if (x && y) info.dpi = { x: ppmToDpi(x), y: ppmToDpi(y), source: "PNG pHYs" };
    } else if (type === "acTL") {
      info.animated = true;
      info.frames = u32be(b, d);
    } else if (type === "tRNS") info.hasAlpha = true;
    else if (type === "eXIf") applyExif(info, readExif(b, d), false);
    else if (type === "iCCP") info.metadata.push("ICC colour profile");
    else if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
      let k = "";
      for (let i = d; i < d + Math.min(len, 79) && b[i] !== 0; i++) k += String.fromCharCode(b[i]);
      info.metadata.push(k === "XML:com.adobe.xmp" ? "XMP" : `Text: ${k}`);
    } else if (type === "tIME") info.metadata.push("Modification time");
    else if (type === "IEND") break;
    o = d + len + 4;
  }
  return finish(info);
}

function gif(b: Uint8Array): ImageInfo | null {
  const w = u16le(b, 6), h = u16le(b, 8);
  if (!w || !h) return null;
  const info = base("gif", w, h);
  const flags = b[10];
  let o = 13 + (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  let frames = 0;
  let transparent = false;
  const skipSub = () => {
    while (o < b.length) {
      const n = b[o++];
      if (!n) return;
      o += n;
    }
  };
  while (o < b.length && frames < 100000) {
    const t = b[o++];
    if (t === 0x3b) break;
    if (t === 0x21) {
      const label = b[o++];
      if (label === 0xf9 && b[o + 1] & 1) transparent = true;
      if (label === 0xfe) addOnce(info.metadata, "Comment");
      if (label === 0xff && ascii(b, o + 1, 11) === "XMP DataXMP") info.metadata.push("XMP");
      skipSub();
    } else if (t === 0x2c) {
      frames++;
      const lf = b[o + 8];
      o += 9 + (lf & 0x80 ? 3 * 2 ** ((lf & 7) + 1) : 0) + 1;
      skipSub();
    } else break;
  }
  info.frames = frames;
  info.animated = frames > 1;
  info.hasAlpha = transparent;
  info.bitDepth = 8;
  return finish(info);
}

function webp(b: Uint8Array): ImageInfo | null {
  let info: ImageInfo | null = null;
  let o = 12;
  let frames = 0;
  let exif: ExifData | null = null;
  const meta: string[] = [];
  while (o + 8 <= b.length) {
    const type = ascii(b, o, 4);
    const len = u32le(b, o + 4)!;
    const d = o + 8;
    if (d + len > b.length) break;
    if (type === "VP8X") {
      const w = 1 + (b[d + 4] | (b[d + 5] << 8) | (b[d + 6] << 16)), h = 1 + (b[d + 7] | (b[d + 8] << 8) | (b[d + 9] << 16));
      info = base("webp", w, h);
      info.hasAlpha = Boolean(b[d] & 0x10);
      info.animated = Boolean(b[d] & 0x02);
    } else if (type === "VP8 " && !info) {
      if (b[d + 3] !== 0x9d || b[d + 4] !== 0x01 || b[d + 5] !== 0x2a) return null;
      info = base("webp", u16le(b, d + 6)! & 0x3fff, u16le(b, d + 8)! & 0x3fff);
      info.hasAlpha = false;
    } else if (type === "VP8L" && !info) {
      if (b[d] !== 0x2f) return null;
      const bits = u32le(b, d + 1)!;
      info = base("webp", (bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
      info.hasAlpha = Boolean((bits >>> 28) & 1);
    } else if (type === "ANMF") frames++;
    else if (type === "EXIF") exif = readExif(b, ascii(b, d, 6) === "Exif\0\0" ? d + 6 : d);
    else if (type === "XMP ") meta.push("XMP");
    else if (type === "ICCP") meta.push("ICC colour profile");
    o = d + len + (len & 1);
  }
  if (!info) return null;
  info.bitDepth = 8;
  if (info.animated) info.frames = frames;
  applyExif(info, exif, false);
  info.metadata.push(...meta);
  return finish(info);
}

function bmp(b: Uint8Array): ImageInfo | null {
  const header = u32le(b, 14);
  if (header === null) return null;
  let w: number | null, h: number | null;
  if (header === 12) {
    w = u16le(b, 18);
    h = u16le(b, 20);
  } else {
    w = i32le(b, 18);
    h = i32le(b, 22);
  }
  if (!w || !h) return null;
  const info = base("bmp", Math.abs(w), Math.abs(h));
  info.bitDepth = u16le(b, header === 12 ? 24 : 28);
  info.hasAlpha = info.bitDepth === 32;
  if (header >= 40) {
    const x = i32le(b, 38) ?? 0, y = i32le(b, 42) ?? 0;
    if (x > 0 && y > 0) info.dpi = { x: ppmToDpi(x), y: ppmToDpi(y), source: "BMP header" };
  }
  return finish(info);
}

/** Count the main TIFF image directories only. Never follow metadata or thumbnail subdirectories. */
function tiffPages(b: Uint8Array): number | null {
  const reader = TiffReader.at(b, 0);
  if (!reader) return null;
  const seen = new Set<number>();
  let offset = reader.firstIfd();
  while (offset !== 0) {
    if (offset === null || offset < 8 || seen.has(offset) || seen.size >= 10_000) return null;
    seen.add(offset);
    const count = reader.u16(offset);
    if (!count) return null;
    // Each directory ends with a pointer to the next, after its 12-byte entries.
    offset = reader.u32(offset + 2 + 12 * count);
  }
  return seen.size || null;
}

function tiff(b: Uint8Array): ImageInfo | null {
  const exif = readExif(b, 0);
  if (!exif) return null;
  const w = exif.tags.ImageWidth, h = exif.tags.ImageLength;
  if (typeof w !== "number" || typeof h !== "number" || !w || !h) return null;
  const info = base("tiff", w, h);
  info.frames = tiffPages(b);
  const bps = exif.tags.BitsPerSample;
  info.bitDepth = Array.isArray(bps) ? bps[0] : typeof bps === "number" ? bps : null;
  info.hasAlpha = exif.tags.ExtraSamples !== undefined;
  if (exif.dpi) info.dpi = { ...exif.dpi, source: "TIFF tags" };
  applyExif(info, exif, false);
  // Structural tags are always present in TIFF; report EXIF only if there is something beyond them.
  const personal = Object.keys(exif.tags).filter((k) => !["ImageWidth", "ImageLength", "BitsPerSample", "Compression", "PhotometricInterpretation", "SamplesPerPixel", "ExtraSamples", "XResolution", "YResolution", "ResolutionUnit", "Orientation"].includes(k));
  if (!personal.length && !exif.hasGpsIfd) info.metadata = info.metadata.filter((m) => m !== "EXIF");
  if (exif.tags.XMP) info.metadata.push("XMP");
  if (exif.tags.ICCProfile) info.metadata.push("ICC colour profile");
  return finish(info);
}

function heif(b: Uint8Array, kind: FileKind): ImageInfo | null {
  const h = readHeif(b);
  if (!h) return null;
  const info = base(kind, h.width, h.height);
  info.hasAlpha = h.hasAlpha;
  info.frames = h.imageCount > 1 ? h.imageCount : null;
  if (h.exifTiffStart !== null) {
    const exif = readExif(b, h.exifTiffStart);
    // HEIF orientation is defined by irot/imir; EXIF orientation must be ignored (HEIF spec, browsers agree).
    if (exif) applyExif(info, { ...exif, orientation: null }, true);
  } else if (h.metadataItems.includes("EXIF")) info.metadata.push("EXIF");
  for (const m of h.metadataItems) if (!info.metadata.includes(m)) info.metadata.push(m);
  if (h.hasIcc) info.metadata.push("ICC colour profile");
  if (h.rotation === 90 || h.rotation === 270) [info.displayWidth, info.displayHeight] = [h.height, h.width];
  if (h.rotation || h.mirror !== "none") info.notes.push(`Stored ${h.rotation ? `rotated ${h.rotation}°` : ""}${h.rotation && h.mirror !== "none" ? " and " : ""}${h.mirror !== "none" ? "mirrored" : ""}; shown upright.`);
  info.dpi = info.exif?.dpi ? { ...info.exif.dpi, source: "EXIF" } : null;
  return info;
}

const UNIT_PX: Record<string, number> = { "": 1, px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };
function svgLength(v: string | undefined): number | null {
  if (!v) return null;
  const m = /^\s*([0-9]*\.?[0-9]+)\s*(px|pt|pc|in|cm|mm)?\s*$/i.exec(v);
  return m ? parseFloat(m[1]) * UNIT_PX[(m[2] ?? "").toLowerCase()] : null;
}

/** SVG size from the root element's width/height, or its viewBox. Returns 0×0 when neither is usable. */
export function svgSize(text: string): { width: number; height: number; fromViewBox: boolean } {
  const tag = /<svg\b[^>]*>/i.exec(text)?.[0] ?? "";
  const attr = (n: string) => new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag)?.[1];
  let w = svgLength(attr("width")), h = svgLength(attr("height"));
  const vb = attr("viewBox")?.trim().split(/[\s,]+/).map(Number);
  const vbOk = vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0;
  if (w && !h && vbOk) h = (w * vb[3]) / vb[2];
  if (h && !w && vbOk) w = (h * vb[2]) / vb[3];
  if (w && h) return { width: Math.round(w), height: Math.round(h), fromViewBox: false };
  if (vbOk) return { width: Math.round(vb[2]), height: Math.round(vb[3]), fromViewBox: true };
  return { width: 0, height: 0, fromViewBox: false };
}

function svg(b: Uint8Array): ImageInfo | null {
  const text = new TextDecoder().decode(b.subarray(0, 64 * 1024));
  const s = svgSize(text);
  const info = base("svg", s.width, s.height);
  info.hasAlpha = true;
  if (s.fromViewBox) info.notes.push("No width or height set; size taken from the viewBox.");
  if (!s.width) info.notes.push("No size set in the file; choose an output size.");
  if (/<metadata[\s>]/i.test(text)) info.metadata.push("Metadata element");
  if (/<script[\s>]/i.test(text)) info.notes.push("Contains scripts. They never run here: SVGs are drawn as images.");
  return info;
}

function ico(b: Uint8Array): ImageInfo | null {
  const count = u16le(b, 4) ?? 0;
  let best = { w: 0, h: 0 };
  for (let i = 0; i < Math.min(count, 256); i++) {
    const o = 6 + i * 16;
    if (o + 16 > b.length) break;
    const w = b[o] || 256, h = b[o + 1] || 256;
    if (w * h > best.w * best.h) best = { w, h };
  }
  if (!best.w) return null;
  const info = base("ico", best.w, best.h);
  info.frames = count;
  info.hasAlpha = true;
  if (count > 1) info.notes.push(`Contains ${count} sizes; the largest is used.`);
  return info;
}

/** Reads image properties from the file bytes without decoding pixels. Null if not a readable image. */
export function readImageInfo(b: Uint8Array): ImageInfo | null {
  const kind = sniff(b).kind;
  try {
    switch (kind) {
      case "jpeg": return jpeg(b);
      case "png": return png(b);
      case "gif": return gif(b);
      case "webp": return webp(b);
      case "bmp": return bmp(b);
      case "tiff": return tiff(b);
      case "heic": case "heif": case "avif": return heif(b, kind);
      case "svg": return svg(b);
      case "ico": return ico(b);
      default: return null;
    }
  } catch {
    return null;
  }
}

/** Largest pixel count the tools will decode. Larger images can exhaust browser memory (and are a classic "image bomb"). */
export const MAX_PIXELS = 100_000_000;
/** Largest single side most browsers' canvases accept. */
export const MAX_SIDE = 16384;
