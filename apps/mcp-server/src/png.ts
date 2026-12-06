/**
 * PNG decoding and encoding without a browser, using the runtime's zlib. In the web app the
 * browser decodes images; here only PNG can be decoded (JPEG, WebP and the rest would need a
 * codec this binary doesn't carry).
 */
import { deflateSync, inflateSync } from "node:zlib";
import { crc32 } from "@platform/image-tools/engine";
import type { Img } from "@platform/image-tools/engine";
import { ToolError } from "./types";

const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const MAX_PIXELS = 100_000_000;

export const isPng = (b: Uint8Array) => SIG.every((v, i) => b[i] === v);

function paeth(a: number, b: number, c: number) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decodes any standard PNG (all colour types and bit depths, interlaced or not) to 8-bit RGBA. */
export function decodePng(b: Uint8Array): Img {
  if (!isPng(b)) throw new ToolError("Only PNG images can be edited here (this file isn't a PNG). Convert it to PNG first.");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let pos = 8, width = 0, height = 0, depth = 0, ctype = 0, interlace = 0;
  let plte: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (pos + 8 <= b.length) {
    const len = dv.getUint32(pos);
    const type = String.fromCharCode(b[pos + 4]!, b[pos + 5]!, b[pos + 6]!, b[pos + 7]!);
    const data = b.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") { width = dv.getUint32(pos + 8); height = dv.getUint32(pos + 12); depth = b[pos + 16]!; ctype = b[pos + 17]!; interlace = b[pos + 20]!; }
    else if (type === "PLTE") plte = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    pos += 12 + len;
  }
  if (!width || !height) throw new ToolError("This PNG has no image header; it may be damaged.");
  if (width * height > MAX_PIXELS) throw new ToolError("This image is larger than 100 megapixels, the most these tools handle.");
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[ctype];
  if (!channels) throw new ToolError("This PNG uses an unknown colour type.");
  if (ctype === 3 && !plte) throw new ToolError("This palette PNG has no palette; it may be damaged.");
  let raw: Uint8Array;
  try { raw = new Uint8Array(inflateSync(Buffer.concat(idat))); } catch { throw new ToolError("This PNG's image data couldn't be read; it may be damaged."); }
  const bpp = Math.max(1, (channels * depth) >> 3);
  const out = new Uint8ClampedArray(width * height * 4);
  const max = (1 << depth) - 1;
  const passes = interlace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
  let at = 0;
  for (const [x0, y0, dx, dy] of passes as [number, number, number, number][]) {
    const pw = Math.ceil((width - x0) / dx), ph = Math.ceil((height - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const stride = Math.ceil((pw * channels * depth) / 8);
    let prev = new Uint8Array(stride);
    for (let y = 0; y < ph; y++) {
      const f = raw[at++];
      if (f === undefined || at + stride > raw.length) throw new ToolError("This PNG's image data is cut short; it may be damaged.");
      const line = raw.slice(at, at + stride);
      at += stride;
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? line[i - bpp]! : 0, up = prev[i]!, c = i >= bpp ? prev[i - bpp]! : 0;
        line[i] = (line[i]! + (f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? paeth(a, up, c) : 0)) & 255;
      }
      prev = line;
      const sample = (idx: number): number => {
        if (depth === 8) return line[idx]!;
        if (depth === 16) return (line[idx * 2]! << 8) | line[idx * 2 + 1]!;
        const bit = idx * depth;
        return (line[bit >> 3]! >> (8 - depth - (bit & 7))) & max;
      };
      for (let x = 0; x < pw; x++) {
        const o = (((y0 + y * dy) * width) + x0 + x * dx) * 4;
        const s = x * channels;
        const to8 = (v: number) => (depth === 16 ? v >> 8 : depth === 8 ? v : Math.round((v * 255) / max));
        let r: number, g: number, bl: number, al = 255;
        if (ctype === 3) {
          const k = sample(s);
          r = plte![k * 3] ?? 0; g = plte![k * 3 + 1] ?? 0; bl = plte![k * 3 + 2] ?? 0;
          if (trns && k < trns.length) al = trns[k]!;
        } else if (ctype === 0 || ctype === 4) {
          const v = sample(s);
          r = g = bl = to8(v);
          if (ctype === 4) al = to8(sample(s + 1));
          else if (trns && trns.length >= 2 && v === ((trns[0]! << 8) | trns[1]!)) al = 0;
        } else {
          const vr = sample(s), vg = sample(s + 1), vb = sample(s + 2);
          r = to8(vr); g = to8(vg); bl = to8(vb);
          if (ctype === 6) al = to8(sample(s + 3));
          else if (trns && trns.length >= 6 && vr === ((trns[0]! << 8) | trns[1]!) && vg === ((trns[2]! << 8) | trns[3]!) && vb === ((trns[4]! << 8) | trns[5]!)) al = 0;
        }
        out[o] = r; out[o + 1] = g; out[o + 2] = bl; out[o + 3] = al;
      }
    }
  }
  return { data: out, width, height };
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const c = new Uint8Array(12 + data.length);
  const dv = new DataView(c.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) c[4 + i] = type.charCodeAt(i);
  c.set(data, 8);
  dv.setUint32(8 + data.length, crc32(c, 4, 8 + data.length));
  return c;
}

/** Encodes RGBA pixels (or RGB / grey with `channels`) as a PNG. Drops the alpha channel when every pixel is opaque. */
export function encodePng(img: { data: Uint8Array | Uint8ClampedArray; width: number; height: number }, channels: 1 | 3 | 4 = 4): Uint8Array {
  const { width, height, data } = img;
  let ch: number = channels;
  let src = data;
  if (channels === 4) {
    let opaque = true;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { opaque = false; break; }
    if (opaque) {
      ch = 3;
      src = new Uint8Array(width * height * 3);
      for (let i = 0, j = 0; i < data.length; i += 4, j += 3) { src[j] = data[i]!; src[j + 1] = data[i + 1]!; src[j + 2] = data[i + 2]!; }
    }
  }
  const stride = width * ch;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    // Filter "Up" on every row: simple, and it compresses photos noticeably better than none.
    raw[y * (stride + 1)] = 2;
    for (let i = 0; i < stride; i++) raw[y * (stride + 1) + 1 + i] = (src[y * stride + i]! - (y ? src[(y - 1) * stride + i]! : 0)) & 255;
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width); dv.setUint32(4, height);
  ihdr[8] = 8; ihdr[9] = ch === 1 ? 0 : ch === 3 ? 2 : 6;
  const parts = [new Uint8Array(SIG), chunk("IHDR", ihdr), chunk("IDAT", new Uint8Array(deflateSync(raw, { level: 9 }))), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const outb = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { outb.set(p, o); o += p.length; }
  return outb;
}
