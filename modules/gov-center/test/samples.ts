/** Synthetic test pictures (no real people or signatures). */
import { crc32, deflateSync } from "node:zlib";

export function encodePng(rgb: Uint8Array, width: number, height: number): Uint8Array {
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    raw[y * row] = 0;
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * row + 1);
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
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

/** A head-and-shoulders shape on a background of grey level `bg` (with a little noise, like a photo). */
export function portraitPng(width = 1200, height = 1600, bg = 248): Uint8Array {
  const rgb = new Uint8Array(width * height * 3);
  let seed = 7;
  const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 7) - 3;
  const cx = width / 2, cy = height * 0.4, rx = width * 0.2, ry = height * 0.2;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let c: [number, number, number] = [bg, bg, bg];
    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) c = [205, 160, 130];
    else if (y > height * 0.62 && Math.abs(x - cx) < width * 0.38) c = [40, 50, 80];
    const n = noise();
    rgb.set([c[0] + n, c[1] + n, c[2] + n].map((v) => Math.max(0, Math.min(255, v))), (y * width + x) * 3);
  }
  return encodePng(rgb, width, height);
}

/** A dark scribble on slightly grey, unevenly lit paper. */
export function signaturePng(width = 900, height = 500): Uint8Array {
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const paper = 200 + Math.round((x / width) * 30);
    rgb.set([paper, paper, paper - 5], (y * width + x) * 3);
  }
  // A wavy stroke across the middle, about 6 px thick.
  for (let x = 200; x < 700; x++) {
    const yc = Math.round(250 + 60 * Math.sin((x - 200) / 40));
    for (let dy = -3; dy <= 3; dy++) for (let dx = 0; dx < 2; dx++) rgb.set([30, 30, 45], ((yc + dy) * width + x + dx) * 3);
  }
  return encodePng(rgb, width, height);
}
