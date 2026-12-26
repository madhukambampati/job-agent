import { useToolText } from "@platform/ui";
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { measureText } from "../browser";
import { bounds, expandToGroups, pageToSvg, resizeBox, snapMove, unionBounds, type Box, type Doc, type Element, type Guide } from "./model";

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

type Drag =
  | { kind: "move"; startX: number; startY: number; ids: string[]; boxes: Map<string, Box>; moving: Box }
  | { kind: "resize"; startX: number; startY: number; id: string; handle: Handle; box: Box; fontSize?: number }
  | { kind: "marquee"; startX: number; startY: number; x: number; y: number; additive: boolean };

/** Splits the page SVG into one string per element so each can be hit-tested. */
function elementMarkup(doc: Doc, page: number): Map<string, string> {
  const single: Doc = { ...doc, pages: [doc.pages[page]] };
  const out = new Map<string, string>();
  for (const e of doc.pages[page].elements) {
    const svg = pageToSvg({ ...single, pages: [{ ...single.pages[0], elements: [e] }] }, 0, measureText);
    const inner = svg.slice(svg.indexOf("/>", svg.indexOf('<rect width="100%"')) + 2, svg.lastIndexOf("</svg>")).trim();
    out.set(e.id, inner);
  }
  return out;
}

export function DesignCanvas({ doc, page, selection, setSelection, zoom, showGrid, gridSize, snap, onLive, onCommit, onKey }: {
  doc: Doc;
  page: number;
  selection: string[];
  setSelection: (ids: string[]) => void;
  zoom: number;
  showGrid: boolean;
  gridSize: number;
  snap: boolean;
  /** Called while dragging with the live document (not recorded). */
  onLive: (next: (d: Doc) => Doc) => void;
  /** Called once when a drag ends, to record it as one undo step. */
  onCommit: () => void;
  onKey: (e: React.KeyboardEvent) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const p = doc.pages[page];
  const markup = useMemo(() => elementMarkup(doc, page), [doc, page]);
  const tx = useToolText();
  const els = p.elements;
  const selected = els.filter((e) => selection.includes(e.id));
  const selBox = unionBounds(selected.filter((e) => !e.hidden).map(bounds));
  const single = selected.length === 1 ? selected[0] : null;
  const k = 1 / zoom; // screen-constant sizes in document units

  const toDoc = (ev: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
    return { x: pt.x, y: pt.y };
  };

  const startMove = (ev: RPointerEvent, e: Element) => {
    ev.stopPropagation();
    svgRef.current?.setPointerCapture(ev.pointerId);
    let ids = selection.includes(e.id) && !ev.shiftKey ? selection : expandToGroups(els, [e.id]);
    if (ev.shiftKey) ids = selection.includes(e.id) ? selection.filter((i) => !expandToGroups(els, [e.id]).includes(i)) : [...selection, ...expandToGroups(els, [e.id])];
    setSelection(ids);
    const movable = els.filter((x) => ids.includes(x.id) && !x.locked);
    if (!movable.length) return;
    const pt = toDoc(ev);
    setDrag({ kind: "move", startX: pt.x, startY: pt.y, ids: movable.map((x) => x.id), boxes: new Map(movable.map((x) => [x.id, { x: x.x, y: x.y, w: x.w, h: x.h }])), moving: unionBounds(movable.map(bounds))! });
  };

  const startResize = (ev: RPointerEvent, handle: Handle) => {
    ev.stopPropagation();
    if (!single || single.locked) return;
    svgRef.current?.setPointerCapture(ev.pointerId);
    const pt = toDoc(ev);
    setDrag({ kind: "resize", startX: pt.x, startY: pt.y, id: single.id, handle, box: { x: single.x, y: single.y, w: single.w, h: single.h }, fontSize: single.type === "text" ? single.size : undefined });
  };

  const onDown = (ev: RPointerEvent) => {
    if (ev.button !== 0) return;
    svgRef.current?.setPointerCapture(ev.pointerId);
    const pt = toDoc(ev);
    if (!ev.shiftKey) setSelection([]);
    setDrag({ kind: "marquee", startX: pt.x, startY: pt.y, x: pt.x, y: pt.y, additive: ev.shiftKey });
  };

  const onMove = (ev: RPointerEvent) => {
    if (!drag) return;
    const pt = toDoc(ev);
    const dx = pt.x - drag.startX, dy = pt.y - drag.startY;
    if (drag.kind === "move") {
      const others = els.filter((e) => !drag.ids.includes(e.id) && !e.hidden).map(bounds);
      const s = snap ? snapMove(drag.moving, others, { x: 0, y: 0, w: doc.width, h: doc.height }, dx, dy, 6 * k, showGrid ? gridSize : 0) : { dx, dy, guides: [] };
      setGuides(s.guides);
      onLive((d) => ({ ...d, pages: d.pages.map((pg, i) => i !== page ? pg : { ...pg, elements: pg.elements.map((e) => { const b = drag.boxes.get(e.id); return b ? { ...e, x: Math.round(b.x + s.dx), y: Math.round(b.y + s.dy) } : e; }) }) }));
    } else if (drag.kind === "resize") {
      const nb = resizeBox(drag.box, drag.handle, dx, dy, ev.shiftKey || (single?.type === "image" && drag.handle.length === 2), 4);
      const r = { x: Math.round(nb.x), y: Math.round(nb.y), w: Math.round(nb.w), h: Math.round(nb.h) };
      onLive((d) => ({ ...d, pages: d.pages.map((pg, i) => i !== page ? pg : { ...pg, elements: pg.elements.map((e) => {
        if (e.id !== drag.id) return e;
        if (e.type === "line") return { ...e, x: r.x, w: r.w };
        // Corner handles on text scale the type with the box.
        if (e.type === "text" && drag.fontSize && drag.handle.length === 2) return { ...e, ...r, size: Math.max(4, Math.round(drag.fontSize * (r.w / drag.box.w))) };
        return { ...e, ...r };
      }) }) }));
    } else {
      setDrag({ ...drag, x: pt.x, y: pt.y });
    }
  };

  const onUp = (ev: RPointerEvent) => {
    if (!drag) return;
    if (drag.kind === "marquee") {
      // The last move may not have rendered yet, so the end point comes from this event.
      const end = ev.type === "pointerup" ? toDoc(ev) : drag;
      const x0 = Math.min(drag.startX, end.x), x1 = Math.max(drag.startX, end.x), y0 = Math.min(drag.startY, end.y), y1 = Math.max(drag.startY, end.y);
      if (x1 - x0 > 3 || y1 - y0 > 3) {
        const hit = els.filter((e) => { const b = bounds(e); return !e.hidden && b.x >= x0 && b.y >= y0 && b.x + b.w <= x1 && b.y + b.h <= y1; }).map((e) => e.id);
        setSelection(expandToGroups(els, drag.additive ? [...selection, ...hit] : hit));
      }
    } else onCommit();
    setDrag(null);
    setGuides([]);
  };

  const handlePos = (b: Box, h: Handle) => ({
    x: h.includes("w") ? b.x : h.includes("e") ? b.x + b.w : b.x + b.w / 2,
    y: h.includes("n") ? b.y : h.includes("s") ? b.y + b.h : b.y + b.h / 2,
  });
  const showHandles = single && !single.locked && !single.rotation && !single.hidden;

  return (
    <div dir="ltr" className="overflow-auto rounded-xl border bg-[repeating-conic-gradient(#e5e7eb_0_25%,#f9fafb_0_50%)] bg-[length:20px_20px] p-4" style={{ maxHeight: "75vh" }}>
      <svg
        ref={svgRef}
        role="application"
        aria-label={tx("Design canvas, page {page} of {total}. Arrow keys move the selection; Delete removes it.", { page: page + 1, total: doc.pages.length })}
        aria-roledescription={tx("design canvas")}
        tabIndex={0}
        onKeyDown={onKey}
        width={doc.width * zoom}
        height={doc.height * zoom}
        viewBox={`0 0 ${doc.width} ${doc.height}`}
        className="mx-auto block touch-none bg-white shadow-lg outline-none focus-visible:ring-4 focus-visible:ring-primary/50"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        data-testid="design-canvas"
      >
        <rect width={doc.width} height={doc.height} fill={p.background} />
        {els.map((e) => (
          <g key={e.id} data-el={e.id} onPointerDown={(ev) => !e.hidden && startMove(ev, e)} style={{ cursor: e.locked ? "default" : "move" }}>
            {!e.hidden && (() => { const b = bounds(e); return <rect x={b.x} y={b.y} width={Math.max(b.w, 8 * k)} height={Math.max(b.h, 8 * k)} fill="transparent" />; })()}
            <g dangerouslySetInnerHTML={{ __html: markup.get(e.id) ?? "" }} />
          </g>
        ))}
        {showGrid && (
          <g pointerEvents="none" stroke="#0ea5a4" strokeOpacity={0.18} strokeWidth={k}>
            {Array.from({ length: Math.floor(doc.width / gridSize) }, (_, i) => <line key={`x${i}`} x1={(i + 1) * gridSize} y1={0} x2={(i + 1) * gridSize} y2={doc.height} />)}
            {Array.from({ length: Math.floor(doc.height / gridSize) }, (_, i) => <line key={`y${i}`} x1={0} y1={(i + 1) * gridSize} x2={doc.width} y2={(i + 1) * gridSize} />)}
          </g>
        )}
        {guides.map((g, i) => g.axis === "x"
          ? <line key={i} x1={g.at} y1={0} x2={g.at} y2={doc.height} stroke="#db2777" strokeWidth={k} pointerEvents="none" />
          : <line key={i} x1={0} y1={g.at} x2={doc.width} y2={g.at} stroke="#db2777" strokeWidth={k} pointerEvents="none" />)}
        {selBox && (
          <rect x={selBox.x} y={selBox.y} width={selBox.w} height={selBox.h} fill="none" stroke="#0f766e" strokeWidth={2 * k} strokeDasharray={`${6 * k} ${4 * k}`} pointerEvents="none" />
        )}
        {showHandles && selBox && HANDLES.map((h) => {
          const pos = handlePos(single.type === "line" ? { ...selBox, y: selBox.y, h: 0 } : selBox, h);
          if (single.type === "line" && h !== "e" && h !== "w") return null;
          return <rect key={h} data-handle={h} x={pos.x - 6 * k} y={pos.y - 6 * k} width={12 * k} height={12 * k} fill="#ffffff" stroke="#0f766e" strokeWidth={2 * k} style={{ cursor: `${h}-resize` }} onPointerDown={(ev) => startResize(ev, h)} />;
        })}
        {drag?.kind === "marquee" && (
          <rect x={Math.min(drag.startX, drag.x)} y={Math.min(drag.startY, drag.y)} width={Math.abs(drag.x - drag.startX)} height={Math.abs(drag.y - drag.startY)} fill="#0f766e" fillOpacity={0.08} stroke="#0f766e" strokeWidth={k} pointerEvents="none" />
        )}
      </svg>
    </div>
  );
}
