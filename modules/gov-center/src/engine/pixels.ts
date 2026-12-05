/**
 * Pixel-level helpers that work on plain RGBA arrays, so they are unit tested in Node.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The largest centred rectangle of shape `aspect` (width / height) inside an image. */
export function centredCrop(width: number, height: number, aspect: number): Rect {
  let w = width, h = Math.round(width / aspect);
  if (h > height) {
    h = height;
    w = Math.round(height * aspect);
  }
  return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: w, height: h };
}

/** Keeps a crop of fixed shape inside the image after a move or zoom. */
export function clampCrop(r: Rect, width: number, height: number, aspect: number): Rect {
  let w = Math.min(r.width, width, Math.round(height * aspect));
  w = Math.max(8, w);
  const h = Math.round(w / aspect);
  const x = Math.min(Math.max(0, r.x), width - w);
  const y = Math.min(Math.max(0, r.y), height - h);
  return { x: Math.round(x), y: Math.round(y), width: w, height: h };
}

const lum = (d: ArrayLike<number>, i: number) => 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;

/**
 * Brightness and evenness of the strip around the edge of a photo (where the background usually
 * is). An estimate to help spot a dark or busy background, not a compliance decision.
 */
export function edgeStats(d: ArrayLike<number>, width: number, height: number, strip = 0.06) {
  const sx = Math.max(1, Math.round(width * strip)), sy = Math.max(1, Math.round(height * strip));
  let n = 0, sum = 0, sum2 = 0, sat = 0;
  for (let y = 0; y < height; y++) {
    // Top strip, and the two side strips in the upper two thirds (below that is usually the person).
    const top = y < sy;
    if (!top && y > height * 0.66) break;
    for (let x = 0; x < width; x++) {
      if (!top && x >= sx && x < width - sx) continue;
      const i = (y * width + x) * 4;
      const l = lum(d, i);
      sum += l;
      sum2 += l * l;
      const mx = Math.max(d[i]!, d[i + 1]!, d[i + 2]!), mn = Math.min(d[i]!, d[i + 1]!, d[i + 2]!);
      sat += mx === 0 ? 0 : (mx - mn) / mx;
      n++;
    }
  }
  const mean = sum / n;
  return { brightness: mean / 255, variation: Math.sqrt(Math.max(0, sum2 / n - mean * mean)) / 255, saturation: sat / n };
}

/** Otsu's threshold on luminance: the split that best separates ink from paper. Ink is darker than the value returned. */
export function otsu(d: ArrayLike<number>, pixels: number): number {
  const hist = new Array<number>(256).fill(0);
  for (let p = 0; p < pixels; p++) hist[Math.round(lum(d, p * 4))]!++;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]!;
  let wB = 0, sumB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]!;
    if (!wB) continue;
    const wF = pixels - wB;
    if (!wF) break;
    sumB += i * hist[i]!;
    const mB = sumB / wB, mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      // Midway between the two classes' means, so both pure levels fall clearly on either side.
      t = Math.round((mB + mF) / 2);
    }
  }
  return t;
}

/** Bounding box of pixels darker than `t`, padded, or null when there is no ink. Ignores specks. */
export function inkBounds(d: ArrayLike<number>, width: number, height: number, t: number, padFraction = 0.04): Rect | null {
  const rows = new Array<number>(height).fill(0), cols = new Array<number>(width).fill(0);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (lum(d, (y * width + x) * 4) < t) {
    rows[y]!++;
    cols[x]!++;
  }
  // A row or column needs a few dark pixels to count, so dust and noise don't stretch the box.
  const minRow = Math.max(1, Math.round(width * 0.002)), minCol = Math.max(1, Math.round(height * 0.002));
  const y0 = rows.findIndex((v) => v >= minRow), y1 = height - 1 - [...rows].reverse().findIndex((v) => v >= minRow);
  const x0 = cols.findIndex((v) => v >= minCol), x1 = width - 1 - [...cols].reverse().findIndex((v) => v >= minCol);
  if (y0 < 0 || x0 < 0 || y1 < y0 || x1 < x0) return null;
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * padFraction);
  const x = Math.max(0, x0 - pad), y = Math.max(0, y0 - pad);
  return { x, y, width: Math.min(width, x1 + pad + 1) - x, height: Math.min(height, y1 + pad + 1) - y };
}

/**
 * Turns a photographed signature into clean ink on white: paper (lighter than the threshold)
 * becomes pure white; ink is stretched towards black, keeping smooth edges. In place.
 */
export function cleanInk(d: Uint8ClampedArray | number[], pixels: number, t: number, ink: [number, number, number] = [0, 0, 0]) {
  const soft = Math.max(8, t * 0.25);
  for (let p = 0; p < pixels; p++) {
    const i = p * 4;
    const l = lum(d, i);
    // 0 = ink, 1 = paper, with a short ramp below the threshold for anti-aliased edges.
    const a = l >= t ? 1 : l <= t - soft ? 0 : (l - (t - soft)) / soft;
    d[i] = Math.round(ink[0] + (255 - ink[0]) * a);
    d[i + 1] = Math.round(ink[1] + (255 - ink[1]) * a);
    d[i + 2] = Math.round(ink[2] + (255 - ink[2]) * a);
    d[i + 3] = 255;
  }
}

/** Places a w×h picture inside a W×H box without stretching: scale and offsets (centred). */
export function fitInside(w: number, h: number, W: number, H: number) {
  const s = Math.min(W / w, H / h);
  const dw = Math.round(w * s), dh = Math.round(h * s);
  return { scale: s, x: Math.floor((W - dw) / 2), y: Math.floor((H - dh) / 2), width: dw, height: dh };
}
