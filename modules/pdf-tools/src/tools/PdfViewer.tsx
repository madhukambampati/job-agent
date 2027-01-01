import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button } from "@platform/ui";
import { findText, renderPage, type Box } from "../browser/pdfjs";
import { PdfFileList, PdfPicker, usePdfReader } from "../components/pdf-list";

const ZOOMS = [50, 75, 100, 125, 150, 200, 300];

/** One page, rendered when it scrolls near the screen, with search matches highlighted. */
function ViewPage({ doc, index, zoom, boxes, current, operation }: { operation?: ReturnType<typeof usePdfReader>["operation"]; doc: PDFDocumentProxy; index: number; zoom: number; boxes: Box[]; current: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const [near, setNear] = useState(index < 2);
  useEffect(() => {
    let live = true;
    void doc.getPage(index + 1).then((p) => { const vp = p.getViewport({ scale: 1 }); if (live) setSize([vp.width, vp.height]); });
    return () => { live = false; };
  }, [doc, index]);
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near || !size) return;
    let live = true;
    const dpi = Math.min(300, 72 * (zoom / 100) * (window.devicePixelRatio || 1));
    void renderPage(doc, index, dpi).then(({ canvas }) => {
      const el = holder.current?.querySelector("[data-canvas]");
      if (!live || !el) return;
      canvas.style.width = "100%"; canvas.style.height = "100%";
      el.replaceChildren(canvas);
      // Only the first page confirms that this file was actually displayed.
      // Its one-shot operation also covers the initial fit and later zooms.
      if (canvas.width && canvas.height) operation?.success();
      else operation?.failure();
    });
    return () => { live = false; };
  }, [doc, index, zoom, near, size, operation]);
  useEffect(() => { if (current) holder.current?.scrollIntoView({ block: "start", behavior: "instant" as ScrollBehavior }); }, [current]);
  const k = zoom / 100;
  return (
    <div ref={holder} className="relative mx-auto bg-white shadow" style={size ? { width: size[0] * k, height: size[1] * k } : { width: 612 * k, height: 792 * k }} role="img" aria-label={`Page ${index + 1}`} data-page={index + 1}>
      <div data-canvas className="absolute inset-0" />
      {boxes.map((b, i) => <div key={i} className="absolute rounded-sm bg-yellow-300/50 ring-1 ring-yellow-600" style={{ left: b.x * k, top: b.y * k, width: b.width * k, height: b.height * k }} />)}
    </div>
  );
}

/** Reads a PDF on this device: zoom, page jump, search with highlights, and full-screen presentation. */
export default function PdfViewer() {
  const { list, add, operation } = usePdfReader();
  const it = list.ready[0];
  const doc = it?.view;
  const n = it?.pages ?? 0;
  const [zoom, setZoom] = useState(100);
  const [jump, setJumpState] = useState<{ i: number; t: number } | null>(null);
  const setJump = (i: number | null) => setJumpState(i === null ? null : { i, t: Date.now() });
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Map<number, Box[]>>(new Map());
  const [searching, setSearching] = useState(false);
  const [hitAt, setHitAt] = useState(0);
  const [searched, setSearched] = useState("");
  const [present, setPresent] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const fullscreenRequest = useRef<Promise<void> | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => { setHits(new Map()); setPresent(null); setJump(null); setSearched(""); }, [doc]);

  useEffect(() => {
    // Fit the page width to the viewer on first open.
    if (!doc || !scroller.current) return;
    void doc.getPage(1).then((p) => { const w = p.getViewport({ scale: 1 }).width; const avail = scroller.current!.clientWidth - 32; setZoom(Math.max(25, Math.min(150, Math.floor((avail / w) * 100)))); });
  }, [doc]);

  const search = async () => {
    if (!doc) return;
    setSearching(true);
    const m = new Map<number, Box[]>();
    for (let i = 0; i < n; i++) { const b = await findText(doc, i, query); if (b.length) m.set(i, b); }
    setHits(m); setHitAt(0); setSearching(false); setSearched(query);
    const first = [...m.keys()][0];
    if (first !== undefined) setJump(first);
  };
  const hitPages = [...hits.keys()];
  const total = [...hits.values()].reduce((a, b) => a + b.length, 0);
  const go = (d: number) => { if (!hitPages.length) return; const i = (hitAt + d + hitPages.length) % hitPages.length; setHitAt(i); setJump(hitPages[i]!); };

  // Presentation: one page filling the screen; arrow keys, space and clicks move between pages.
  const renderSlide = useCallback(async (i: number) => {
    if (!doc || !stage.current) return;
    const p = await doc.getPage(i + 1);
    const vp = p.getViewport({ scale: 1 });
    const s = Math.min(window.innerWidth / vp.width, window.innerHeight / vp.height);
    const { canvas } = await renderPage(doc, i, Math.min(300, 72 * s * (window.devicePixelRatio || 1)));
    canvas.style.width = `${vp.width * s}px`; canvas.style.height = `${vp.height * s}px`;
    canvas.setAttribute("aria-label", `Page ${i + 1} of ${n}`); canvas.setAttribute("role", "img");
    stage.current?.querySelector("[data-slide]")?.replaceChildren(canvas);
  }, [doc, n]);
  useEffect(() => { if (present !== null) void renderSlide(present); }, [present, renderSlide]);
  const stopPresent = useCallback(async () => {
    // Escape can arrive before requestFullscreen settles. Close that late entry too,
    // and keep the controls covered until the browser has actually left fullscreen.
    await fullscreenRequest.current;
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch { /* the overlay can still close */ }
    }
    setPresent(null);
  }, []);
  useLayoutEffect(() => {
    if (present === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); setPresent((p) => Math.min(n - 1, (p ?? 0) + 1)); }
      if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); setPresent((p) => Math.max(0, (p ?? 0) - 1)); }
      if (e.key === "Home") setPresent(0);
      if (e.key === "End") setPresent(n - 1);
      if (e.key === "Escape") { e.preventDefault(); void stopPresent(); }
    };
    const onFs = () => { if (!document.fullscreenElement) void stopPresent(); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFs); };
  }, [present, n, stopPresent]);
  const startPresent = () => {
    setPresent(0);
    try {
      const pending = stage.current?.requestFullscreen().catch(() => {});
      fullscreenRequest.current = pending ?? null;
      void pending?.then(() => { if (fullscreenRequest.current === pending) fullscreenRequest.current = null; });
    } catch { /* full screen refused: the overlay still covers the window */ }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={add} />
      <PdfFileList list={list} label="Chosen PDF" />
      {doc && (
        <>
          <div role="toolbar" aria-label="Viewer controls" className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-3 text-sm">
            <label className="space-y-1"><span className="block font-medium">Zoom</span>
              <select value={ZOOMS.includes(zoom) ? zoom : ""} onChange={(e) => setZoom(Number(e.target.value))} className="rounded-lg border bg-background px-2 py-1.5">
                {!ZOOMS.includes(zoom) && <option value="">{zoom}% (fit width)</option>}
                {ZOOMS.map((z) => <option key={z} value={z}>{z}%</option>)}
              </select>
            </label>
            <label className="space-y-1"><span className="block font-medium">Go to page</span>
              <input type="number" min={1} max={n} className="w-20 rounded-lg border bg-background px-2 py-1.5" onKeyDown={(e) => { if (e.key === "Enter") { const v = Number((e.target as HTMLInputElement).value); if (v >= 1 && v <= n) setJump(v - 1); } }} aria-describedby="page-of" />
            </label>
            <span id="page-of" className="pb-2 text-muted-foreground">of {n}</span>
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}>
              <label className="space-y-1"><span className="block font-medium">Find</span>
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} className="w-48 rounded-lg border bg-background px-2 py-1.5" />
              </label>
              <Button type="submit" disabled={searching || !query.trim()}>{searching ? "Searching…" : "Search"}</Button>
              {hits.size > 0 && <><Button type="button" onClick={() => go(-1)} aria-label="Previous match">‹</Button><Button type="button" onClick={() => go(1)} aria-label="Next match">›</Button></>}
            </form>
            <Button onClick={() => void startPresent()}>Present full screen</Button>
          </div>
          <p role="status" className="text-sm">{searching || !searched ? "" : hits.size ? `${total} match${total === 1 ? "" : "es"} on ${hits.size} page${hits.size === 1 ? "" : "s"} (page ${hitPages[hitAt]! + 1} shown)` : `No matches for “${searched}”. Text inside scanned pages can't be searched.`}</p>
          <div ref={scroller} className="max-h-[80vh] space-y-4 overflow-auto rounded-2xl border bg-muted/50 p-4" tabIndex={0} aria-label="Pages">
            {Array.from({ length: n }, (_, i) => <ViewPage key={i} operation={i === 0 ? operation : undefined} doc={doc} index={i} zoom={zoom} boxes={hits.get(i) ?? []} current={jump?.i === i ? jump.t : 0} />)}
          </div>
        </>
      )}
      <div ref={stage} hidden={present === null} className="fixed inset-0 z-50 flex items-center justify-center bg-black" onClick={(e) => { const x = e.clientX / window.innerWidth; setPresent((p) => (x < 0.3 ? Math.max(0, (p ?? 0) - 1) : Math.min(n - 1, (p ?? 0) + 1))); }}>
        <div data-slide />
        <div className="absolute bottom-3 end-3 flex items-center gap-2 text-sm text-white">
          <span aria-live="polite">{present !== null ? `${present + 1} / ${n}` : ""}</span>
          <button type="button" className="rounded bg-white/20 px-3 py-1" onClick={(e) => { e.stopPropagation(); void stopPresent(); }}>Exit</button>
        </div>
      </div>
    </div>
  );
}
