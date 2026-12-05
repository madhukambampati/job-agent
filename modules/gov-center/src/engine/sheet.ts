/** Print sheets: several copies of a photo on one standard print, with cut guides. */

export type SheetName = "4x6" | "a4" | "a6";

/** Paper sizes in millimetres, portrait. */
export const SHEETS: Record<SheetName, { label: string; widthMm: number; heightMm: number }> = {
  "4x6": { label: "4 × 6 inch photo print (102 × 152 mm)", widthMm: 101.6, heightMm: 152.4 },
  a6: { label: "A6 (105 × 148 mm)", widthMm: 105, heightMm: 148 },
  a4: { label: "A4 (210 × 297 mm)", widthMm: 210, heightMm: 297 },
};

export interface SheetLayout {
  /** Sheet size in pixels. */
  width: number;
  height: number;
  /** Top-left corner of each copy in pixels; each copy is photoW × photoH. */
  copies: { x: number; y: number }[];
  photoW: number;
  photoH: number;
  /** True when the copies were turned 90° to fit more. */
  rotated: boolean;
}

const px = (mm: number, dpi: number) => Math.round((mm / 25.4) * dpi);

/**
 * Lays out as many copies as fit (up to `max`), with `gapMm` between copies and a `marginMm`
 * border, centred on the sheet. Photos are never scaled: each copy prints at its exact size.
 */
export function layoutSheet(photoWmm: number, photoHmm: number, sheet: SheetName, dpi = 300, o: { gapMm?: number; marginMm?: number; max?: number } = {}): SheetLayout {
  const { gapMm = 3, marginMm = 5, max = 40 } = o;
  const s = SHEETS[sheet];
  const fit = (w: number, h: number) => ({
    cols: Math.max(0, Math.floor((s.widthMm - 2 * marginMm + gapMm) / (w + gapMm))),
    rows: Math.max(0, Math.floor((s.heightMm - 2 * marginMm + gapMm) / (h + gapMm))),
  });
  const upright = fit(photoWmm, photoHmm);
  const turned = fit(photoHmm, photoWmm);
  const rotated = turned.cols * turned.rows > upright.cols * upright.rows;
  const { cols, rows } = rotated ? turned : upright;
  const [wmm, hmm] = rotated ? [photoHmm, photoWmm] : [photoWmm, photoHmm];
  const width = px(s.widthMm, dpi), height = px(s.heightMm, dpi);
  const photoW = px(wmm, dpi), photoH = px(hmm, dpi), gap = px(gapMm, dpi);
  const count = Math.min(max, cols * rows);
  const usedCols = Math.min(cols, count);
  const usedRows = Math.ceil(count / Math.max(1, usedCols));
  const x0 = Math.round((width - (usedCols * photoW + (usedCols - 1) * gap)) / 2);
  const y0 = Math.round((height - (usedRows * photoH + (usedRows - 1) * gap)) / 2);
  const copies: { x: number; y: number }[] = [];
  for (let k = 0; k < count; k++) copies.push({ x: x0 + (k % usedCols) * (photoW + gap), y: y0 + Math.floor(k / usedCols) * (photoH + gap) });
  return { width, height, copies, photoW, photoH, rotated };
}
