import { MAX_SIDE } from "./info";

export interface Size {
  width: number;
  height: number;
}

export type ResizeMode =
  /** Fit inside width × height, keeping proportions. */
  | { mode: "fit"; width: number; height: number }
  /** Exactly width × height; stretches if proportions differ. */
  | { mode: "exact"; width: number; height: number }
  /** Cover width × height and crop the overflow from the centre. */
  | { mode: "fill"; width: number; height: number }
  | { mode: "width"; width: number }
  | { mode: "height"; height: number }
  | { mode: "percent"; percent: number }
  /** Longest side becomes this many pixels. */
  | { mode: "long-edge"; size: number };

export interface ResizePlan {
  /** Size of the output image. */
  output: Size;
  /** Source rectangle to draw (the whole image except for "fill"). */
  source: { x: number; y: number; width: number; height: number };
  /** True when the plan was limited to avoid enlarging the image. */
  limitedByNoUpscale: boolean;
  /** True when the plan was limited by the browser's maximum canvas side. */
  limitedByMaxSide: boolean;
}

const clampSide = (n: number) => Math.max(1, Math.round(n));

/** Works out output size and source crop for a resize. Pure; used by the resizer, compressor and converter. */
export function planResize(src: Size, r: ResizeMode, noUpscale = true): ResizePlan {
  const { width: w, height: h } = src;
  let out: Size;
  let source = { x: 0, y: 0, width: w, height: h };
  switch (r.mode) {
    case "fit": {
      const s = Math.min(r.width / w, r.height / h);
      out = { width: w * s, height: h * s };
      break;
    }
    case "exact":
      out = { width: r.width, height: r.height };
      break;
    case "fill": {
      const s = Math.max(r.width / w, r.height / h);
      const cw = r.width / s, ch = r.height / s;
      source = { x: (w - cw) / 2, y: (h - ch) / 2, width: cw, height: ch };
      out = { width: r.width, height: r.height };
      break;
    }
    case "width":
      out = { width: r.width, height: (h * r.width) / w };
      break;
    case "height":
      out = { width: (w * r.height) / h, height: r.height };
      break;
    case "percent":
      out = { width: (w * r.percent) / 100, height: (h * r.percent) / 100 };
      break;
    case "long-edge": {
      const s = r.size / Math.max(w, h);
      out = { width: w * s, height: h * s };
      break;
    }
  }
  let limitedByNoUpscale = false;
  if (noUpscale && (out.width > source.width + 0.5 || out.height > source.height + 0.5)) {
    const s = Math.min(source.width / out.width, source.height / out.height);
    out = { width: out.width * s, height: out.height * s };
    limitedByNoUpscale = true;
  }
  let limitedByMaxSide = false;
  if (out.width > MAX_SIDE || out.height > MAX_SIDE) {
    const s = MAX_SIDE / Math.max(out.width, out.height);
    out = { width: out.width * s, height: out.height * s };
    limitedByMaxSide = true;
  }
  return { output: { width: clampSide(out.width), height: clampSide(out.height) }, source, limitedByNoUpscale, limitedByMaxSide };
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Keeps a crop rectangle inside the image, at least 1×1, in whole pixels. */
export function clampRect(r: Rect, img: Size): Rect {
  const width = Math.max(1, Math.min(Math.round(r.width), img.width));
  const height = Math.max(1, Math.min(Math.round(r.height), img.height));
  const x = Math.max(0, Math.min(Math.round(r.x), img.width - width));
  const y = Math.max(0, Math.min(Math.round(r.y), img.height - height));
  return { x, y, width, height };
}

/** Largest centred rectangle with the given aspect ratio (width / height). */
export function centredAspectRect(img: Size, aspect: number): Rect {
  let width = img.width, height = width / aspect;
  if (height > img.height) {
    height = img.height;
    width = height * aspect;
  }
  return clampRect({ x: (img.width - width) / 2, y: (img.height - height) / 2, width, height }, img);
}

/** Resizes a crop rectangle to an aspect ratio, keeping its centre, then fits it in the image. */
export function withAspect(r: Rect, aspect: number, img: Size): Rect {
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  let width = r.width, height = width / aspect;
  if (height > img.height || height > r.height * 4) {
    height = Math.min(r.height, img.height);
    width = height * aspect;
  }
  if (width > img.width) {
    width = img.width;
    height = width / aspect;
  }
  return clampRect({ x: cx - width / 2, y: cy - height / 2, width, height }, img);
}

export type Rotation = 0 | 90 | 180 | 270;

export interface Transform {
  /** Clockwise rotation. */
  rotate: Rotation;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

export const IDENTITY: Transform = { rotate: 0, flipHorizontal: false, flipVertical: false };

export function rotatedSize(s: Size, rotate: Rotation): Size {
  return rotate === 90 || rotate === 270 ? { width: s.height, height: s.width } : { ...s };
}

/**
 * Canvas matrix (a, b, c, d, e, f) that draws a w×h image with the transform applied
 * (clockwise rotation, then flips in the displayed axes), into a canvas of rotatedSize.
 */
export function transformMatrix(s: Size, t: Transform): [number, number, number, number, number, number] {
  const { width: w, height: h } = s;
  const dest = rotatedSize(s, t.rotate);
  const fx = t.flipHorizontal ? -1 : 1, fy = t.flipVertical ? -1 : 1;
  const ex = t.flipHorizontal ? dest.width : 0, ey = t.flipVertical ? dest.height : 0;
  // Rotation (clockwise) mapping source (x, y) to destination.
  const rot: Record<Rotation, [number, number, number, number, number, number]> = {
    0: [1, 0, 0, 1, 0, 0],
    90: [0, 1, -1, 0, h, 0],
    180: [-1, 0, 0, -1, w, h],
    270: [0, -1, 1, 0, 0, w],
  };
  const [a, b, c, d, e, f] = rot[t.rotate];
  return [a * fx, b * fy, c * fx, d * fy, e * fx + ex, f * fy + ey];
}

/** Applies a transform matrix to a point; exported for tests. */
export const applyMatrix = (m: readonly number[], x: number, y: number) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

/** Adds a rotation step, keeping the result in 0–270. */
export const rotateBy = (r: Rotation, by: number): Rotation => ((((r + by) % 360) + 360) % 360) as Rotation;

/** Turn the current preview, carrying any previous reflection around with it. */
export const quarterTurn = (t: Transform, by: -90 | 90): Transform => ({
  rotate: rotateBy(t.rotate, by), flipHorizontal: t.flipVertical, flipVertical: t.flipHorizontal,
});

/** Print size in centimetres and inches at a DPI. */
export function printSize(s: Size, dpi: number) {
  const inW = s.width / dpi, inH = s.height / dpi;
  return { inches: { width: inW, height: inH }, cm: { width: inW * 2.54, height: inH * 2.54 } };
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** "4:3", "16:9", or a decimal ratio when the reduced fraction is unwieldy. */
export function aspectLabel(s: Size): string {
  const g = gcd(s.width, s.height);
  const a = s.width / g, b = s.height / g;
  return a <= 50 && b <= 50 ? `${a}:${b}` : `${(s.width / s.height).toFixed(2)}:1`;
}
