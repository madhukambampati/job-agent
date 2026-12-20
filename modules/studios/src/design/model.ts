/**
 * Design Studio document model: pages of positioned elements, an undo/redo history, alignment,
 * snapping, grouping and SVG output. Pure TypeScript, tested in Node.
 */

export type Align = "left" | "center" | "right";

interface Base {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, clockwise, about the element's centre. */
  rotation: number;
  /** 0..1 */
  opacity: number;
  locked?: boolean;
  hidden?: boolean;
  groupId?: string;
}

export type Element =
  | (Base & { type: "rect"; fill: string; stroke: string; strokeWidth: number; radius: number })
  | (Base & { type: "ellipse"; fill: string; stroke: string; strokeWidth: number })
  | (Base & { type: "line"; stroke: string; strokeWidth: number })
  | (Base & { type: "text"; text: string; font: FontId; size: number; weight: 400 | 700; italic: boolean; align: Align; color: string; lineHeight: number; letterSpacing: number })
  | (Base & { type: "image"; src: string; fit: "cover" | "contain" });

export type ElementType = Element["type"];

export interface Page {
  id: string;
  background: string;
  elements: Element[];
}

export interface Doc {
  version: 1;
  title: string;
  width: number;
  height: number;
  pages: Page[];
}

/** System font stacks only: nothing is downloaded, and exported SVGs render with the viewer's fonts. */
export const FONTS = [
  { id: "sans", label: "Sans serif", css: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif" },
  { id: "serif", label: "Serif", css: "Georgia, 'Times New Roman', 'Noto Serif', serif" },
  { id: "mono", label: "Monospace", css: "ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', monospace" },
  { id: "rounded", label: "Rounded", css: "ui-rounded, 'Hiragino Maru Gothic ProN', Quicksand, Nunito, system-ui, sans-serif" },
  { id: "condensed", label: "Condensed", css: "'Arial Narrow', 'Roboto Condensed', 'Liberation Sans Narrow', sans-serif-condensed, sans-serif" },
  { id: "script", label: "Handwriting", css: "'Segoe Script', 'Brush Script MT', 'Comic Sans MS', cursive" },
] as const;
export type FontId = (typeof FONTS)[number]["id"];
export const fontCss = (id: FontId) => (FONTS.find((f) => f.id === id) ?? FONTS[0]).css;

/** Original colour palettes. */
export const PALETTES: { name: string; colors: string[] }[] = [
  { name: "Ink and paper", colors: ["#111827", "#374151", "#9ca3af", "#f3f4f6", "#ffffff"] },
  { name: "Marigold", colors: ["#7c2d12", "#ea580c", "#f59e0b", "#fde68a", "#fffbeb"] },
  { name: "Peacock", colors: ["#042f2e", "#0f766e", "#14b8a6", "#99f6e4", "#f0fdfa"] },
  { name: "Lotus", colors: ["#500724", "#be185d", "#f472b6", "#fbcfe8", "#fdf2f8"] },
  { name: "Monsoon", colors: ["#0c1e3e", "#1d4ed8", "#60a5fa", "#bfdbfe", "#eff6ff"] },
  { name: "Henna", colors: ["#3f2a14", "#7c4a1e", "#b7791f", "#e9d8a6", "#fefae0"] },
  { name: "Forest", colors: ["#052e16", "#166534", "#4ade80", "#bbf7d0", "#f0fdf4"] },
  { name: "Royal", colors: ["#1e1b4b", "#4338ca", "#a78bfa", "#fcd34d", "#fef9c3"] },
];

export const MAX_ELEMENTS = 500;
export const MAX_PAGES = 30;
export const MAX_SIDE = 8000;
export const HISTORY_LIMIT = 100;

let counter = 0;
export function newId(prefix = "el"): string {
  counter = (counter + 1) % 1e9;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function blankDoc(width = 1080, height = 1080, title = "Untitled design"): Doc {
  return { version: 1, title, width, height, pages: [{ id: newId("page"), background: "#ffffff", elements: [] }] };
}

// ---------------------------------------------------------------- element factories

const base = (name: string, x: number, y: number, w: number, h: number): Base => ({ id: newId(), name, x, y, w, h, rotation: 0, opacity: 1 });

export function makeElement(type: ElementType, doc: Pick<Doc, "width" | "height">, extra: Partial<Element> = {}): Element {
  const s = Math.min(doc.width, doc.height);
  const w = Math.round(s * 0.4), h = Math.round(s * 0.25);
  const x = Math.round((doc.width - w) / 2), y = Math.round((doc.height - h) / 2);
  let el: Element;
  switch (type) {
    case "rect": el = { ...base("Rectangle", x, y, w, h), type, fill: "#0f766e", stroke: "#000000", strokeWidth: 0, radius: 0 }; break;
    case "ellipse": el = { ...base("Ellipse", x, y, h, h), type, fill: "#f59e0b", stroke: "#000000", strokeWidth: 0 }; break;
    case "line": el = { ...base("Line", x, y + h / 2, w, 0), type, stroke: "#111827", strokeWidth: Math.max(2, Math.round(s / 200)) }; break;
    case "text": el = { ...base("Text", x, y, w, Math.round(s * 0.08)), type, text: "Your text", font: "sans", size: Math.round(s * 0.06), weight: 700, italic: false, align: "center", color: "#111827", lineHeight: 1.2, letterSpacing: 0 }; break;
    case "image": el = { ...base("Image", x, y, w, w), type, src: "", fit: "cover" }; break;
  }
  return { ...el, ...extra } as Element;
}

// ---------------------------------------------------------------- geometry

export interface Box { x: number; y: number; w: number; h: number }

/** Axis-aligned bounds of an element, including its rotation. */
export function bounds(e: Box & { rotation?: number }): Box {
  const r = (((e.rotation ?? 0) % 360) + 360) % 360;
  if (r === 0) return { x: e.x, y: e.y, w: e.w, h: e.h };
  const a = (r * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const w = e.w * c + e.h * s, h = e.w * s + e.h * c;
  return { x: e.x + e.w / 2 - w / 2, y: e.y + e.h / 2 - h / 2, w, h };
}

export function unionBounds(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Expands a selection to whole groups. */
export function expandToGroups(els: Element[], ids: string[]): string[] {
  const groups = new Set(els.filter((e) => ids.includes(e.id) && e.groupId).map((e) => e.groupId));
  return els.filter((e) => ids.includes(e.id) || (e.groupId && groups.has(e.groupId))).map((e) => e.id);
}

export type AlignEdge = "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom";

/**
 * Moves elements so the chosen edge lines up: with the page when one element (or one group) is
 * selected, otherwise with the selection's bounds.
 */
export function alignMoves(els: Element[], ids: string[], edge: AlignEdge, page: Box): Map<string, { dx: number; dy: number }> {
  const sel = els.filter((e) => ids.includes(e.id));
  const units = new Map<string, Element[]>();
  for (const e of sel) {
    const k = e.groupId ?? e.id;
    units.set(k, [...(units.get(k) ?? []), e]);
  }
  const target = units.size <= 1 ? page : unionBounds(sel.map(bounds))!;
  const moves = new Map<string, { dx: number; dy: number }>();
  for (const members of units.values()) {
    const b = unionBounds(members.map(bounds))!;
    let dx = 0, dy = 0;
    if (edge === "left") dx = target.x - b.x;
    if (edge === "hcenter") dx = target.x + target.w / 2 - (b.x + b.w / 2);
    if (edge === "right") dx = target.x + target.w - (b.x + b.w);
    if (edge === "top") dy = target.y - b.y;
    if (edge === "vcenter") dy = target.y + target.h / 2 - (b.y + b.h / 2);
    if (edge === "bottom") dy = target.y + target.h - (b.y + b.h);
    for (const m of members) moves.set(m.id, { dx, dy });
  }
  return moves;
}

/** Spaces three or more elements so the gaps between them are equal. */
export function distributeMoves(els: Element[], ids: string[], axis: "horizontal" | "vertical"): Map<string, { dx: number; dy: number }> {
  const sel = els.filter((e) => ids.includes(e.id)).map((e) => ({ e, b: bounds(e) }));
  const moves = new Map<string, { dx: number; dy: number }>();
  if (sel.length < 3) return moves;
  const h = axis === "horizontal";
  sel.sort((a, b) => (h ? a.b.x - b.b.x : a.b.y - b.b.y));
  const first = sel[0].b, last = sel[sel.length - 1].b;
  const span = h ? last.x + last.w - first.x : last.y + last.h - first.y;
  const total = sel.reduce((s, x) => s + (h ? x.b.w : x.b.h), 0);
  const gap = (span - total) / (sel.length - 1);
  let pos = h ? first.x : first.y;
  for (const { e, b } of sel) {
    const d = pos - (h ? b.x : b.y);
    moves.set(e.id, h ? { dx: d, dy: 0 } : { dx: 0, dy: d });
    pos += (h ? b.w : b.h) + gap;
  }
  return moves;
}

export interface Guide { axis: "x" | "y"; at: number }

/**
 * Snaps a moving box to the page edges and centre, other elements' edges and centres, and
 * optionally a grid. Returns the adjusted offset and the guide lines to draw.
 */
export function snapMove(moving: Box, others: Box[], page: Box, dx: number, dy: number, threshold: number, gridSize = 0): { dx: number; dy: number; guides: Guide[] } {
  const xs = [page.x, page.x + page.w / 2, page.x + page.w], ys = [page.y, page.y + page.h / 2, page.y + page.h];
  for (const o of others) { xs.push(o.x, o.x + o.w / 2, o.x + o.w); ys.push(o.y, o.y + o.h / 2, o.y + o.h); }
  const best = (edges: number[], targets: number[]) => {
    let hit: { d: number; at: number } | null = null;
    for (const e of edges) for (const t of targets) {
      const d = t - e;
      if (Math.abs(d) <= threshold && (!hit || Math.abs(d) < Math.abs(hit.d))) hit = { d, at: t };
    }
    return hit;
  };
  const nx = moving.x + dx, ny = moving.y + dy;
  const guides: Guide[] = [];
  let outDx = dx, outDy = dy;
  const hx = best([nx, nx + moving.w / 2, nx + moving.w], xs);
  if (hx) { outDx += hx.d; guides.push({ axis: "x", at: hx.at }); }
  else if (gridSize > 0) outDx = Math.round(nx / gridSize) * gridSize - moving.x;
  const hy = best([ny, ny + moving.h / 2, ny + moving.h], ys);
  if (hy) { outDy += hy.d; guides.push({ axis: "y", at: hy.at }); }
  else if (gridSize > 0) outDy = Math.round(ny / gridSize) * gridSize - moving.y;
  return { dx: outDx, dy: outDy, guides };
}

/** New box after dragging a resize handle; `keepRatio` holds the aspect ratio (Shift). */
export function resizeBox(b: Box, handle: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w", dx: number, dy: number, keepRatio: boolean, min = 1): Box {
  let { x, y, w, h } = b;
  if (handle.includes("e")) w = b.w + dx;
  if (handle.includes("w")) { w = b.w - dx; x = b.x + dx; }
  if (handle.includes("s")) h = b.h + dy;
  if (handle.includes("n")) { h = b.h - dy; y = b.y + dy; }
  if (keepRatio && b.w > 0 && b.h > 0 && handle.length === 2) {
    const k = Math.max(w / b.w, h / b.h);
    const nw = b.w * k, nh = b.h * k;
    if (handle.includes("w")) x = b.x + b.w - nw;
    if (handle.includes("n")) y = b.y + b.h - nh;
    w = nw; h = nh;
  }
  if (w < min) { if (handle.includes("w")) x -= min - w; w = min; }
  if (h < min) { if (handle.includes("n")) y -= min - h; h = min; }
  return { x, y, w, h };
}

// ---------------------------------------------------------------- history

export interface History { past: Doc[]; present: Doc; future: Doc[] }

export const initHistory = (doc: Doc): History => ({ past: [], present: doc, future: [] });

/** Records a new state (no-op when unchanged). */
export function commit(h: History, next: Doc): History {
  if (next === h.present) return h;
  const past = [...h.past, h.present];
  if (past.length > HISTORY_LIMIT) past.shift();
  return { past, present: next, future: [] };
}

/** Replaces the present state without recording (live dragging); pair with `commitFrom`. */
export const replace = (h: History, next: Doc): History => ({ ...h, present: next });

/** Records the change from `start` (the state when a drag began) to the present as one step. */
export function commitFrom(h: History, start: Doc): History {
  if (start === h.present) return h;
  const past = [...h.past, start];
  if (past.length > HISTORY_LIMIT) past.shift();
  return { past, present: h.present, future: [] };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

// ---------------------------------------------------------------- document edits (immutable)

export function updatePage(doc: Doc, pageIndex: number, fn: (p: Page) => Page): Doc {
  return { ...doc, pages: doc.pages.map((p, i) => (i === pageIndex ? fn(p) : p)) };
}

export function updateElements(doc: Doc, pageIndex: number, ids: string[], patch: (e: Element) => Partial<Element>): Doc {
  if (!doc.pages[pageIndex].elements.some(e => ids.includes(e.id) && !e.locked)) return doc;
  return updatePage(doc, pageIndex, (p) => ({ ...p, elements: p.elements.map((e) => (ids.includes(e.id) && !e.locked ? ({ ...e, ...patch(e) } as Element) : e)) }));
}

/** Only the Layers controls may change a locked layer's visibility or unlock it. */
export function toggleLayer(doc: Doc, pageIndex: number, id: string, key: "hidden" | "locked"): Doc {
  return updatePage(doc, pageIndex, p => ({
    ...p, elements: p.elements.map(e => e.id === id ? { ...e, [key]: !e[key] || undefined } : e),
  }));
}

export function moveElements(doc: Doc, pageIndex: number, moves: Map<string, { dx: number; dy: number }>): Doc {
  return updatePage(doc, pageIndex, (p) => ({
    ...p,
    elements: p.elements.map((e) => {
      const m = moves.get(e.id);
      return m && !e.locked ? { ...e, x: round2(e.x + m.dx), y: round2(e.y + m.dy) } : e;
    }),
  }));
}

export function addElement(doc: Doc, pageIndex: number, el: Element): Doc {
  if (doc.pages[pageIndex].elements.length >= MAX_ELEMENTS) throw new RangeError(`A page can hold up to ${MAX_ELEMENTS} elements.`);
  return updatePage(doc, pageIndex, (p) => ({ ...p, elements: [...p.elements, el] }));
}

export function removeElements(doc: Doc, pageIndex: number, ids: string[]): Doc {
  return updatePage(doc, pageIndex, (p) => ({ ...p, elements: p.elements.filter((e) => !ids.includes(e.id) || e.locked) }));
}

/** Copies elements with new ids, offset so the copy is visible; groups stay grouped in the copy. */
export function duplicateElements(doc: Doc, pageIndex: number, ids: string[], offset = 20): { doc: Doc; ids: string[] } {
  const groupMap = new Map<string, string>();
  const copies = doc.pages[pageIndex].elements.filter((e) => ids.includes(e.id)).map((e) => {
    const groupId = e.groupId ? (groupMap.get(e.groupId) ?? groupMap.set(e.groupId, newId("group")).get(e.groupId)) : undefined;
    return { ...e, id: newId(), x: e.x + offset, y: e.y + offset, name: `${e.name} copy`, groupId, locked: false } as Element;
  });
  let next = doc;
  for (const c of copies) next = addElement(next, pageIndex, c);
  return { doc: next, ids: copies.map((c) => c.id) };
}

export type Order = "forward" | "backward" | "front" | "back";

/** Changes stacking order; the selection keeps its internal order. */
export function reorder(doc: Doc, pageIndex: number, ids: string[], how: Order): Doc {
  return updatePage(doc, pageIndex, (p) => {
    const els = [...p.elements];
    const sel = els.filter((e) => ids.includes(e.id) && !e.locked);
    const rest = els.filter((e) => !sel.includes(e));
    if (!sel.length) return p;
    if (how === "front") return { ...p, elements: [...rest, ...sel] };
    if (how === "back") return { ...p, elements: [...sel, ...rest] };
    const out = [...els];
    const idx = (id: string) => out.findIndex((e) => e.id === id);
    const order = how === "forward" ? [...sel].reverse() : sel;
    for (const e of order) {
      const i = idx(e.id), j = how === "forward" ? i + 1 : i - 1;
      if (j < 0 || j >= out.length || ids.includes(out[j].id)) continue;
      [out[i], out[j]] = [out[j], out[i]];
    }
    return { ...p, elements: out };
  });
}

export function group(doc: Doc, pageIndex: number, ids: string[]): Doc {
  if (doc.pages[pageIndex].elements.filter(e => ids.includes(e.id) && !e.locked).length < 2) return doc;
  const g = newId("group");
  return updateElements(doc, pageIndex, ids, () => ({ groupId: g }));
}

export function ungroup(doc: Doc, pageIndex: number, ids: string[]): Doc {
  return updateElements(doc, pageIndex, ids, () => ({ groupId: undefined }));
}

export function addPage(doc: Doc, after: number, copyFrom?: number): Doc {
  if (doc.pages.length >= MAX_PAGES) throw new RangeError(`A design can have up to ${MAX_PAGES} pages.`);
  const src = copyFrom === undefined ? null : doc.pages[copyFrom];
  const page: Page = src
    ? { id: newId("page"), background: src.background, elements: src.elements.map((e) => ({ ...e, id: newId() }) as Element) }
    : { id: newId("page"), background: doc.pages[after]?.background ?? "#ffffff", elements: [] };
  const pages = [...doc.pages];
  pages.splice(after + 1, 0, page);
  return { ...doc, pages };
}

export function removePage(doc: Doc, index: number): Doc {
  if (doc.pages.length <= 1) return doc;
  return { ...doc, pages: doc.pages.filter((_, i) => i !== index) };
}

export function movePage(doc: Doc, from: number, to: number): Doc {
  if (to < 0 || to >= doc.pages.length) return doc;
  const pages = [...doc.pages];
  const [p] = pages.splice(from, 1);
  pages.splice(to, 0, p);
  return { ...doc, pages };
}

/** Changes the canvas size; with `scale`, content is scaled to fit and centred. */
export function resizeDoc(doc: Doc, width: number, height: number, scale: boolean): Doc {
  checkSide(width); checkSide(height);
  if (!scale) return { ...doc, width, height };
  const k = Math.min(width / doc.width, height / doc.height);
  const ox = (width - doc.width * k) / 2, oy = (height - doc.height * k) / 2;
  return {
    ...doc, width, height,
    pages: doc.pages.map((p) => ({
      ...p,
      elements: p.elements.map((e) => {
        const m = { ...e, x: round2(e.x * k + ox), y: round2(e.y * k + oy), w: round2(e.w * k), h: round2(e.h * k) } as Element;
        if (m.type === "text" && e.type === "text") m.size = round2(e.size * k);
        if ((m.type === "rect" || m.type === "ellipse" || m.type === "line") && "strokeWidth" in e) m.strokeWidth = round2(e.strokeWidth * k);
        if (m.type === "rect" && e.type === "rect") m.radius = round2(e.radius * k);
        return m;
      }),
    })),
  };
}

function checkSide(n: number) {
  if (!Number.isFinite(n) || n < 16 || n > MAX_SIDE) throw new RangeError(`Sides must be between 16 and ${MAX_SIDE} pixels.`);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- SVG output

export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
}

const num = (n: number) => String(Math.round(n * 100) / 100);

/** Text lines after wrapping to the box width, with a character-width estimate for the font size. */
export function wrapText(text: string, widthPx: number, size: number, letterSpacing = 0, measure?: (s: string) => number): string[] {
  const m = measure ?? ((s: string) => s.length * (size * 0.55 + letterSpacing));
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/(\s+)/).filter((w) => w.length);
    let line = "";
    for (const w of words) {
      const next = line + w;
      if (line && m(next.trimEnd()) > widthPx) { out.push(line.trimEnd()); line = w.trimStart(); }
      else line = next;
    }
    out.push(line.trimEnd());
  }
  return out;
}

function elementSvg(e: Element, measure?: (font: string, s: string) => number): string {
  if (e.hidden) return "";
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const attrs = [`opacity="${num(e.opacity)}"`];
  if (e.rotation) attrs.push(`transform="rotate(${num(e.rotation)} ${num(cx)} ${num(cy)})"`);
  const a = attrs.join(" ");
  const stroke = (c: string, w: number) => (w > 0 ? ` stroke="${escapeXml(c)}" stroke-width="${num(w)}"` : "");
  switch (e.type) {
    case "rect":
      return `<rect x="${num(e.x)}" y="${num(e.y)}" width="${num(e.w)}" height="${num(e.h)}" rx="${num(Math.min(e.radius, e.w / 2, e.h / 2))}" fill="${escapeXml(e.fill)}"${stroke(e.stroke, e.strokeWidth)} ${a}/>`;
    case "ellipse":
      return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(e.w / 2)}" ry="${num(e.h / 2)}" fill="${escapeXml(e.fill)}"${stroke(e.stroke, e.strokeWidth)} ${a}/>`;
    case "line":
      return `<line x1="${num(e.x)}" y1="${num(e.y + e.h / 2)}" x2="${num(e.x + e.w)}" y2="${num(e.y + e.h / 2)}" stroke="${escapeXml(e.stroke)}" stroke-width="${num(e.strokeWidth)}" stroke-linecap="round" ${a}/>`;
    case "image":
      if (!e.src) return `<rect x="${num(e.x)}" y="${num(e.y)}" width="${num(e.w)}" height="${num(e.h)}" fill="#e5e7eb" ${a}/>`;
      return `<image href="${escapeXml(e.src)}" x="${num(e.x)}" y="${num(e.y)}" width="${num(e.w)}" height="${num(e.h)}" preserveAspectRatio="${e.fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"}" ${a}/>`;
    case "text": {
      const css = fontCss(e.font);
      const lines = wrapText(e.text, e.w, e.size, e.letterSpacing, measure ? (s) => measure(`${e.italic ? "italic " : ""}${e.weight} ${e.size}px ${css}`, s) + s.length * e.letterSpacing : undefined);
      const anchor = e.align === "left" ? "start" : e.align === "right" ? "end" : "middle";
      const tx = e.align === "left" ? e.x : e.align === "right" ? e.x + e.w : cx;
      const lh = e.size * e.lineHeight;
      const spans = lines.map((l, i) => `<tspan x="${num(tx)}" y="${num(e.y + e.size * 0.9 + i * lh)}">${escapeXml(l) || " "}</tspan>`).join("");
      return `<text font-family="${escapeXml(css)}" font-size="${num(e.size)}" font-weight="${e.weight}"${e.italic ? ' font-style="italic"' : ""}${e.letterSpacing ? ` letter-spacing="${num(e.letterSpacing)}"` : ""} fill="${escapeXml(e.color)}" text-anchor="${anchor}" xml:space="preserve" ${a}>${spans}</text>`;
    }
  }
}

/** A standalone SVG for one page. `measure` (font, text) → width improves wrapping in the browser. */
export function pageToSvg(doc: Doc, pageIndex: number, measure?: (font: string, s: string) => number): string {
  const p = doc.pages[pageIndex];
  const body = p.elements.map((e) => elementSvg(e, measure)).join("\n  ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">\n  <title>${escapeXml(doc.title)}</title>\n  <rect width="100%" height="100%" fill="${escapeXml(p.background)}"/>\n  ${body}\n</svg>\n`;
}

// ---------------------------------------------------------------- opening saved projects safely

export class DocError extends Error {}

const COLOR = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|#[0-9a-f]{8}|transparent)$/i;
/** Only embedded raster images: an opened file can never make the page fetch anything. */
const IMAGE_SRC = /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i;
export const MAX_PROJECT_BYTES = 60 * 1024 * 1024;

export const isColor = (s: unknown): s is string => typeof s === "string" && COLOR.test(s);
export const isImageSrc = (s: unknown): s is string => typeof s === "string" && (s === "" || IMAGE_SRC.test(s));

/**
 * Validates a saved project file. Unknown fields are dropped, every value is type- and range-checked,
 * and images must be embedded PNG/JPEG/WebP/GIF data. Throws DocError with a plain message.
 */
export function parseDoc(text: string): Doc {
  if (text.length > MAX_PROJECT_BYTES) throw new DocError("This project file is larger than 60 MB.");
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new DocError("This isn't a Design Studio project file (it isn't valid JSON)."); }
  const o = raw as Record<string, unknown>;
  if (!o || typeof o !== "object" || o.format !== "design-studio") throw new DocError("This isn't a Design Studio project file.");
  if (o.version !== 1) throw new DocError("This project was saved by a newer version of the Design Studio.");
  const d = o.doc as Record<string, unknown>;
  const fin = (v: unknown, lo: number, hi: number, what: string) => {
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) throw new DocError(`The project has an invalid ${what}.`);
    return v;
  };
  const str = (v: unknown, max: number, what: string) => {
    if (typeof v !== "string" || v.length > max) throw new DocError(`The project has an invalid ${what}.`);
    return v;
  };
  const col = (v: unknown, what: string) => { if (!isColor(v)) throw new DocError(`The project has an invalid ${what} colour.`); return v; };
  if (!d || typeof d !== "object") throw new DocError("The project file is missing its design.");
  const width = fin(d.width, 16, MAX_SIDE, "width"), height = fin(d.height, 16, MAX_SIDE, "height");
  if (!Array.isArray(d.pages) || d.pages.length < 1 || d.pages.length > MAX_PAGES) throw new DocError("The project has an invalid number of pages.");
  const pages: Page[] = d.pages.map((pg: Record<string, unknown>) => {
    if (!pg || !Array.isArray(pg.elements) || pg.elements.length > MAX_ELEMENTS) throw new DocError("A page in the project is invalid.");
    return {
      id: newId("page"),
      background: col(pg.background, "background"),
      elements: pg.elements.map((r: Record<string, unknown>): Element => {
        const b: Base = {
          id: newId(), name: str(r.name ?? "Element", 100, "element name"),
          x: fin(r.x, -MAX_SIDE * 2, MAX_SIDE * 3, "position"), y: fin(r.y, -MAX_SIDE * 2, MAX_SIDE * 3, "position"),
          w: fin(r.w, 0, MAX_SIDE * 4, "size"), h: fin(r.h, 0, MAX_SIDE * 4, "size"),
          rotation: fin(r.rotation ?? 0, -360, 360, "rotation"), opacity: fin(r.opacity ?? 1, 0, 1, "opacity"),
          locked: r.locked === true || undefined, hidden: r.hidden === true || undefined,
          groupId: typeof r.groupId === "string" && /^[\w-]{1,80}$/.test(r.groupId) ? r.groupId : undefined,
        };
        switch (r.type) {
          case "rect": return { ...b, type: "rect", fill: col(r.fill, "fill"), stroke: col(r.stroke, "stroke"), strokeWidth: fin(r.strokeWidth, 0, 500, "stroke width"), radius: fin(r.radius ?? 0, 0, MAX_SIDE, "corner radius") };
          case "ellipse": return { ...b, type: "ellipse", fill: col(r.fill, "fill"), stroke: col(r.stroke, "stroke"), strokeWidth: fin(r.strokeWidth, 0, 500, "stroke width") };
          case "line": return { ...b, type: "line", stroke: col(r.stroke, "stroke"), strokeWidth: fin(r.strokeWidth, 0, 500, "stroke width") };
          case "text": {
            if (!FONTS.some((f) => f.id === r.font)) throw new DocError("The project uses an unknown font.");
            if (r.align !== "left" && r.align !== "center" && r.align !== "right") throw new DocError("The project has an invalid text alignment.");
            return { ...b, type: "text", text: str(r.text, 5000, "text"), font: r.font as FontId, size: fin(r.size, 1, 2000, "font size"), weight: r.weight === 700 ? 700 : 400, italic: r.italic === true, align: r.align, color: col(r.color, "text"), lineHeight: fin(r.lineHeight ?? 1.2, 0.5, 4, "line height"), letterSpacing: fin(r.letterSpacing ?? 0, -50, 200, "letter spacing") };
          }
          case "image":
            if (!isImageSrc(r.src)) throw new DocError("The project contains an image that isn't embedded PNG, JPEG, WebP or GIF data, so it wasn't opened.");
            return { ...b, type: "image", src: r.src, fit: r.fit === "contain" ? "contain" : "cover" };
          default: throw new DocError("The project contains an unknown element type.");
        }
      }),
    };
  });
  return { version: 1, title: str(d.title ?? "Untitled design", 200, "title"), width, height, pages };
}

export function serializeDoc(doc: Doc): string {
  return JSON.stringify({ format: "design-studio", version: 1, doc });
}
