import { ascii, be32, concat, crc32, le32, u16be, u32be, u32le } from "./bytes";
import { orientationOnlyExif, readExif } from "./exif";
import { isAdobe, isExif, isIcc, isJfif, jpegSegments } from "./jpeg";
import { sniff } from "./sniff";

/**
 * Lossless metadata removal: the compressed image data is copied byte for byte, only metadata
 * blocks are dropped. Supported for JPEG, PNG, WebP and GIF; other formats return null (the UI
 * then offers to convert, which drops metadata by re-encoding).
 */

export interface StripOptions {
  /** Keep the ICC colour profile (it describes colours, not people). Default true. */
  keepColorProfile?: boolean;
  /** Keep a minimal EXIF block holding only the orientation, so the photo stays upright. Default true. */
  keepOrientation?: boolean;
}

export interface StripResult {
  bytes: Uint8Array;
  removed: string[];
  kept: string[];
}

const add = (list: string[], s: string) => list.includes(s) || list.push(s);

/** Keep compressed scans intact, removing application data and comments between scans too. */
function appendScans(b: Uint8Array, from: number, parts: Uint8Array[], removed: string[]): number | null {
  let start = from;
  for (let i = from; i + 1 < b.length; i++) {
    if (b[i] !== 0xff) continue;
    const m = b[i + 1];
    if (m === 0xff || m === 0 || m === 1 || (m >= 0xd0 && m <= 0xd7)) continue;
    if (m === 0xd9) {
      parts.push(b.subarray(start, i + 2));
      return i + 2;
    }
    // Length includes its two bytes. Skip complete segments, including progressive scan headers.
    const length = u16be(b, i + 2);
    if (length === null || length < 2 || i + 2 + length > b.length) return null;
    if (m === 0xfe || (m >= 0xe0 && m <= 0xef)) {
      if (parts.length > 8192) return null;
      parts.push(b.subarray(start, i));
      start = i + 2 + length;
      add(removed, "Metadata between JPEG scans");
    }
    i += 1 + length;
  }
  return null;
}

function jpeg(b: Uint8Array, o: Required<StripOptions>): StripResult | null {
  const parsed = jpegSegments(b);
  if (!parsed) return null;
  const removed: string[] = [], kept: string[] = [];
  const parts: Uint8Array[] = [new Uint8Array([0xff, 0xd8])];
  let orientation = 1;
  let insertAt = 1;
  for (const s of parsed.segments) {
    const seg = b.subarray(s.start, s.end);
    const m = s.marker;
    if (isExif(s, b)) {
      orientation = readExif(b, s.data + 6)?.orientation ?? 1;
      add(removed, "EXIF (camera, dates, location, thumbnail)");
    } else if (isJfif(s, b)) {
      // Rewrite JFIF without its optional thumbnail.
      if (s.end - s.data < 14) return null;
      const j = new Uint8Array(b.subarray(s.data - 4, s.data + 14));
      j[2] = 0;
      j[3] = 16;
      j[16] = 0;
      j[17] = 0;
      if (s.end - s.data > 14) add(removed, "JFIF thumbnail");
      parts.push(j);
      insertAt = parts.length;
    } else if (m === 0xe0) add(removed, "JFIF extension (thumbnail)");
    else if (isIcc(s, b)) {
      if (o.keepColorProfile) {
        parts.push(seg);
        add(kept, "ICC colour profile");
      } else add(removed, "ICC colour profile");
    } else if (isAdobe(s, b)) {
      if (s.end - s.data !== 12) return null;
      parts.push(seg); // needed to decode colours correctly
    } else if (m === 0xfe) add(removed, "Comment");
    else if (m === 0xed) add(removed, "IPTC / Photoshop data");
    else if (m === 0xe1) add(removed, ascii(b, s.data, 4) === "http" ? "XMP" : "APP1 data");
    else if (m >= 0xe2 && m <= 0xef) add(removed, m === 0xe2 && ascii(b, s.data, 4) === "MPF\0" ? "Multi-picture data" : `APP${m - 0xe0} data`);
    else parts.push(seg);
  }
  if (o.keepOrientation && orientation !== 1) {
    const tiff = orientationOnlyExif(orientation);
    const len = 2 + 6 + tiff.length;
    parts.splice(insertAt, 0, concat([new Uint8Array([0xff, 0xe1, len >> 8, len & 255]), new TextEncoder().encode("Exif\0\0"), tiff]));
    add(kept, "Orientation only");
  }
  const eoi = appendScans(b, parsed.scanStart, parts, removed);
  if (eoi === null) return null;
  if (eoi < b.length - 2 && b.length - eoi > 16) add(removed, "Extra data after the image (embedded images or video)");
  return { bytes: concat(parts), removed, kept };
}

const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "bKGD", "pHYs", "acTL", "fcTL", "fdAT", "cICP", "mDCv", "cLLi"]);

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const t = new TextEncoder().encode(type);
  const body = concat([t, data]);
  return concat([be32(data.length), body, be32(crc32(body))]);
}

function png(b: Uint8Array, o: Required<StripOptions>): StripResult | null {
  const removed: string[] = [], kept: string[] = [];
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let p = 8;
  let orientation = 1;
  let afterIhdr = 0;
  while (p + 12 <= b.length) {
    const len = u32be(b, p)!;
    const type = ascii(b, p + 4, 4);
    const end = p + 12 + len;
    if (end > b.length) return null;
    const chunk = b.subarray(p, end);
    if (PNG_KEEP.has(type)) {
      parts.push(chunk);
      if (type === "IHDR") afterIhdr = parts.length;
    } else if (type === "iCCP") {
      if (o.keepColorProfile) {
        parts.push(chunk);
        add(kept, "ICC colour profile");
      } else add(removed, "ICC colour profile");
    } else if (type === "eXIf") {
      orientation = readExif(b, p + 8)?.orientation ?? 1;
      add(removed, "EXIF");
    } else if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
      let k = "";
      for (let i = p + 8; i < p + 8 + Math.min(len, 79) && b[i] !== 0; i++) k += String.fromCharCode(b[i]);
      add(removed, k === "XML:com.adobe.xmp" ? "XMP" : `Text: ${k}`);
    } else if (type === "tIME") add(removed, "Modification time");
    else if (type.charCodeAt(0) >= 97) add(removed, `${type} chunk`);
    else parts.push(chunk); // unknown critical chunk: must keep
    p = end;
    if (type === "IEND") break;
  }
  if (!afterIhdr) return null;
  if (o.keepOrientation && orientation !== 1) {
    parts.splice(afterIhdr, 0, pngChunk("eXIf", orientationOnlyExif(orientation)));
    add(kept, "Orientation only");
  }
  return { bytes: concat(parts), removed, kept };
}

function webp(b: Uint8Array, o: Required<StripOptions>): StripResult | null {
  const removed: string[] = [], kept: string[] = [];
  const chunks: Uint8Array[] = [];
  let vp8x: Uint8Array | null = null;
  let orientation = 1;
  let p = 12;
  while (p + 8 <= b.length) {
    const type = ascii(b, p, 4);
    const len = u32le(b, p + 4)!;
    const end = p + 8 + len + (len & 1);
    if (p + 8 + len > b.length) return null;
    const chunk = b.slice(p, Math.min(end, b.length));
    if (type === "VP8X") {
      vp8x = chunk;
      chunks.push(chunk);
    } else if (type === "EXIF") {
      orientation = readExif(b, ascii(b, p + 8, 6) === "Exif\0\0" ? p + 14 : p + 8)?.orientation ?? 1;
      add(removed, "EXIF");
    } else if (type === "XMP ") add(removed, "XMP");
    else if (type === "ICCP" && !o.keepColorProfile) add(removed, "ICC colour profile");
    else {
      if (type === "ICCP") add(kept, "ICC colour profile");
      chunks.push(chunk);
    }
    p = end;
  }
  if (o.keepOrientation && orientation !== 1 && vp8x) {
    const tiff = orientationOnlyExif(orientation);
    const pad = tiff.length & 1 ? new Uint8Array(1) : new Uint8Array(0);
    chunks.push(concat([new TextEncoder().encode("EXIF"), le32(tiff.length), tiff, pad]));
    add(kept, "Orientation only");
  }
  if (vp8x) {
    const hasExif = kept.includes("Orientation only");
    vp8x[8] = (vp8x[8] & ~0x0c & ~(o.keepColorProfile ? 0 : 0x20)) | (hasExif ? 0x08 : 0);
  }
  const body = concat(chunks);
  const header = concat([new TextEncoder().encode("RIFF"), le32(body.length + 4), new TextEncoder().encode("WEBP")]);
  return { bytes: concat([header, body]), removed, kept };
}

function gif(b: Uint8Array): StripResult | null {
  const removed: string[] = [];
  const flags = b[10];
  let p = 13 + (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  const parts: Uint8Array[] = [b.subarray(0, p)];
  const subEnd = (q: number) => {
    while (q < b.length) {
      const n = b[q++];
      if (!n) return q;
      q += n;
    }
    return null;
  };
  while (p < b.length) {
    const t = b[p];
    if (t === 0x3b) {
      parts.push(new Uint8Array([0x3b]));
      return { bytes: concat(parts), removed, kept: [] };
    }
    if (t === 0x21) {
      const label = b[p + 1];
      const end = subEnd(p + 2);
      if (end === null) return null;
      const app = label === 0xff ? ascii(b, p + 3, 11) : "";
      if (label === 0xfe) add(removed, "Comment");
      else if (label === 0xff && app !== "NETSCAPE2.0" && app !== "ANIMEXTS1.0") add(removed, app.startsWith("XMP") ? "XMP" : `Application data (${app.trim()})`);
      else parts.push(b.subarray(p, end));
      p = end;
    } else if (t === 0x2c) {
      const lf = b[p + 9];
      const dataStart = p + 10 + (lf & 0x80 ? 3 * 2 ** ((lf & 7) + 1) : 0) + 1;
      const end = subEnd(dataStart);
      if (end === null) return null;
      parts.push(b.subarray(p, end));
      p = end;
    } else return null;
  }
  return null;
}

export function canStripLosslessly(b: Uint8Array): boolean {
  return ["jpeg", "png", "webp", "gif"].includes(sniff(b).kind);
}

export function stripMetadata(b: Uint8Array, options: StripOptions = {}): StripResult | null {
  const o = { keepColorProfile: options.keepColorProfile ?? true, keepOrientation: options.keepOrientation ?? true };
  try {
    switch (sniff(b).kind) {
      case "jpeg": return jpeg(b, o);
      case "png": return png(b, o);
      case "webp": return webp(b, o);
      case "gif": return gif(b);
      default: return null;
    }
  } catch {
    return null;
  }
}

export { pngChunk };
