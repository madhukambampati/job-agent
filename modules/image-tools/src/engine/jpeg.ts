import { ascii, u16be } from "./bytes";

/** One JPEG marker segment before the scan data. `start` is the 0xFF byte; `end` is exclusive. */
export interface JpegSegment {
  marker: number;
  start: number;
  /** Payload start (after marker and length). */
  data: number;
  end: number;
}

/**
 * Splits a JPEG into header segments up to and including SOS. Returns null when the structure is
 * broken. `scanStart` is where entropy-coded data (and everything after it) begins.
 */
export function jpegSegments(b: Uint8Array): { segments: JpegSegment[]; scanStart: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const segments: JpegSegment[] = [];
  let o = 2;
  while (o < b.length) {
    if (b[o] !== 0xff) return null;
    let m = o + 1;
    while (b[m] === 0xff) m++; // fill bytes
    const marker = b[m];
    if (marker === undefined) return null;
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      o = m + 1;
      continue;
    }
    if (marker === 0xd9) return { segments, scanStart: o };
    const len = u16be(b, m + 1);
    if (len === null || len < 2 || m + 1 + len > b.length) return null;
    const seg = { marker, start: o, data: m + 3, end: m + 1 + len };
    segments.push(seg);
    o = seg.end;
    if (marker === 0xda) return { segments, scanStart: o };
    if (segments.length > 4096) return null;
  }
  return null;
}

export const isApp = (s: JpegSegment, n: number, id: string, b: Uint8Array) => s.marker === 0xe0 + n && ascii(b, s.data, id.length) === id;
export const isExif = (s: JpegSegment, b: Uint8Array) => isApp(s, 1, "Exif\0\0", b);
export const isXmp = (s: JpegSegment, b: Uint8Array) => s.marker === 0xe1 && (ascii(b, s.data, 29) === "http://ns.adobe.com/xap/1.0/\0" || ascii(b, s.data, 35) === "http://ns.adobe.com/xmp/extension/\0");
export const isIcc = (s: JpegSegment, b: Uint8Array) => isApp(s, 2, "ICC_PROFILE\0", b);
export const isJfif = (s: JpegSegment, b: Uint8Array) => isApp(s, 0, "JFIF\0", b);
/** APP14 "Adobe" carries the colour transform flag; removing it can change how colours decode. */
export const isAdobe = (s: JpegSegment, b: Uint8Array) => isApp(s, 14, "Adobe", b);
export const isSof = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
