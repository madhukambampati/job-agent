import { jpegSegments } from "./jpeg";

/**
 * Compression to a size limit, such as "under 50 KB" or "between 20 and 50 KB".
 *
 * Forms are inconsistent about what a KB is (1000 or 1024 bytes). To be accepted either way, a
 * maximum is read as 1000 bytes per KB and a minimum as 1024 bytes per KB.
 */
export interface SizeLimits {
  /** Largest allowed size in bytes. */
  maxBytes: number;
  /** Smallest allowed size in bytes, if the form asks for one. */
  minBytes?: number;
}

export const maxKbToBytes = (kb: number) => Math.floor(kb * 1000);
export const minKbToBytes = (kb: number) => Math.ceil(kb * 1024);

export interface QualityHit {
  quality: number;
  size: number;
}

/**
 * Finds the highest quality whose encoded size fits under `maxBytes`. `encodeAt` returns the size
 * at a quality. Size rises with quality almost everywhere, so a bisection works; the best fitting
 * result seen is kept in case it doesn't. Returns null when even the lowest quality is too big.
 */
export async function searchQuality(
  encodeAt: (q: number) => Promise<number>,
  maxBytes: number,
  { lo = 0.05, hi = 0.95, steps = 7 } = {},
): Promise<{ hit: QualityHit | null; sizeAtLowest: number }> {
  const top = await encodeAt(hi);
  if (top <= maxBytes) return { hit: { quality: hi, size: top }, sizeAtLowest: NaN };
  const bottom = await encodeAt(lo);
  if (bottom > maxBytes) return { hit: null, sizeAtLowest: bottom };
  let best: QualityHit = { quality: lo, size: bottom };
  let a = lo, b = hi;
  for (let i = 0; i < steps; i++) {
    const q = Math.round(((a + b) / 2) * 1000) / 1000;
    const s = await encodeAt(q);
    if (s <= maxBytes) {
      if (q > best.quality) best = { quality: q, size: s };
      a = q;
    } else b = q;
  }
  return { hit: best, sizeAtLowest: bottom };
}

/**
 * Next scale to try when the lowest quality is still too big. Size falls roughly with the pixel
 * count, so scale by the square root of the overshoot, a little more to converge, and at most halve.
 */
export function nextScale(scale: number, sizeAtLowest: number, maxBytes: number): number {
  return scale * Math.max(0.5, Math.min(0.95, Math.sqrt(maxBytes / sizeAtLowest) * 0.92));
}

/**
 * Adds a JPEG comment segment (COM, which viewers ignore) so the file reaches `minBytes`. Used
 * only when a form demands a minimum size and the picture is already at its best quality. The
 * pixels are unchanged. The result is exactly `minBytes` long, or up to 4 bytes longer when fewer
 * than 5 bytes were missing (the smallest segment). Returns null if the input isn't a JPEG.
 */
export function padJpeg(b: Uint8Array, minBytes: number): Uint8Array | null {
  const parsed = jpegSegments(b);
  if (!parsed) return null;
  let need = minBytes - b.length;
  if (need <= 0) return b;
  const segments: Uint8Array[] = [];
  while (need > 0) {
    // A segment is 4 header bytes + 1 to 65533 bytes of data (5 to 65537 bytes in all). Split so
    // that no remainder under 5 bytes is left: the result is exact unless fewer than 5 were needed.
    const len = need > 65537 ? (need - 65537 < 5 ? need - 5 : 65537) : Math.max(5, need);
    const data = len - 4;
    const seg = new Uint8Array(len);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg[2] = ((data + 2) >> 8) & 0xff;
    seg[3] = (data + 2) & 0xff;
    seg.fill(0x20, 4); // spaces
    segments.push(seg);
    need -= seg.length;
  }
  // Insert after the APPn segments (JFIF requires APP0 first) and before the tables.
  const firstNonApp = parsed.segments.find((s) => s.marker < 0xe0 || s.marker > 0xef);
  const at = firstNonApp ? firstNonApp.start : 2;
  const total = b.length + segments.reduce((s, x) => s + x.length, 0);
  const out = new Uint8Array(total);
  out.set(b.subarray(0, at), 0);
  let o = at;
  for (const s of segments) {
    out.set(s, o);
    o += s.length;
  }
  out.set(b.subarray(at), o);
  return out;
}
