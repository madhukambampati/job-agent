export interface PixelRect { x: number; y: number; width: number; height: number }
export type PercentRect = PixelRect;
export interface PatchPoint { x: number; y: number }
export type RepairMethod = "blend" | "patch";
export const MAX_REPAIR_PIXELS = 2_000_000;

export function areaError(area: PercentRect): string | null {
  if (![area.x, area.y, area.width, area.height].every(Number.isFinite) || area.x < 0 || area.y < 0 || area.width <= 0 || area.height <= 0 || area.x + area.width > 100.000001 || area.y + area.height > 100.000001) return "Keep the selected area inside the picture, with a positive width and height.";
  return null;
}

export function pixelRect(area: PercentRect, width: number, height: number): PixelRect {
  const error = areaError(area); if (error) throw new Error(error);
  const x = Math.floor(area.x * width / 100), y = Math.floor(area.y * height / 100);
  return { x, y, width: Math.min(width, Math.ceil((area.x + area.width) * width / 100)) - x, height: Math.min(height, Math.ceil((area.y + area.height) * height / 100)) - y };
}

export function validateRepair(width: number, height: number, box: PixelRect, source?: PatchPoint) {
  const { x, y, width: w, height: h } = box;
  if (![width, height, x, y, w, h].every(Number.isSafeInteger) || width < 1 || height < 1 || x < 0 || y < 0 || w < 1 || h < 1 || x + w > width || y + h > height) throw new Error("Select an area inside the picture.");
  if (w * h > MAX_REPAIR_PIXELS) throw new Error("Select a smaller area: up to 2 million pixels can be replaced at a time.");
  if (source) {
    if (![source.x, source.y].every(Number.isSafeInteger) || source.x < 0 || source.y < 0 || source.x + w > width || source.y + h > height) throw new Error("The clean patch must fit inside the picture.");
    if (source.x < x + w && source.x + w > x && source.y < y + h && source.y + h > y) throw new Error("Choose a clean patch outside the selected area.");
  } else if (x === 0 && y === 0 && w === width && h === height) throw new Error("Leave some clean background outside the selected area.");
}

/** Replaces selected pixels from clean surrounding edges or an explicitly selected donor patch.
 * This estimates missing colours; it cannot recover detail hidden by the original watermark. */
export function repairRegion(data: Uint8ClampedArray, width: number, height: number, box: PixelRect, source?: PatchPoint): Uint8ClampedArray {
  validateRepair(width, height, box, source);
  if (data.length !== width * height * 4) throw new Error("Invalid pixel buffer.");
  const out = new Uint8ClampedArray(data);
  const { x, y, width: w, height: h } = box;
  if (source) {
    for (let row = 0; row < h; row++) out.set(data.subarray(((source.y + row) * width + source.x) * 4, ((source.y + row) * width + source.x + w) * 4), ((y + row) * width + x) * 4);
    return out;
  }
  for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
    const l = x > 0 ? 1 / (col + 1) : 0, r = x + w < width ? 1 / (w - col) : 0;
    const t = y > 0 ? 1 / (row + 1) : 0, b = y + h < height ? 1 / (h - row) : 0;
    const weight = l + r + t + b;
    const li = ((y + row) * width + x - 1) * 4, ri = ((y + row) * width + x + w) * 4;
    const ti = ((y - 1) * width + x + col) * 4, bi = ((y + h) * width + x + col) * 4;
    for (let channel = 0; channel < 4; channel++) out[((y + row) * width + x + col) * 4 + channel] = ((l ? data[li + channel]! * l : 0) + (r ? data[ri + channel]! * r : 0) + (t ? data[ti + channel]! * t : 0) + (b ? data[bi + channel]! * b : 0)) / weight;
  }
  return out;
}
