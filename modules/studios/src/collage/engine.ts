/** Collage layout maths: cells as fractions of the canvas, turned into exact pixel rectangles. */

export interface Cell { x: number; y: number; w: number; h: number }
export interface Layout { id: string; label: string; cells: Cell[] }

const grid = (cols: number, rows: number): Cell[] => {
  const out: Cell[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: c / cols, y: r / rows, w: 1 / cols, h: 1 / rows });
  return out;
};

export const LAYOUTS: Layout[] = [
  { id: "2-side", label: "2 side by side", cells: grid(2, 1) },
  { id: "2-stack", label: "2 stacked", cells: grid(1, 2) },
  { id: "3-row", label: "3 in a row", cells: grid(3, 1) },
  { id: "3-feature-left", label: "1 large + 2", cells: [{ x: 0, y: 0, w: 2 / 3, h: 1 }, { x: 2 / 3, y: 0, w: 1 / 3, h: 0.5 }, { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 }] },
  { id: "3-feature-top", label: "1 wide + 2", cells: [{ x: 0, y: 0, w: 1, h: 0.6 }, { x: 0, y: 0.6, w: 0.5, h: 0.4 }, { x: 0.5, y: 0.6, w: 0.5, h: 0.4 }] },
  { id: "4-grid", label: "2 × 2 grid", cells: grid(2, 2) },
  { id: "4-feature", label: "1 large + 3", cells: [{ x: 0, y: 0, w: 1, h: 2 / 3 }, ...[0, 1, 2].map((i) => ({ x: i / 3, y: 2 / 3, w: 1 / 3, h: 1 / 3 }))] },
  { id: "5-mosaic", label: "5 mosaic", cells: [{ x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.5, w: 1 / 3, h: 0.5 }, { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5 }, { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 }] },
  { id: "6-grid", label: "3 × 2 grid", cells: grid(3, 2) },
  { id: "9-grid", label: "3 × 3 grid", cells: grid(3, 3) },
];

export function layoutById(id: string): Layout | undefined {
  return LAYOUTS.find((l) => l.id === id);
}

/**
 * Pixel rectangles for each cell. Neighbouring cells are separated by exactly `gap` pixels and the
 * outer edge by `padding`; edges are rounded once so cells tile without seams or overlaps.
 */
export function cellRects(layout: Layout, width: number, height: number, gap: number, padding: number): Cell[] {
  const iw = width - 2 * padding, ih = height - 2 * padding;
  if (iw <= 0 || ih <= 0) throw new RangeError("The padding is larger than the collage.");
  const half = gap / 2;
  return layout.cells.map((c) => {
    const left = c.x <= 1e-9 ? 0 : half, right = c.x + c.w >= 1 - 1e-9 ? 0 : half;
    const top = c.y <= 1e-9 ? 0 : half, bottom = c.y + c.h >= 1 - 1e-9 ? 0 : half;
    const x0 = Math.round(padding + c.x * iw + left), x1 = Math.round(padding + (c.x + c.w) * iw - right);
    const y0 = Math.round(padding + c.y * ih + top), y1 = Math.round(padding + (c.y + c.h) * ih - bottom);
    if (x1 - x0 < 1 || y1 - y0 < 1) throw new RangeError("The gap is too large for this collage size.");
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
}

/**
 * The part of a source image to draw so it fills a cell without stretching ("cover"), centred on a
 * focus point (0..1 in each direction) and optionally zoomed in (zoom ≥ 1).
 */
export function coverSource(srcW: number, srcH: number, cellW: number, cellH: number, focusX = 0.5, focusY = 0.5, zoom = 1): Cell {
  const z = Math.max(1, zoom);
  const scale = Math.max(cellW / srcW, cellH / srcH) * z;
  const w = Math.min(srcW, cellW / scale), h = Math.min(srcH, cellH / scale);
  const x = Math.min(Math.max(focusX * srcW - w / 2, 0), srcW - w);
  const y = Math.min(Math.max(focusY * srcH - h / 2, 0), srcH - h);
  return { x, y, w, h };
}

/** Common output sizes for collages. */
export const COLLAGE_SIZES = [
  { id: "square", label: "Square 1080 × 1080", w: 1080, h: 1080 },
  { id: "portrait", label: "Portrait 1080 × 1350", w: 1080, h: 1350 },
  { id: "story", label: "Story 1080 × 1920", w: 1080, h: 1920 },
  { id: "landscape", label: "Landscape 1920 × 1080", w: 1920, h: 1080 },
  { id: "print-4x6", label: "4 × 6 in print (300 DPI)", w: 1800, h: 1200 },
  { id: "a4", label: "A4 portrait (150 DPI)", w: 1240, h: 1754 },
] as const;
