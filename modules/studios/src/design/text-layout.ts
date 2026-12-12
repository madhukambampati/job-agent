import { bounds, fontCss, wrapText, type Element } from "./model";

export type TextElement = Extract<Element, { type: "text" }>;
type Measure = (font: string, text: string) => number;

export function textLayout(e: TextElement, measure?: Measure) {
  const font = `${e.italic ? "italic " : ""}${e.weight} ${e.size}px ${fontCss(e.font)}`;
  const width = (s: string) => (measure ? measure(font, s) : s.length * e.size * 0.55) + s.length * e.letterSpacing;
  const lines = wrapText(e.text, e.w, e.size, e.letterSpacing, width);
  return { lines, height: lines.length * e.size * e.lineHeight, width: Math.max(0, ...lines.map(width)) };
}

export function textOverflows(e: TextElement, measure?: Measure) {
  const layout = textLayout(e, measure);
  return layout.width > e.w + 0.5 || layout.height > e.h + 0.5;
}

/** Shrinks only; never changes the user's words or the existing box. */
export function fitTextSize(e: TextElement, measure?: Measure): number {
  let low = 1, high = Math.floor(e.size), best = 1;
  while (low <= high) {
    const size = Math.floor((low + high) / 2);
    if (textOverflows({ ...e, size }, measure)) high = size - 1;
    else { best = size; low = size + 1; }
  }
  return best;
}

/** Advisory: ignore intentional enclosing backgrounds; report partial decoration intersections. */
export function textCollisions(e: TextElement, elements: Element[]): string[] {
  const a = bounds(e);
  return elements.filter(other => {
    if (other.id === e.id || other.hidden || other.opacity === 0 || other.type === "text" || other.type === "image") return false;
    const b = bounds(other);
    const contains = b.x <= a.x && b.y <= a.y && b.x + b.w >= a.x + a.w && b.y + b.h >= a.y + a.h;
    return !contains && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + Math.max(b.h, "strokeWidth" in other ? other.strokeWidth : 0) && a.y + a.h > b.y;
  }).map(x => x.name);
}
