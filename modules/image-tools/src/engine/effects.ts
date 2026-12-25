/** Pixel effects on RGBA buffers. Pure functions: no canvas, so they are unit tested in Node. */

export interface Img { data: Uint8ClampedArray; width: number; height: number }

export const blank = (width: number, height: number): Img => ({ data: new Uint8ClampedArray(width * height * 4), width, height });
const copy = (i: Img): Img => ({ data: new Uint8ClampedArray(i.data), width: i.width, height: i.height });

export function parseHex(hex: string): [number, number, number, number] {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim());
  if (!m) throw new Error(`"${hex}" isn't a colour like #ff8800.`);
  let h = m[1]!;
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255];
}

export const toHex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Rec. 709 luminance, as used for sRGB. */
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function map(i: Img, f: (r: number, g: number, b: number, a: number) => [number, number, number, number?]): Img {
  const o = copy(i), d = o.data;
  for (let p = 0; p < d.length; p += 4) { const v = f(d[p]!, d[p + 1]!, d[p + 2]!, d[p + 3]!); d[p] = v[0]; d[p + 1] = v[1]; d[p + 2] = v[2]; if (v[3] !== undefined) d[p + 3] = v[3]; }
  return o;
}

export const grayscale = (i: Img) => map(i, (r, g, b) => { const y = lum(r, g, b); return [y, y, y]; });
export const threshold = (i: Img, level = 128) => map(i, (r, g, b) => { const y = lum(r, g, b) >= level ? 255 : 0; return [y, y, y]; });
export const invert = (i: Img) => map(i, (r, g, b) => [255 - r, 255 - g, 255 - b]);
export const sepia = (i: Img, amount = 1) => map(i, (r, g, b) => {
  const sr = 0.393 * r + 0.769 * g + 0.189 * b, sg = 0.349 * r + 0.686 * g + 0.168 * b, sb = 0.272 * r + 0.534 * g + 0.131 * b;
  return [r + (sr - r) * amount, g + (sg - g) * amount, b + (sb - b) * amount];
});

/** Brightness and contrast from -100 to 100, saturation from -100 (grey) to 100 (double). */
export function adjust(i: Img, o: { brightness?: number; contrast?: number; saturation?: number }): Img {
  const br = (o.brightness ?? 0) * 2.55;
  const c = (o.contrast ?? 0) * 2.55, cf = (259 * (c + 255)) / (255 * (259 - c));
  const s = 1 + (o.saturation ?? 0) / 100;
  return map(i, (r, g, b) => {
    let v = [r + br, g + br, b + br].map((x) => cf * (x - 128) + 128);
    const y = lum(v[0]!, v[1]!, v[2]!);
    v = v.map((x) => y + (x - y) * s);
    return [v[0]!, v[1]!, v[2]!];
  });
}

/** Box blur, three passes (close to Gaussian), alpha-aware so transparent edges don't darken. */
export function blur(i: Img, radius: number): Img {
  const r = Math.max(0, Math.round(radius));
  if (!r) return copy(i);
  const { width: w, height: h } = i;
  // Premultiply alpha.
  let a = new Float32Array(i.data.length);
  for (let p = 0; p < a.length; p += 4) { const al = i.data[p + 3]! / 255; a[p] = i.data[p]! * al; a[p + 1] = i.data[p + 1]! * al; a[p + 2] = i.data[p + 2]! * al; a[p + 3] = i.data[p + 3]!; }
  const pass = (src: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(src.length);
    const len = horizontal ? w : h, lines = horizontal ? h : w;
    const idx = (line: number, k: number) => (horizontal ? (line * w + k) * 4 : (k * w + line) * 4);
    for (let line = 0; line < lines; line++) for (let ch = 0; ch < 4; ch++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[idx(line, Math.min(len - 1, Math.max(0, k)))! + ch]!;
      for (let k = 0; k < len; k++) {
        out[idx(line, k) + ch] = sum / (2 * r + 1);
        sum += src[idx(line, Math.min(len - 1, k + r + 1)) + ch]! - src[idx(line, Math.max(0, k - r)) + ch]!;
      }
    }
    return out;
  };
  for (let n = 0; n < 3; n++) a = pass(pass(a, true), false);
  const o = blank(w, h);
  for (let p = 0; p < a.length; p += 4) { const al = a[p + 3]!; o.data[p + 3] = al; const k = al > 0 ? 255 / al : 0; o.data[p] = a[p]! * k; o.data[p + 1] = a[p + 1]! * k; o.data[p + 2] = a[p + 2]! * k; }
  return o;
}

/** Unsharp mask: adds back the difference from a blurred copy. */
export function sharpen(i: Img, amount = 1, radius = 1): Img {
  const b = blur(i, radius);
  const o = copy(i);
  for (let p = 0; p < o.data.length; p += 4) for (let c = 0; c < 3; c++) o.data[p + c] = i.data[p + c]! + (i.data[p + c]! - b.data[p + c]!) * amount;
  return o;
}

/** Each block becomes its average colour. Pixelation can be reversed by software if blocks are small: use large blocks to hide text. */
export function pixelate(i: Img, size: number, region?: { x: number; y: number; width: number; height: number }): Img {
  const s = Math.max(1, Math.round(size));
  const o = copy(i);
  const x0 = region ? Math.max(0, Math.round(region.x)) : 0, y0 = region ? Math.max(0, Math.round(region.y)) : 0;
  const x1 = region ? Math.min(i.width, Math.round(region.x + region.width)) : i.width, y1 = region ? Math.min(i.height, Math.round(region.y + region.height)) : i.height;
  for (let by = y0; by < y1; by += s) for (let bx = x0; bx < x1; bx += s) {
    const ex = Math.min(x1, bx + s), ey = Math.min(y1, by + s);
    const sum = [0, 0, 0, 0]; let n = 0;
    for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const p = (y * i.width + x) * 4; for (let c = 0; c < 4; c++) sum[c]! += i.data[p + c]!; n++; }
    for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) { const p = (y * i.width + x) * 4; for (let c = 0; c < 4; c++) o.data[p + c] = sum[c]! / n; }
  }
  return o;
}

/** Places the image on a larger canvas of the given colour (border, padding, make square). */
export function pad(i: Img, o: { top: number; right: number; bottom: number; left: number; color: string }): Img {
  const [r, g, b, a] = parseHex(o.color);
  const w = i.width + o.left + o.right, h = i.height + o.top + o.bottom;
  if (w * h > 100_000_000) throw new Error("The result would be over 100 megapixels.");
  const out = blank(w, h);
  for (let p = 0; p < out.data.length; p += 4) { out.data[p] = r; out.data[p + 1] = g; out.data[p + 2] = b; out.data[p + 3] = a; }
  for (let y = 0; y < i.height; y++) out.data.set(i.data.subarray(y * i.width * 4, (y + 1) * i.width * 4), ((y + o.top) * w + o.left) * 4);
  return out;
}

export function squarePadding(width: number, height: number) {
  const side = Math.max(width, height);
  const dx = side - width, dy = side - height;
  return { top: Math.floor(dy / 2), bottom: Math.ceil(dy / 2), left: Math.floor(dx / 2), right: Math.ceil(dx / 2) };
}

/** Transparent rounded corners (anti-aliased). Radius in pixels; a radius of half the short side makes a circle or pill. */
export function roundCorners(i: Img, radius: number): Img {
  const o = copy(i), { width: w, height: h } = i;
  const r = Math.min(radius, w / 2, h / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = x + 0.5 < r ? r : x + 0.5 > w - r ? w - r : null, cy = y + 0.5 < r ? r : y + 0.5 > h - r ? h - r : null;
    if (cx === null || cy === null) continue;
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    const cover = Math.max(0, Math.min(1, r - d + 0.5));
    const p = (y * w + x) * 4 + 3;
    o.data[p] = i.data[p]! * cover;
  }
  return o;
}

/** Makes pixels close to a colour transparent, with a soft edge. Distance is Euclidean in RGB (0–441). */
export function colorToAlpha(i: Img, color: string, tolerance: number, softness = 10): Img {
  const [cr, cg, cb] = parseHex(color);
  return map(i, (r, g, b, a) => {
    const d = Math.hypot(r - cr, g - cg, b - cb);
    const k = d <= tolerance ? 0 : d >= tolerance + softness ? 1 : (d - tolerance) / softness;
    return [r, g, b, a * k];
  });
}

export function crop(i: Img, x: number, y: number, w: number, h: number): Img {
  const o = blank(w, h);
  for (let row = 0; row < h; row++) o.data.set(i.data.subarray(((y + row) * i.width + x) * 4, ((y + row) * i.width + x + w) * 4), row * w * 4);
  return o;
}

export interface Tile { x: number; y: number; width: number; height: number; row: number; col: number }
/** Splits an image into rows × columns tiles, left to right, top to bottom. Edge tiles take the remainder. */
export function gridTiles(width: number, height: number, cols: number, rows: number): Tile[] {
  if (![cols,rows].every(n => Number.isInteger(n) && n > 0) || cols > width || rows > height) {
    throw new Error(`Each tile needs at least one pixel. For this image choose at most ${width} columns and ${height} rows.`);
  }
  const xs = [...Array(cols + 1).keys()].map((c) => Math.round((c * width) / cols)), ys = [...Array(rows + 1).keys()].map((r) => Math.round((r * height) / rows));
  const out: Tile[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: xs[c]!, y: ys[r]!, width: xs[c + 1]! - xs[c]!, height: ys[r + 1]! - ys[r]!, row: r + 1, col: c + 1 });
  return out;
}

/** Main colours by median cut, most common first, ignoring transparent pixels. */
export function palette(i: Img, count = 6): { hex: string; share: number }[] {
  const px: [number, number, number][] = [];
  const step = Math.max(1, Math.floor((i.width * i.height) / 40000));
  for (let p = 0; p < i.data.length; p += 4 * step) if (i.data[p + 3]! > 127) px.push([i.data[p]!, i.data[p + 1]!, i.data[p + 2]!]);
  if (!px.length) throw new Error("The image is fully transparent.");
  const boxes = [px];
  while (boxes.length < count) {
    let best = -1, bestRange = 0, bestCh = 0;
    boxes.forEach((b, bi) => { if (b.length < 2) return; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const q of b) { lo = Math.min(lo, q[c]!); hi = Math.max(hi, q[c]!); } if (hi - lo > bestRange) { bestRange = hi - lo; best = bi; bestCh = c; } } });
    if (best < 0 || bestRange === 0) break;
    const b = boxes[best]!.sort((x, y) => x[bestCh]! - y[bestCh]!);
    // Split at the median, moved to the nearest point where the value changes, so pixels of one
    // colour are never shared between two boxes (that would report a mix of colours as a colour).
    const half = Math.floor(b.length / 2);
    let mid = -1;
    for (let d = 0; d < b.length && mid < 0; d++) {
      for (const k of [half - d, half + d]) if (k > 0 && k < b.length && b[k]![bestCh] !== b[k - 1]![bestCh]) { mid = k; break; }
    }
    if (mid < 0) break;
    boxes.splice(best, 1, b.slice(0, mid), b.slice(mid));
  }
  return boxes.map((b) => { const s = [0, 0, 0]; for (const q of b) for (let c = 0; c < 3; c++) s[c]! += q[c]!; return { hex: toHex(s[0]! / b.length, s[1]! / b.length, s[2]! / b.length), share: b.length / px.length }; }).sort((a, b) => b.share - a.share);
}

/** An ICO file holding PNG images (supported by every current browser and Windows Vista onwards). */
export function encodeIco(pngs: { size: number; bytes: Uint8Array }[]): Uint8Array {
  const head = 6 + 16 * pngs.length;
  const total = head + pngs.reduce((a, p) => a + p.bytes.length, 0);
  const out = new Uint8Array(total), v = new DataView(out.buffer);
  v.setUint16(0, 0, true); v.setUint16(2, 1, true); v.setUint16(4, pngs.length, true);
  let off = head;
  pngs.forEach((p, k) => {
    const e = 6 + 16 * k;
    out[e] = p.size >= 256 ? 0 : p.size; out[e + 1] = p.size >= 256 ? 0 : p.size;
    v.setUint16(e + 4, 1, true); v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, p.bytes.length, true); v.setUint32(e + 12, off, true);
    out.set(p.bytes, off); off += p.bytes.length;
  });
  return out;
}

export const FILTERS = ["warm", "cool", "faded", "noir", "duotone", "poster", "sketch", "emboss", "vignette", "grain"] as const;
export type Filter = (typeof FILTERS)[number];
/** Photo looks. `amount` from 0 (unchanged) to 1. `from` and `to` are the dark and light colours of a duotone. */
export function filter(i: Img, look: Filter, amount = 1, from = "#1b1464", to = "#ffd166"): Img {
  const { width: w, height: h } = i, at = (x: number, y: number) => { const p = (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4; return lum(i.data[p]!, i.data[p + 1]!, i.data[p + 2]!); };
  const a = parseHex(from), b = parseHex(to), o = copy(i), d = o.data;
  // A fixed sequence, so the preview and the saved file get the same grain.
  let seed = 1; const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
    const r = d[p]!, g = d[p + 1]!, c = d[p + 2]!, l = lum(r, g, c);
    let v: number[];
    if (look === "warm") v = [r * 1.12 + 8, g * 1.02 + 2, c * 0.82];
    else if (look === "cool") v = [r * 0.86, g * 1.01, c * 1.14 + 8];
    else if (look === "faded") v = [r * 0.72 + 58, g * 0.7 + 52, c * 0.62 + 58];
    else if (look === "noir") { const k = (l - 128) * 1.55 + 118; v = [k, k, k]; }
    else if (look === "duotone") { const t = l / 255; v = [0, 1, 2].map(n => a[n]! + (b[n]! - a[n]!) * t); }
    else if (look === "poster") v = [r, g, c].map(n => Math.round(n / 63.75) * 63.75);
    else if (look === "sketch") { const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1), gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1), k = 255 - Math.min(255, Math.hypot(gx, gy)); v = [k, k, k]; }
    else if (look === "emboss") { const k = 128 + (at(x + 1, y + 1) - at(x - 1, y - 1)); v = [k, k, k]; }
    else if (look === "vignette") { const e = Math.max(0, Math.hypot((x + 0.5) / w - 0.5, (y + 0.5) / h - 0.5) / 0.7071 - 0.35) / 0.65, k = 1 - e * e * 0.85; v = [r * k, g * k, c * k]; }
    else { const k = (random() - 0.5) * 70; v = [r + k, g + k, c + k]; }
    d[p] = r + (v[0]! - r) * amount; d[p + 1] = g + (v[1]! - g) * amount; d[p + 2] = c + (v[2]! - c) * amount;
  }
  return o;
}

/** Letters for brightness, dark to light. Feed it a picture already reduced to one pixel per letter. */
export function asciiArt(i: Img, darkPage = false): string {
  const marks = darkPage ? " .:-=+*#%@" : "@%#*+=-:. ", out: string[] = [];
  for (let y = 0; y < i.height; y++) { let line = ""; for (let x = 0; x < i.width; x++) { const p = (y * i.width + x) * 4, a = i.data[p + 3]! / 255, base = darkPage ? 0 : 255; const l = lum(i.data[p]!, i.data[p + 1]!, i.data[p + 2]!) * a + base * (1 - a); line += marks[Math.min(9, Math.floor(l / 25.6))]; } out.push(line.trimEnd()); }
  return out.join("\n");
}
