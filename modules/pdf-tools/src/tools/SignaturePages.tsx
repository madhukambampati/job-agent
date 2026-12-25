import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useToolText } from "@platform/ui";
import { renderPage } from "../browser/pdfjs";
import { bound, fitMark } from "../engine/sign";

export type Position = { index: number; x: number; y: number };
type Preview = { index: number; ratio: number };
type Queue = (job: () => Promise<void>) => void;

// Keep at most one page render in progress. Jobs for pages scrolled past exit
// before allocating a canvas, even when the scrollbar jumps hundreds of pages.
function renderQueue(): Queue {
  let tail = Promise.resolve();
  return job => { tail = tail.then(job); };
}

type SheetProps = {
  doc: PDFDocumentProxy;
  index: number;
  locked: boolean;
  near: boolean;
  queue: Queue;
  active?: boolean;
  report: (preview: Preview) => void;
  children?: ReactNode;
};

function Sheet({ doc, index, near, locked, queue, active, report, children }: SheetProps) {
  const tx = useToolText();
  const image = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(0);
  const [status, setStatus] = useState<"waiting" | "painted" | "failed">("waiting");
  const render = near || active;
  useEffect(() => {
    if (!render) return;
    let live = true;
    const node = image.current!;
    queue(async () => {
      if (!live) return;
      try {
        const page = await doc.getPage(index + 1);
        if (!live) return;
        const { width, height } = page.getViewport({ scale: 1 });
        const edge = Math.max(width, height);
        if (!(Math.min(width, height) / edge >= 0.01)) throw new Error();
        setRatio(width / height);
        const { canvas } = await renderPage(doc, index, 72 * 1400 / edge);
        if (!live) { canvas.width = canvas.height = 0; return; }
        canvas.className = "block h-full w-full";
        node.replaceChildren(canvas);
        setStatus("painted");
      } catch {
        if (live) setStatus("failed");
      }
    });
    return () => {
      live = false;
      const canvas = node.querySelector("canvas");
      if (canvas) { canvas.width = canvas.height = 0; canvas.remove(); }
      setStatus("waiting");
    };
  }, [doc, index, queue, render]);
  useLayoutEffect(() => {
    if (active) report({ index, ratio: status === "painted" ? ratio : 0 });
  }, [active, index, ratio, report, status]);

  return <div className="py-2">
    <p className={"mb-1.5 text-center text-xs font-medium " + (active ? "text-primary" : "text-muted-foreground")}>
      {tx("Page {page} of {pages}", { page: index + 1, pages: doc.numPages })}
    </p>
    <div data-sign-page={index + 1} className="relative w-full bg-white shadow-sm" dir="ltr" style={{ aspectRatio: ratio || 0.75 }}>
      <div ref={image} className="pointer-events-none absolute inset-0" aria-hidden="true" />
      {status !== "painted" && <span className="absolute inset-0 grid place-items-center p-2 text-sm text-slate-700" dir="auto">
        {tx(status === "failed" ? "Could not preview this page. Try another page." : "Opening preview…")}
      </span>}
      {!locked && <button type="button" data-sign-place="" disabled={status !== "painted"} className="absolute inset-0 cursor-crosshair focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={active ? tx("Place signature") : tx("Move signature to page {page}", { page:index + 1 })} />}
      {children}
    </div>
  </div>;
}

interface Drag {
  id: number;
  start: Position;
  fromX: number;
  fromY: number;
  offsetX: number;
  offsetY: number;
  x: number;
  y: number;
  moved: boolean;
  frame: number;
}

// The page list contains only sheet wrappers. Binary search also works when
// the pointer is outside the viewport or between two differently sized sheets.
function pageAt(scroll: HTMLElement, clientY: number) {
  let low = 0, high = scroll.children.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (scroll.children[mid].getBoundingClientRect().bottom < clientY) low = mid + 1;
    else high = mid;
  }
  return scroll.children[low].querySelector<HTMLElement>("[data-sign-page]")!;
}

interface Props {
  doc: PDFDocumentProxy;
  position: Position;
  width: number;
  aspect: number;
  busy: boolean;
  locked: boolean;
  move: (p: Position) => void;
  setDragging: (active: boolean) => void;
  report: (p: Preview) => void;
  reveal: number;
  preview: Preview | null;
  children: ReactNode;
}

export default function SignaturePages({ doc, position, width, aspect, busy, locked, move, setDragging, report, reveal, preview, children }: Props) {
  const tx = useToolText();
  const { index, x, y } = position;
  const ratio = preview?.index === index ? preview.ratio : 0;
  const scroll = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [near, setNear] = useState<Set<number>>(() => new Set());
  const queue = useMemo(renderQueue, []);
  const lastReveal = useRef(-1);
  const nudged = useRef(false);
  useEffect(() => {
    const root = scroll.current!;
    const observer = new IntersectionObserver(entries => {
      setNear(current => {
        const next = new Set(current);
        for (const entry of entries) {
          const i = Number((entry.target as HTMLElement).dataset.signPage) - 1;
          if (entry.isIntersecting) next.add(i);
          else next.delete(i);
        }
        return next;
      });
    }, { root, rootMargin: "65% 0px" });
    root.querySelectorAll("[data-sign-page]").forEach(page => observer.observe(page));
    return () => {
      observer.disconnect();
      if (drag.current) cancelAnimationFrame(drag.current.frame);
    };
  }, []);

  // Only jump for an explicit request or first placement. Scrolling the
  // document by hand never moves a signature or snaps back to its page.
  useLayoutEffect(() => {
    if (nudged.current) {
      nudged.current = false;
      scroll.current?.querySelector("[data-sign-mark]")?.scrollIntoView({block:"nearest", behavior:"instant"});
    }
    if (!ratio || (!children && !reveal) || reveal === lastReveal.current) return;
    const root = scroll.current!;
    const mark = root.querySelector<HTMLElement>("[data-sign-mark]") ?? root.children[index];
    if (!mark) return;
    const rect = mark.getBoundingClientRect(), region = root.getBoundingClientRect();
    if (reveal > 0 || rect.top < region.top || rect.bottom > region.bottom)
      root.scrollTop += (rect.top + rect.bottom - region.top - region.bottom) / 2;
    lastReveal.current = reveal;
  }, [reveal, ratio, children, index, x, y]);

  function start(e: PointerEvent<HTMLButtonElement>) {
    if (busy || drag.current || !e.isPrimary || e.button !== 0) return;
    // The touch target can be larger than the ink on small screens.
    const rect = e.currentTarget.parentElement!.querySelector("[data-sign-mark]")!.getBoundingClientRect();
    // Capture on the permanent viewport: the handle itself changes parents
    // when it crosses a page boundary.
    scroll.current!.setPointerCapture(e.pointerId);
    setDragging(true);
    drag.current = {
      id: e.pointerId, start: position, fromX: e.clientX, fromY: e.clientY,
      offsetX: (e.clientX - rect.left) / rect.width - 0.5,
      offsetY: (e.clientY - rect.top) / rect.height - 0.5,
      x: e.clientX, y: e.clientY, moved: false, frame: 0,
    };
  }

  function update(d: Drag, auto: boolean) {
    const root = scroll.current!;
    const bounds = root.getBoundingClientRect();
    const top = Math.max(bounds.top, 0), bottom = Math.min(bounds.bottom, window.innerHeight);
    if (bottom <= top) return;
    const edge = Math.min(52, (bottom - top) / 5);
    const speed = bound((d.y - bottom + edge) / edge, 1) - bound((top + edge - d.y) / edge, 1);
    if (auto && speed) {
      const before = root.scrollTop;
      root.scrollTop += Math.sign(speed) * Math.ceil(14 * Math.abs(speed));
      if (root.scrollTop !== before) d.frame = requestAnimationFrame(() => update(d, true));
    }
    const target = pageAt(root, top + bound(d.y - top, bottom - top));
    const r = target.getBoundingClientRect();
    const size = fitMark(r.width / r.height, aspect, 0, 0, width / 100);
    const cx = (d.x - r.left) / r.width - d.offsetX * size.width;
    const cy = (d.y - r.top) / r.height - d.offsetY * size.height;
    move({ index: Number(target.dataset.signPage) - 1, x: bound(cx * 100, 100), y: bound(cy * 100, 100) });
  }

  function finish(e: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    cancelAnimationFrame(d.frame);
    drag.current = null;
    setDragging(false);
    if (!d.moved) return;
    if (cancelled) move(d.start);
    else update(d, false);
  }

  // Reuse every inactive sheet during pointer movement, even in long files.
  const sheets = useMemo(() => Array.from({ length: doc.numPages }, (_, i) =>
    <Sheet key={i} index={i} doc={doc} locked={locked} near={near.has(i)} queue={queue} report={report} />
  ), [doc, locked, near, queue, report]);
  const pages = sheets.slice();
  const box = fitMark(ratio || 1, aspect, x / 100, y / 100, width / 100);
  const markStyle = { left: box.x * 100 + "%", top: box.y * 100 + "%", width: box.width * 100 + "%", height: box.height * 100 + "%" };
  pages[index] = <Sheet key={index} index={index} doc={doc} locked={locked} near={near.has(index)} active queue={queue} report={report}>
    {ratio > 0 && children && <div className={"absolute " + (locked ? "" : "rounded-sm outline-1 outline-dashed outline-teal-700 ring-2 ring-white")}
      style={markStyle} role={locked ? "img" : undefined} aria-label={locked ? tx("Saved signature") : undefined}>
      {children}
    </div>}
    {ratio > 0 && children && !locked && <button type="button" aria-label={tx("Move signature")} title={tx("Use the arrow keys to move the signature.")}
      className="absolute min-h-[44px] min-w-[44px] -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab select-none rounded-sm active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-primary"
      style={{
        width: markStyle.width, height: markStyle.height,
        left: `clamp(22px, ${(box.x + box.width / 2) * 100}%, 100% - 22px)`,
        top: `clamp(22px, ${(box.y + box.height / 2) * 100}%, 100% - 22px)`,
      }}
      onPointerDown={start} onKeyDown={e => {
        if (busy || !["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        nudged.current = true;
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        move({ index, x: bound(100 * (box.x + box.width / 2) + dx, 100), y: bound(100 * (box.y + box.height / 2) + dy, 100) });
      }} />}
  </Sheet>;

  return <div ref={scroll} data-sign-scroll="" role="region" aria-label={tx("PDF pages")} tabIndex={0}
    className="max-h-[60svh] overflow-y-auto rounded-xl border bg-muted/50 px-2 focus-visible:outline-2 focus-visible:outline-primary lg:max-h-[70vh] lg:px-3"
    onClick={e => {
      if (locked || busy || !(e.target instanceof HTMLButtonElement)) return;
      const target = e.target.parentElement!;
      if (!target.dataset.signPage || !e.target.hasAttribute("data-sign-place")) return;
      const next = Number(target.dataset.signPage) - 1;
      // Switching sheets is distinct from choosing a point on the current one.
      // Keyboard activation has no pointer coordinates.
      if (next !== index || !e.detail) {
        if (next !== index) move({ ...position, index: next });
        return;
      }
      const r = target.getBoundingClientRect();
      move({ index, x: Math.round(100 * (e.clientX - r.left) / r.width),
        y: Math.round(100 * (e.clientY - r.top) / r.height) });
    }}
    onPointerMove={e => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId || busy) return;
      if (!d.moved && Math.hypot(e.clientX - d.fromX, e.clientY - d.fromY) < 3) return;
      d.moved = true;
      d.x = e.clientX; d.y = e.clientY;
      cancelAnimationFrame(d.frame);
      d.frame = requestAnimationFrame(() => update(d, true));
    }}
    onPointerUp={e => finish(e, false)}
    onPointerCancel={e => finish(e, true)}
    onLostPointerCapture={e => finish(e, true)}
  >{pages}</div>;
}
