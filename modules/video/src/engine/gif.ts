/**
 * Animated GIF writer (GIF89a). One global palette is chosen from samples of the frames (popular
 * 5-bit-per-channel colours, merged to 256), then each frame is mapped to it with a cached lookup and
 * LZW-compressed. Small and dependency-free; the trade-off is no dithering.
 */

export interface GifFrame { rgba: Uint8ClampedArray | Uint8Array; delayCs: number }

/** Picks up to 256 colours from RGBA samples. */
export function buildPalette(samples: (Uint8ClampedArray | Uint8Array)[], maxColours = 256): Uint8Array {
  const counts = new Map<number, number>();
  for (const d of samples) {
    const step = Math.max(1, Math.floor(d.length / 4 / 60000)) * 4; // at most ~60k pixels per sample
    for (let i = 0; i < d.length; i += step) {
      const k = ((d[i]! >> 3) << 10) | ((d[i + 1]! >> 3) << 5) | (d[i + 2]! >> 3);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  // Greedy: most common first, skipping colours too close to ones already chosen.
  const ranked = [...counts].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const chosen: number[][] = [];
  for (const minDist of [6, 3, 0]) {
    for (const k of ranked) {
      if (chosen.length >= maxColours) break;
      const c = [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4];
      if (chosen.every((o) => Math.abs(o[0]! - c[0]!) + Math.abs(o[1]! - c[1]!) + Math.abs(o[2]! - c[2]!) > minDist * 8)) chosen.push(c);
    }
    if (chosen.length >= maxColours || chosen.length >= counts.size) break;
  }
  if (!chosen.length) chosen.push([0, 0, 0]);
  while (chosen.length < 2) chosen.push([255, 255, 255]);
  const size = 1 << Math.max(1, Math.ceil(Math.log2(chosen.length)));
  const pal = new Uint8Array(size * 3);
  chosen.forEach((c, i) => pal.set(c, i * 3));
  return pal;
}

export function mapToPalette(rgba: Uint8ClampedArray | Uint8Array, pal: Uint8Array, cache = new Map<number, number>()): Uint8Array {
  const n = pal.length / 3, out = new Uint8Array(rgba.length / 4);
  for (let p = 0, i = 0; i < rgba.length; i += 4, p++) {
    const r = rgba[i]!, g = rgba[i + 1]!, b = rgba[i + 2]!;
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let best = cache.get(key);
    if (best === undefined) {
      let bd = Infinity;
      best = 0;
      for (let j = 0; j < n; j++) {
        const dr = r - pal[j * 3]!, dg = g - pal[j * 3 + 1]!, db = b - pal[j * 3 + 2]!;
        const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < bd) { bd = d; best = j; }
      }
      cache.set(key, best);
    }
    out[p] = best;
  }
  return out;
}

/** GIF LZW compression of palette indices. */
export function lzw(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clear = 1 << minCodeSize, eoi = clear + 1;
  const out: number[] = [];
  let bitBuf = 0, bitCount = 0, codeSize = minCodeSize + 1;
  const emit = (code: number) => {
    bitBuf |= code << bitCount; bitCount += codeSize;
    while (bitCount >= 8) { out.push(bitBuf & 255); bitBuf >>>= 8; bitCount -= 8; }
  };
  let dict = new Map<number, number>(), next = eoi + 1;
  emit(clear);
  let prefix = indices.length ? indices[0]! : 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i]!, key = (prefix << 8) | k;
    const hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << codeSize && codeSize < 12) codeSize++;
    } else {
      emit(clear);
      dict = new Map(); next = eoi + 1; codeSize = minCodeSize + 1;
    }
    prefix = k;
  }
  if (indices.length) emit(prefix);
  emit(eoi);
  if (bitCount > 0) out.push(bitBuf & 255);
  return Uint8Array.from(out);
}

export function encodeGif(width: number, height: number, frames: GifFrame[], palette?: Uint8Array, loop = true): Uint8Array {
  if (!frames.length) throw new Error("No frames to encode.");
  const pal = palette ?? buildPalette(frames.filter((_, i) => i % Math.max(1, Math.floor(frames.length / 8)) === 0).map((f) => f.rgba));
  const cache = new Map<number, number>();
  return encodeIndexedGif(width, height, frames.map((f) => ({ indices: mapToPalette(f.rgba, pal, cache), delayCs: f.delayCs })), pal, loop);
}

/** Writes frames already mapped to `pal` (one byte per pixel, a quarter of the memory of RGBA). */
export function encodeIndexedGif(width: number, height: number, frames: { indices: Uint8Array; delayCs: number }[], pal: Uint8Array, loop = true): Uint8Array {
  if (!frames.length) throw new Error("No frames to encode.");
  const bits = Math.log2(pal.length / 3);
  const minCode = Math.max(2, bits);
  const chunks: Uint8Array[] = [];
  const head: number[] = [];
  const u16 = (a: number[], v: number) => a.push(v & 255, (v >> 8) & 255);
  head.push(...new TextEncoder().encode("GIF89a"));
  u16(head, width); u16(head, height);
  head.push(0x80 | 0x70 | (bits - 1), 0, 0); // global table, 8-bit colour resolution
  head.push(...pal);
  if (loop) head.push(0x21, 0xff, 11, ...new TextEncoder().encode("NETSCAPE2.0"), 3, 1, 0, 0, 0);
  chunks.push(Uint8Array.from(head));
  for (const f of frames) {
    const fh: number[] = [0x21, 0xf9, 4, 0x04, f.delayCs & 255, (f.delayCs >> 8) & 255, 0, 0]; // dispose: leave in place
    fh.push(0x2c); u16(fh, 0); u16(fh, 0); u16(fh, width); u16(fh, height); fh.push(0, minCode);
    chunks.push(Uint8Array.from(fh));
    const data = lzw(f.indices, minCode);
    const blocks = new Uint8Array(data.length + Math.ceil(data.length / 255) + 1);
    let o = 0;
    for (let i = 0; i < data.length; i += 255) { const c = data.subarray(i, i + 255); blocks[o++] = c.length; blocks.set(c, o); o += c.length; }
    blocks[o++] = 0;
    chunks.push(blocks.subarray(0, o));
  }
  chunks.push(Uint8Array.of(0x3b));
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/** Minimal GIF reader for tests: dimensions, frame count, delays and the first frame's indices. */
export function readGif(bytes: Uint8Array): { width: number; height: number; frames: number; delays: number[]; loop: boolean; firstFrame: Uint8Array; palette: Uint8Array } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (new TextDecoder().decode(bytes.subarray(0, 6)) !== "GIF89a") throw new Error("Not a GIF89a file.");
  const width = v.getUint16(6, true), height = v.getUint16(8, true), packed = bytes[10]!;
  let o = 13;
  const palette = packed & 0x80 ? bytes.slice(o, (o += 3 * (1 << ((packed & 7) + 1)))) : new Uint8Array();
  const delays: number[] = [];
  let frames = 0, loop = false, firstFrame = new Uint8Array();
  while (o < bytes.length) {
    const b = bytes[o++]!;
    if (b === 0x3b) break;
    if (b === 0x21) {
      const label = bytes[o++]!;
      if (label === 0xf9) delays.push(v.getUint16(o + 2, true));
      if (label === 0xff && new TextDecoder().decode(bytes.subarray(o + 1, o + 12)) === "NETSCAPE2.0") loop = true;
      while (bytes[o]! !== 0) o += bytes[o]! + 1;
      o++;
    } else if (b === 0x2c) {
      o += 9;
      const min = bytes[o++]!, data: number[] = [];
      while (bytes[o]! !== 0) { data.push(...bytes.subarray(o + 1, o + 1 + bytes[o]!)); o += bytes[o]! + 1; }
      o++;
      if (frames === 0) firstFrame = unlzw(Uint8Array.from(data), min, width * height);
      frames++;
    } else throw new Error("Bad GIF block.");
  }
  return { width, height, frames, delays, loop, firstFrame, palette };
}

function unlzw(data: Uint8Array, min: number, pixels: number): Uint8Array {
  const clear = 1 << min, eoi = clear + 1, out = new Uint8Array(pixels);
  let size = min + 1, dict: number[][] = [], prev: number[] | null = null, pos = 0, bit = 0;
  const reset = () => { dict = Array.from({ length: clear + 2 }, (_, i) => [i]); size = min + 1; prev = null; };
  reset();
  while (pos < pixels) {
    let code = 0;
    for (let i = 0; i < size; i++, bit++) code |= ((data[bit >> 3]! >> (bit & 7)) & 1) << i;
    if (bit > data.length * 8) break;
    if (code === clear) { reset(); continue; }
    if (code === eoi) break;
    const entry: number[] = code < dict.length ? dict[code]! : [...prev!, prev![0]!];
    for (const x of entry) if (pos < pixels) out[pos++] = x;
    if (prev) dict.push([...prev, entry[0]!]);
    prev = entry;
    if (dict.length === 1 << size && size < 12) size++;
  }
  return out;
}
