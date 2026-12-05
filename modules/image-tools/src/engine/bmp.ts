/** Encodes RGBA pixels as a 24-bit (no alpha) or 32-bit (alpha) uncompressed BMP. */
export function encodeBmp(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, dpi = 96, keepAlpha = false): Uint8Array {
  const bpp = keepAlpha ? 4 : 3;
  const row = Math.ceil((width * bpp) / 4) * 4;
  const headerSize = keepAlpha ? 108 : 40;
  const offset = 14 + headerSize;
  const size = offset + row * height;
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  out[0] = 0x42;
  out[1] = 0x4d;
  v.setUint32(2, size, true);
  v.setUint32(10, offset, true);
  v.setUint32(14, headerSize, true);
  v.setInt32(18, width, true);
  v.setInt32(22, height, true); // bottom-up
  v.setUint16(26, 1, true);
  v.setUint16(28, bpp * 8, true);
  v.setUint32(30, keepAlpha ? 3 : 0, true); // BI_BITFIELDS for alpha
  v.setUint32(34, row * height, true);
  const ppm = Math.round(dpi / 0.0254);
  v.setInt32(38, ppm, true);
  v.setInt32(42, ppm, true);
  if (keepAlpha) {
    v.setUint32(54, 0x00ff0000, true);
    v.setUint32(58, 0x0000ff00, true);
    v.setUint32(62, 0x000000ff, true);
    v.setUint32(66, 0xff000000, true);
    out.set([0x42, 0x47, 0x52, 0x73], 70); // "sRGB" (little-endian 'BGRs')
  }
  for (let y = 0; y < height; y++) {
    let o = offset + (height - 1 - y) * row;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      out[o++] = rgba[i + 2];
      out[o++] = rgba[i + 1];
      out[o++] = rgba[i];
      if (keepAlpha) out[o++] = rgba[i + 3];
    }
  }
  return out;
}
