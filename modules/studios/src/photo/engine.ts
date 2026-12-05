/**
 * Pure pixel operations for the Photo Studio and collage maker. They work on plain RGBA buffers
 * (the same layout as the browser's ImageData), so they run and are tested in Node.
 * Nothing here is AI: every operation is a classical, explainable image-processing step.
 */

export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** A per-pixel weight, 0 (untouched) to 255 (fully affected). */
export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Rect { x: number; y: number; w: number; h: number }

export const MAX_EDGE = 8192;
export const MAX_PIXELS = 40_000_000;

export function blank(width: number, height: number, rgba: [number, number, number, number] = [0, 0, 0, 0]): Pixels {
  checkSize(width, height);
  const data = new Uint8ClampedArray(width * height * 4);
  if (rgba.some((v) => v !== 0)) for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
  return { width, height, data };
}

export function clone(p: Pixels): Pixels {
  return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) };
}

export function checkSize(width: number, height: number): void {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new RangeError("Width and height must be whole numbers of at least 1 pixel.");
  if (width > MAX_EDGE || height > MAX_EDGE) throw new RangeError(`Each side can be at most ${MAX_EDGE} pixels.`);
  if (width * height > MAX_PIXELS) throw new RangeError("Images can be at most 40 megapixels here.");
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

// ---------------------------------------------------------------- adjustments

export interface Adjustments {
  /** -100..100 */ brightness: number;
  /** -100..100 */ contrast: number;
  /** -100..100; -100 is grey */ saturation: number;
  /** -2..2 stops */ exposure: number;
  /** -100 (cooler) .. 100 (warmer) */ temperature: number;
  /** -100 (green) .. 100 (magenta) */ tint: number;
  /** -180..180 degrees */ hue: number;
}

export const NO_ADJUSTMENTS: Adjustments = { brightness: 0, contrast: 0, saturation: 0, exposure: 0, temperature: 0, tint: 0, hue: 0 };

export function isNeutral(a: Adjustments): boolean {
  return (Object.keys(NO_ADJUSTMENTS) as (keyof Adjustments)[]).every((k) => a[k] === 0);
}

/** Applies colour adjustments to every pixel; alpha is kept. Returns a new buffer. */
export function adjust(src: Pixels, a: Adjustments): Pixels {
  const out = clone(src);
  if (isNeutral(a)) return out;
  const d = out.data;
  const gain = 2 ** clamp(a.exposure, -2, 2);
  const bright = clamp(a.brightness, -100, 100) * 1.28; // ±128 levels
  const c = clamp(a.contrast, -100, 100) / 100;
  const cf = c >= 0 ? 1 / Math.max(1 - c * 0.99, 0.01) : 1 + c; // 0..~100
  const sat = 1 + clamp(a.saturation, -100, 100) / 100;
  const warm = clamp(a.temperature, -100, 100) * 0.3;
  const tint = clamp(a.tint, -100, 100) * 0.3;
  const hue = (clamp(a.hue, -180, 180) * Math.PI) / 180;
  // Hue rotation matrix in RGB (rotation about the grey axis).
  const cosH = Math.cos(hue), sinH = Math.sin(hue);
  const m = hue === 0 ? null : [
    0.213 + cosH * 0.787 - sinH * 0.213, 0.715 - cosH * 0.715 - sinH * 0.715, 0.072 - cosH * 0.072 + sinH * 0.928,
    0.213 - cosH * 0.213 + sinH * 0.143, 0.715 + cosH * 0.285 + sinH * 0.14, 0.072 - cosH * 0.072 - sinH * 0.283,
    0.213 - cosH * 0.213 - sinH * 0.787, 0.715 - cosH * 0.715 + sinH * 0.715, 0.072 + cosH * 0.928 + sinH * 0.072,
  ];
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * gain, g = d[i + 1] * gain, b = d[i + 2] * gain;
    r += warm + tint * 0.5; g -= tint; b += -warm + tint * 0.5;
    r += bright; g += bright; b += bright;
    r = (r - 128) * cf + 128; g = (g - 128) * cf + 128; b = (b - 128) * cf + 128;
    if (sat !== 1) {
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
    }
    if (m) {
      const nr = m[0] * r + m[1] * g + m[2] * b, ng = m[3] * r + m[4] * g + m[5] * b, nb = m[6] * r + m[7] * g + m[8] * b;
      r = nr; g = ng; b = nb;
    }
    d[i] = r; d[i + 1] = g; d[i + 2] = b; // Uint8ClampedArray rounds and clamps
  }
  return out;
}

export type FilterName = "none" | "grayscale" | "sepia" | "invert" | "warm" | "cool" | "vintage" | "high-contrast" | "fade";

export const FILTERS: { id: FilterName; label: string }[] = [
  { id: "none", label: "None" },
  { id: "grayscale", label: "Black and white" },
  { id: "sepia", label: "Sepia" },
  { id: "invert", label: "Invert" },
  { id: "warm", label: "Warm" },
  { id: "cool", label: "Cool" },
  { id: "vintage", label: "Vintage" },
  { id: "high-contrast", label: "High contrast" },
  { id: "fade", label: "Faded" },
];

/** Applies a named look, blended with the original by `strength` (0..1). */
export function filter(src: Pixels, name: FilterName, strength = 1): Pixels {
  if (name === "none" || strength <= 0) return clone(src);
  let out: Pixels;
  switch (name) {
    case "warm": out = adjust(src, { ...NO_ADJUSTMENTS, temperature: 45, saturation: 10 }); break;
    case "cool": out = adjust(src, { ...NO_ADJUSTMENTS, temperature: -45 }); break;
    case "high-contrast": out = adjust(src, { ...NO_ADJUSTMENTS, contrast: 50, saturation: 15 }); break;
    case "fade": out = adjust(src, { ...NO_ADJUSTMENTS, contrast: -35, brightness: 10, saturation: -25 }); break;
    case "vintage": out = adjust(filter(src, "sepia", 0.6), { ...NO_ADJUSTMENTS, contrast: -15, brightness: 5 }); break;
    default: {
      out = clone(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (name === "grayscale") { const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; d[i] = d[i + 1] = d[i + 2] = l; }
        else if (name === "sepia") { d[i] = 0.393 * r + 0.769 * g + 0.189 * b; d[i + 1] = 0.349 * r + 0.686 * g + 0.168 * b; d[i + 2] = 0.272 * r + 0.534 * g + 0.131 * b; }
        else if (name === "invert") { d[i] = 255 - r; d[i + 1] = 255 - g; d[i + 2] = 255 - b; }
      }
    }
  }
  return strength >= 1 ? out : mix(src, out, strength);
}

/** Linear blend of two same-size buffers: t = 0 gives `a`, 1 gives `b`. */
export function mix(a: Pixels, b: Pixels, t: number): Pixels {
  const out = clone(a);
  for (let i = 0; i < out.data.length; i++) out.data[i] = a.data[i] + (b.data[i] - a.data[i]) * t;
  return out;
}

/** Stretches each channel so the darkest and brightest `clip` fraction map to 0 and 255. */
export function autoLevels(src: Pixels, clip = 0.005): Pixels {
  const out = clone(src);
  const d = out.data;
  const n = src.width * src.height;
  for (let ch = 0; ch < 3; ch++) {
    const hist = new Uint32Array(256);
    for (let i = ch; i < d.length; i += 4) hist[d[i]]++;
    const cut = Math.floor(n * clip);
    let lo = 0, hi = 255, acc = 0;
    while (lo < 255 && (acc += hist[lo]) <= cut) lo++;
    acc = 0;
    while (hi > 0 && (acc += hist[hi]) <= cut) hi--;
    if (hi - lo < 8) continue; // flat channel: stretching would only amplify noise
    const k = 255 / (hi - lo);
    for (let i = ch; i < d.length; i += 4) d[i] = (d[i] - lo) * k;
  }
  return out;
}

export function histogram(src: Pixels): { r: Uint32Array; g: Uint32Array; b: Uint32Array; l: Uint32Array } {
  const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256), l = new Uint32Array(256);
  const d = src.data;
  for (let i = 0; i < d.length; i += 4) {
    r[d[i]]++; g[d[i + 1]]++; b[d[i + 2]]++;
    l[Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])]++;
  }
  return { r, g, b, l };
}

// ---------------------------------------------------------------- blur, sharpen, pixelate

/** One horizontal + vertical box-blur pass with a running sum (O(pixels), any radius). */
function boxPass(src: Uint8ClampedArray, w: number, h: number, r: number): Uint8ClampedArray {
  const tmp = new Float32Array(src.length);
  const out = new Uint8ClampedArray(src.length);
  const win = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    for (let ch = 0; ch < 4; ch++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[(y * w + clamp(k, 0, w - 1)) * 4 + ch];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 4 + ch] = sum / win;
        sum += src[(y * w + clamp(x + r + 1, 0, w - 1)) * 4 + ch] - src[(y * w + clamp(x - r, 0, w - 1)) * 4 + ch];
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let ch = 0; ch < 4; ch++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += tmp[(clamp(k, 0, h - 1) * w + x) * 4 + ch];
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * 4 + ch] = sum / win;
        sum += tmp[(clamp(y + r + 1, 0, h - 1) * w + x) * 4 + ch] - tmp[(clamp(y - r, 0, h - 1) * w + x) * 4 + ch];
      }
    }
  }
  return out;
}

/** Approximate Gaussian blur: three box passes. `radius` in pixels (0..100). */
export function blur(src: Pixels, radius: number): Pixels {
  const r = Math.round(clamp(radius, 0, 100));
  if (r === 0) return clone(src);
  const b = Math.max(1, Math.round(r / 3));
  let d = src.data;
  for (let i = 0; i < 3; i++) d = boxPass(d, src.width, src.height, b);
  return { width: src.width, height: src.height, data: d };
}

/** Unsharp mask: original + amount × (original − blurred), for differences above `threshold`. */
export function sharpen(src: Pixels, amount = 0.8, radius = 1.5, threshold = 2): Pixels {
  const soft = blur(src, Math.max(1, radius * 3));
  const out = clone(src);
  const a = clamp(amount, 0, 5);
  for (let i = 0; i < out.data.length; i++) {
    if ((i & 3) === 3) continue;
    const diff = src.data[i] - soft.data[i];
    if (Math.abs(diff) >= threshold) out.data[i] = src.data[i] + diff * a;
  }
  return out;
}

/** Replaces each block × block cell with its average colour. */
export function pixelate(src: Pixels, block: number): Pixels {
  const s = Math.max(1, Math.round(block));
  const out = clone(src);
  if (s === 1) return out;
  const { width: w, height: h } = src;
  for (let by = 0; by < h; by += s) {
    for (let bx = 0; bx < w; bx += s) {
      const sum = [0, 0, 0, 0];
      let n = 0;
      for (let y = by; y < Math.min(by + s, h); y++) for (let x = bx; x < Math.min(bx + s, w); x++) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 4; c++) sum[c] += src.data[i + c];
        n++;
      }
      for (let y = by; y < Math.min(by + s, h); y++) for (let x = bx; x < Math.min(bx + s, w); x++) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 4; c++) out.data[i + c] = sum[c] / n;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- masks and selections

export function emptyMask(width: number, height: number, value = 0): Mask {
  const data = new Uint8Array(width * height);
  if (value) data.fill(value);
  return { width, height, data };
}

export function rectMask(width: number, height: number, r: Rect): Mask {
  const m = emptyMask(width, height);
  const x0 = clamp(Math.round(r.x), 0, width), y0 = clamp(Math.round(r.y), 0, height);
  const x1 = clamp(Math.round(r.x + r.w), 0, width), y1 = clamp(Math.round(r.y + r.h), 0, height);
  for (let y = y0; y < y1; y++) m.data.fill(255, y * width + x0, y * width + x1);
  return m;
}

export function invertMask(m: Mask): Mask {
  const out = emptyMask(m.width, m.height);
  for (let i = 0; i < m.data.length; i++) out.data[i] = 255 - m.data[i];
  return out;
}

export function maskCoverage(m: Mask): number {
  let s = 0;
  for (let i = 0; i < m.data.length; i++) s += m.data[i];
  return s / (255 * m.data.length);
}

/** Softens a mask's edge by blurring it. */
export function featherMask(m: Mask, radius: number): Mask {
  if (radius <= 0) return { ...m, data: new Uint8Array(m.data) };
  const px: Pixels = { width: m.width, height: m.height, data: new Uint8ClampedArray(m.width * m.height * 4) };
  for (let i = 0; i < m.data.length; i++) px.data[i * 4 + 3] = m.data[i];
  const b = blur(px, radius);
  const out = emptyMask(m.width, m.height);
  for (let i = 0; i < out.data.length; i++) out.data[i] = b.data[i * 4 + 3];
  return out;
}

const colourDistance = (d: Uint8ClampedArray, i: number, r: number, g: number, b: number) => {
  const dr = d[i] - r, dg = d[i + 1] - g, db = d[i + 2] - b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
};

/**
 * Magic-wand selection: pixels whose colour is within `tolerance` (0..100 % of the RGB range) of
 * the seed pixel, either connected to it (`contiguous`) or anywhere in the image.
 */
export function selectByColour(src: Pixels, sx: number, sy: number, tolerance: number, contiguous = true): Mask {
  const { width: w, height: h, data: d } = src;
  const x0 = clamp(Math.floor(sx), 0, w - 1), y0 = clamp(Math.floor(sy), 0, h - 1);
  const s = (y0 * w + x0) * 4;
  return floodFrom(src, [[x0, y0]], [d[s], d[s + 1], d[s + 2]], tolerance, contiguous);
}

function floodFrom(src: Pixels, seeds: [number, number][], ref: [number, number, number], tolerance: number, contiguous: boolean): Mask {
  const { width: w, height: h, data: d } = src;
  const limit = (clamp(tolerance, 0, 100) / 100) * 441.68; // max RGB distance
  const m = emptyMask(w, h);
  const ok = (p: number) => d[p * 4 + 3] > 0 && colourDistance(d, p * 4, ref[0], ref[1], ref[2]) <= limit;
  if (!contiguous) {
    for (let p = 0; p < w * h; p++) if (ok(p)) m.data[p] = 255;
    return m;
  }
  const stack: number[] = [];
  for (const [x, y] of seeds) { const p = y * w + x; if (!m.data[p] && ok(p)) { m.data[p] = 255; stack.push(p); } }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p - x) / w;
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const q of nb) if (q >= 0 && !m.data[q] && ok(q)) { m.data[q] = 255; stack.push(q); }
  }
  return m;
}

/**
 * Finds a plain background: the median colour of the image border, flood-filled inward from every
 * border pixel within `tolerance`. Works for photos on a plain, contrasting backdrop only; it does
 * not recognise people or objects.
 */
export function backgroundMask(src: Pixels, tolerance = 12): { mask: Mask; colour: [number, number, number]; uniformity: number } {
  const { width: w, height: h, data: d } = src;
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const med = (ch: number) => {
    const v = border.map((p) => d[p * 4 + ch]).sort((a, b) => a - b);
    return v[v.length >> 1];
  };
  const colour: [number, number, number] = [med(0), med(1), med(2)];
  const limit = (tolerance / 100) * 441.68;
  const seeds = border.filter((p) => colourDistance(d, p * 4, ...colour) <= limit).map((p) => [p % w, Math.floor(p / w)] as [number, number]);
  return { mask: floodFrom(src, seeds, colour, tolerance, true), colour, uniformity: seeds.length / border.length };
}

/** Blends `processed` over `original` by the mask weight. */
export function applyMasked(original: Pixels, processed: Pixels, m: Mask): Pixels {
  const out = clone(original);
  for (let p = 0; p < m.data.length; p++) {
    const t = m.data[p] / 255;
    if (t === 0) continue;
    const i = p * 4;
    for (let c = 0; c < 4; c++) out.data[i + c] = original.data[i + c] + (processed.data[i + c] - original.data[i + c]) * t;
  }
  return out;
}

/** Multiplies alpha by (1 − mask): masked pixels become transparent. */
export function eraseMasked(src: Pixels, m: Mask): Pixels {
  const out = clone(src);
  for (let p = 0; p < m.data.length; p++) out.data[p * 4 + 3] = (src.data[p * 4 + 3] * (255 - m.data[p])) / 255;
  return out;
}

/** Paints a soft round dab into a mask (value 255 adds, 0 removes). */
export function dabMask(m: Mask, cx: number, cy: number, radius: number, value: 0 | 255, hardness = 0.7): void {
  const r = Math.max(0.5, radius);
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(m.width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(m.height - 1, Math.ceil(cy + r));
  const inner = r * clamp(hardness, 0, 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (dist > r) continue;
    const w = dist <= inner ? 1 : 1 - (dist - inner) / Math.max(r - inner, 1e-6);
    const p = y * m.width + x;
    m.data[p] = value === 255 ? Math.max(m.data[p], Math.round(255 * w)) : Math.min(m.data[p], Math.round(255 * (1 - w)));
  }
}

/** Paints a soft round dab of colour into pixels (alpha-composited). */
export function dabPaint(p: Pixels, cx: number, cy: number, radius: number, rgba: [number, number, number, number], hardness = 0.8): void {
  const r = Math.max(0.5, radius);
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(p.width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(p.height - 1, Math.ceil(cy + r));
  const inner = r * clamp(hardness, 0, 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (dist > r) continue;
    const w = (dist <= inner ? 1 : 1 - (dist - inner) / Math.max(r - inner, 1e-6)) * (rgba[3] / 255);
    const i = (y * p.width + x) * 4;
    const da = p.data[i + 3] / 255;
    const oa = w + da * (1 - w);
    if (oa <= 0) continue;
    for (let c = 0; c < 3; c++) p.data[i + c] = (rgba[c] * w + p.data[i + c] * da * (1 - w)) / oa;
    p.data[i + 3] = oa * 255;
  }
}

/** Points along a stroke, spaced so dabs overlap. */
export function strokePoints(x0: number, y0: number, x1: number, y1: number, spacing: number): [number, number][] {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(spacing, 0.5)));
  const pts: [number, number][] = [];
  for (let i = 1; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  return pts;
}

// ---------------------------------------------------------------- geometry

export function crop(src: Pixels, r: Rect): Pixels {
  const x = clamp(Math.round(r.x), 0, src.width - 1), y = clamp(Math.round(r.y), 0, src.height - 1);
  const w = clamp(Math.round(r.w), 1, src.width - x), h = clamp(Math.round(r.h), 1, src.height - y);
  const out = blank(w, h);
  for (let row = 0; row < h; row++) out.data.set(src.data.subarray(((y + row) * src.width + x) * 4, ((y + row) * src.width + x + w) * 4), row * w * 4);
  return out;
}

/** Rotates by quarter turns clockwise. */
export function rotate90(src: Pixels, turns: number): Pixels {
  const t = ((Math.round(turns) % 4) + 4) % 4;
  if (t === 0) return clone(src);
  const { width: w, height: h } = src;
  const out = t === 2 ? blank(w, h) : blank(h, w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx: number, ny: number;
    if (t === 1) { nx = h - 1 - y; ny = x; } else if (t === 2) { nx = w - 1 - x; ny = h - 1 - y; } else { nx = y; ny = w - 1 - x; }
    out.data.set(src.data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (ny * out.width + nx) * 4);
  }
  return out;
}

export function flip(src: Pixels, axis: "horizontal" | "vertical"): Pixels {
  const { width: w, height: h } = src;
  const out = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = axis === "horizontal" ? w - 1 - x : x, ny = axis === "vertical" ? h - 1 - y : y;
    out.data.set(src.data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (ny * w + nx) * 4);
  }
  return out;
}

const cubic = (t: number) => {
  // Catmull-Rom (a = -0.5)
  const a = Math.abs(t);
  if (a <= 1) return 1.5 * a ** 3 - 2.5 * a ** 2 + 1;
  if (a < 2) return -0.5 * a ** 3 + 2.5 * a ** 2 - 4 * a + 2;
  return 0;
};

/**
 * Resamples to a new size. Downscaling averages the covered source area (no aliasing); upscaling uses
 * bicubic interpolation, which makes the picture larger and smoother but cannot add real detail.
 */
export function resize(src: Pixels, width: number, height: number): Pixels {
  checkSize(width, height);
  const out = blank(width, height);
  const sx = src.width / width, sy = src.height / height;
  if (sx >= 1 && sy >= 1) {
    for (let y = 0; y < height; y++) {
      const y0 = y * sy, y1 = y0 + sy;
      for (let x = 0; x < width; x++) {
        const x0 = x * sx, x1 = x0 + sx;
        const acc = [0, 0, 0, 0];
        let wsum = 0;
        for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) {
          const wy = Math.min(yy + 1, y1) - Math.max(yy, y0);
          for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
            const wx = Math.min(xx + 1, x1) - Math.max(xx, x0);
            const wgt = wx * wy, i = (Math.min(yy, src.height - 1) * src.width + Math.min(xx, src.width - 1)) * 4;
            const al = src.data[i + 3];
            // Premultiply so transparent pixels don't darken edges.
            acc[0] += src.data[i] * al * wgt; acc[1] += src.data[i + 1] * al * wgt; acc[2] += src.data[i + 2] * al * wgt; acc[3] += al * wgt;
            wsum += wgt;
          }
        }
        const o = (y * width + x) * 4;
        const a = acc[3];
        out.data[o] = a ? acc[0] / a : 0; out.data[o + 1] = a ? acc[1] / a : 0; out.data[o + 2] = a ? acc[2] / a : 0; out.data[o + 3] = a / wsum;
      }
    }
    return out;
  }
  for (let y = 0; y < height; y++) {
    const fy = (y + 0.5) * sy - 0.5, iy = Math.floor(fy);
    for (let x = 0; x < width; x++) {
      const fx = (x + 0.5) * sx - 0.5, ix = Math.floor(fx);
      const acc = [0, 0, 0, 0];
      let wsum = 0;
      for (let m = -1; m <= 2; m++) {
        const wy = sy < 1 ? cubic(fy - (iy + m)) : 1;
        const yy = clamp(iy + m, 0, src.height - 1);
        for (let n = -1; n <= 2; n++) {
          const wgt = wy * (sx < 1 ? cubic(fx - (ix + n)) : 1);
          const i = (yy * src.width + clamp(ix + n, 0, src.width - 1)) * 4;
          for (let c = 0; c < 4; c++) acc[c] += src.data[i + c] * wgt;
          wsum += wgt;
        }
      }
      const o = (y * width + x) * 4;
      for (let c = 0; c < 4; c++) out.data[o + c] = acc[c] / wsum;
    }
  }
  return out;
}

/** Fits (w, h) inside (maxW, maxH) keeping the aspect ratio; never enlarges unless `enlarge`. */
export function fitSize(w: number, h: number, maxW: number, maxH: number, enlarge = false): { width: number; height: number } {
  let k = Math.min(maxW / w, maxH / h);
  if (!enlarge) k = Math.min(k, 1);
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim());
  if (!m) return null;
  const s = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
