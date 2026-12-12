import { ascii, be32, concat, crc32, startsWith, u32be } from "./bytes";
import { setDpi } from "./dpi";
import type { Img } from "./effects";
import { pngChunk } from "./strip";

const signature = [137, 80, 78, 71, 13, 10, 26, 10];
const MAX_PIXELS = 4_194_304;

function paeth(a: number, b: number, c: number) {
  const x = Math.abs(b - c), y = Math.abs(a - c), z = Math.abs(a + b - 2 * c);
  return x <= y && x <= z ? a : y <= z ? b : c;
}

/**
 * Canvas usually stores premultiplied alpha. A round trip loses RGB precision,
 * especially near transparent edges. Work directly on non-interlaced RGBA8
 * samples for simple PNGs. Leave colour management, orientation, animation,
 * other depths and larger files to the established browser decoder.
 */
export async function readStraightPng(bytes: Uint8Array, square = false): Promise<Img | null> {
  if (typeof DecompressionStream === "undefined" || typeof CompressionStream === "undefined"
    || bytes.length > 20_000_000 || bytes.length < 57 || !startsWith(bytes, signature)
    || u32be(bytes, 8) !== 13 || ascii(bytes, 12, 4) !== "IHDR" || !startsWith(bytes, [8, 6, 0, 0, 0], 24)) return null;
  const width = u32be(bytes, 16)!, height = u32be(bytes, 20)!;
  if (!width || !height || width > 16384 || height > 16384 || (square ? Math.max(width, height) ** 2 : width * height) > MAX_PIXELS) return null;
  const parts: Uint8Array[] = [];
  let end = false;
  for (let at = 8, chunks = 0; at + 12 <= bytes.length && chunks++ < 4096;) {
    const n = u32be(bytes, at)!, tag = ascii(bytes, at + 4, 4), next = at + 12 + n;
    if (next > bytes.length || crc32(bytes, at + 4, next - 4) !== u32be(bytes, next - 4)) return null;
    if (tag === "IDAT") parts.push(bytes.subarray(at + 8, next - 4));
    else if (tag === "IEND") { end = n === 0 && next === bytes.length; break; }
    else if (at !== 8 && !["sRGB", "tEXt", "iTXt", "zTXt", "pHYs", "tIME", "bKGD"].includes(tag)) return null;
    at = next;
  }
  if (!end || !parts.length) return null;
  const stride = width * 4;
  const scan = new Uint8Array((stride + 1) * height);
  const reader = new Blob(parts as BlobPart[]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > scan.length) { await reader.cancel(); return null; }
      scan.set(value, offset);
      offset += value.length;
    }
  } catch { return null; } finally { reader.releaseLock(); }
  if (offset !== scan.length) return null;
  const data = new Uint8ClampedArray(stride * height);
  for (let y = 0, pos = 0; y < height; y++) {
    const filter = scan[y * (stride + 1)];
    if (filter > 4) return null;
    for (let x = 0; x < stride; x++, pos++) {
      const left = x >= 4 ? data[pos - 4] : 0, above = y ? data[pos - stride] : 0;
      const prediction = filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? above :
        filter === 3 ? (left + above) >>> 1 : paeth(left, above, y && x >= 4 ? data[pos - stride - 4] : 0);
      data[pos] = (scan[pos + y + 1] + prediction) & 255;
    }
  }
  return { width, height, data };
}

export async function writeStraightPng({ width, height, data }: Img, dpi: number | null): Promise<Blob> {
  if (!width || !height || width * height > MAX_PIXELS || data.length !== width * height * 4) throw new Error("Invalid PNG dimensions.");
  const stride = width * 4, scan = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) scan.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const stream = new Blob([scan]).stream().pipeThrough(new CompressionStream("deflate"));
  const deflated = new Uint8Array(await new Response(stream).arrayBuffer());
  const bytes = concat([new Uint8Array(signature), pngChunk("IHDR", concat([be32(width), be32(height), new Uint8Array([8, 6, 0, 0, 0])])),
    pngChunk("IDAT", deflated), pngChunk("IEND", new Uint8Array())]);
  return new Blob([(dpi ? setDpi(bytes, dpi) ?? bytes : bytes) as BlobPart], { type: "image/png" });
}
