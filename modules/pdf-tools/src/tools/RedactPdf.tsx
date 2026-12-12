import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { addRasterPage, newPdf, openPdf, pickPages, savePdf } from "../engine";
import { findText, openForView, pageText, rasterize, redactionAreasAreBlack, renderPage, type Box } from "../browser/pdfjs";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";

type Boxes = Record<number, Box[]>;
const VIEW_WIDTH = 720;

/**
 * Permanent redaction. Every page with a box is redrawn as a picture with the boxed areas painted
 * black, so the text, images and drawing under a box are gone from the file, not just covered.
 * Pages without boxes are copied unchanged. The result is checked by reading its text back.
 */
export default function RedactPdf() {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [page, setPage] = useState(0);
  const [boxes, setBoxes] = useState<Boxes>({});
  const [terms, setTerms] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<string | null>(null);
  const [dpi, setDpi] = useState(150);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<PdfResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const pages = it?.pages ?? 0;
  const total = Object.values(boxes).reduce((n, b) => n + b.length, 0);
  const redactedPages = Object.keys(boxes).map(Number).filter((i) => boxes[i]!.length).sort((a, b) => a - b);

  useEffect(() => {
    setPage(0);
    setBoxes({});
    setTerms([]);
    setFound(null);
    setResults([]);
  }, [it?.id]);

  const addBoxes = (i: number, b: Box[]) => setBoxes((prev) => ({ ...prev, [i]: [...(prev[i] ?? []), ...b] }));
  const removeBox = (i: number, k: number) => setBoxes((prev) => ({ ...prev, [i]: prev[i]!.filter((_, j) => j !== k) }));

  const search = async () => {
    if (!it?.view || !query.trim()) return;
    setBusy("Searching…");
    setFound(null);
    let count = 0;
    const on: number[] = [];
    try {
      for (let i = 0; i < pages; i++) {
        const b = await findText(it.view, i, query, true);
        if (b.length) {
          addBoxes(i, b);
          count += b.length;
          on.push(i + 1);
        }
      }
      setFound(count ? `Marked ${count} match${count === 1 ? "" : "es"} on page${on.length === 1 ? "" : "s"} ${on.join(", ")}.` : `"${query.trim()}" was not found as text. If it is part of a scanned image, draw a box over it instead.`);
      if (count) setTerms((t) => [...new Set([...t, query.trim()])]);
      setQuery("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const wholePage = async (i: number) => {
    if (!it?.view) return;
    const vp = (await it.view.getPage(i + 1)).getViewport({ scale: 1 });
    setBoxes((prev) => ({ ...prev, [i]: [{ x: 0, y: 0, width: vp.width, height: vp.height }] }));
  };

  const run = async () => {
    if (!it?.bytes || !it.view || !redactedPages.length) return;
    setError(null);
    setResults([]);
    try {
      const src = await openPdf(it.bytes, it.password);
      const out = await newPdf();
      const redacted = new Set(redactedPages);
      let run: number[] = [];
      const flush = async () => {
        if (run.length) await pickPages(src, run.map((index) => ({ index })), out);
        run = [];
      };
      for (let i = 0; i < pages; i++) {
        if (!redacted.has(i)) {
          run.push(i);
          continue;
        }
        await flush();
        setBusy(`Redacting page ${i + 1}…`);
        await addRasterPage(out, await rasterize(it.view, i, dpi, 0.85, boxes[i]));
      }
      await flush();
      setBusy("Saving and checking…");
      const bytes = await savePdf(out);

      // Read the saved file back: redacted pages must have no text, and no searched term may remain.
      const check = await openForView(bytes);
      const problems: string[] = [];
      try {
        for (const i of redactedPages) {
          if ((await pageText(check, i)).trim()) problems.push(`page ${i + 1} still has text`);
          if (!(await redactionAreasAreBlack(check, i, boxes[i]!))) problems.push(`page ${i + 1} has an area that is not solid black`);
        }
        for (let i = 0; i < check.numPages; i++) {
          const text = (await pageText(check, i)).toLowerCase();
          for (const t of terms) if (text.includes(t.toLowerCase())) problems.push(`"${t}" still appears on page ${i + 1}`);
        }
      } finally {
        void check.loadingTask.destroy();
      }
      if (problems.length) {
        setError(`The redaction could not be confirmed: ${problems.join("; ")}. Draw boxes over what remains (or black out the whole page) and try again. Nothing was saved.`);
        return;
      }
      const notes = [`${redactedPages.length} page${redactedPages.length === 1 ? "" : "s"} redacted (${redactedPages.map((i) => i + 1).join(", ")}), ${total} area${total === 1 ? "" : "s"}.`];
      notes.push(`Checked: redacted pages contain no text, marked areas render solid black${terms.length ? ` and ${terms.map((t) => `"${t}"`).join(", ")} no longer appear${terms.length === 1 ? "s" : ""} anywhere` : ""}. Review every marked area in the downloaded PDF before sharing it.`);
      setResults([{ name: outName(it.file.name, "-redacted"), blob: pdfBlob(bytes), note: notes.join(" ") }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={(f) => list.add(f)} disabled={Boolean(busy)} />
      <PdfFileList list={list} label="Chosen PDF" />
      {it?.view && (
        <>
          <section aria-labelledby="find-heading" className="space-y-3 rounded-2xl border bg-card p-4">
            <h2 id="find-heading" className="font-semibold">Find text to redact</h2>
            <p className="text-sm text-muted-foreground">Search marks the entire PDF text run containing a match, which can include neighbouring words. This avoids guessing individual character widths. Review the boxes before saving; use drawn boxes for a smaller area or text split across runs.</p>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void search();
              }}
            >
              <Field label="Word or phrase" hint="For example a name, account number or address. Every match on every page is marked." className="min-w-64 flex-1">
                {(p) => <input {...p} className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />}
              </Field>
              <Button type="submit" disabled={!query.trim() || Boolean(busy)}>Find and mark</Button>
            </form>
            {found && <p role="status" className="text-sm text-muted-foreground">{found}</p>}
          </section>

          <section aria-labelledby="draw-heading" className="space-y-3 rounded-2xl border bg-card p-4">
            <h2 id="draw-heading" className="font-semibold">Mark areas</h2>
            <p className="text-sm text-muted-foreground">Drag on the page to draw a box. Black boxes show what will be removed.</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>Previous page</Button>
              <span aria-live="polite">Page {page + 1} of {pages}</span>
              <Button onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}>Next page</Button>
              <Button variant="ghost" onClick={() => void wholePage(page)}>Black out this whole page</Button>
            </div>
            <PageCanvas key={`${it.id}-${page}`} doc={it.view} index={page} boxes={boxes[page] ?? []} onBox={(b) => addBoxes(page, [b])} />
            {(boxes[page]?.length ?? 0) > 0 && (
              <ul aria-label={`Marked areas on page ${page + 1}`} className="flex flex-wrap gap-2 text-sm">
                {boxes[page]!.map((b, k) => (
                  <li key={k} className="flex items-center gap-1 rounded border px-2 py-1">
                    Area {k + 1}
                    <Button variant="ghost" onClick={() => removeBox(page, k)} aria-label={`Remove area ${k + 1} on page ${page + 1}`}>✕</Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="apply-heading" className="space-y-3 rounded-2xl border bg-card p-4">
            <h2 id="apply-heading" className="font-semibold">Apply redaction</h2>
            <p className="text-sm text-muted-foreground">
              {total ? `${total} area${total === 1 ? "" : "s"} on page${redactedPages.length === 1 ? "" : "s"} ${redactedPages.map((i) => i + 1).join(", ")}.` : "Nothing marked yet."}{" "}
              Redacted pages become pictures: their remaining text can't be selected or searched. Other pages are unchanged.
            </p>
            <Field label="Quality of redacted pages" className="max-w-xs">
              {(p) => (
                <select {...p} className={inputClass} value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
                  <option value={100}>100 DPI (smaller file)</option>
                  <option value={150}>150 DPI</option>
                  <option value={200}>200 DPI</option>
                  <option value={300}>300 DPI (print quality)</option>
                </select>
              )}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={!total || Boolean(busy)} onClick={() => void run()}>
                {busy ?? "Redact and save"}
              </Button>
              {total > 0 && !busy && <Button variant="ghost" onClick={() => { setBoxes({}); setTerms([]); setFound(null); }}>Clear all marks</Button>}
            </div>
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{busy ?? ""}</p>
          </section>
        </>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={() => { list.clear(); setResults([]); }} results={results} zipName="redacted.zip" error={error} />
    </div>
  );
}

/** A page picture with the marked boxes over it; dragging draws a new box. */
function PageCanvas({ doc, index, boxes, onBox }: { doc: NonNullable<ReturnType<typeof usePdfList>["items"][number]["view"]>; index: number; boxes: Box[]; onBox: (b: Box) => void }) {
  const [img, setImg] = useState<{ url: string; w: number; h: number } | null>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true, url: string | null = null;
    void (async () => {
      const vp = (await doc.getPage(index + 1)).getViewport({ scale: 1 });
      const { canvas } = await renderPage(doc, index, (VIEW_WIDTH * 2 * 72) / vp.width);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      canvas.width = canvas.height = 0;
      if (blob && live) {
        url = URL.createObjectURL(blob);
        setImg({ url, w: vp.width, h: vp.height });
      }
    })();
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc, index]);

  /** Pointer position in page points. */
  const at = (e: ReactPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const k = img!.w / r.width;
    return { x: Math.min(Math.max(0, (e.clientX - r.left) * k), img!.w), y: Math.min(Math.max(0, (e.clientY - r.top) * k), img!.h) };
  };

  if (!img) return <p className="text-sm text-muted-foreground">Loading page…</p>;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const shown = drag ? [...boxes, { x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), width: Math.abs(drag.x1 - drag.x0), height: Math.abs(drag.y1 - drag.y0) }] : boxes;
  return (
    <div
      ref={ref}
      className="relative max-w-full touch-none select-none overflow-hidden rounded border bg-white"
      style={{ width: VIEW_WIDTH, aspectRatio: `${img.w} / ${img.h}`, cursor: "crosshair" }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = at(e);
        setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        const p = at(e);
        setDrag({ ...drag, x1: p.x, y1: p.y });
      }}
      onPointerUp={() => {
        if (drag) {
          const b = { x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), width: Math.abs(drag.x1 - drag.x0), height: Math.abs(drag.y1 - drag.y0) };
          if (b.width > 2 && b.height > 2) onBox(b);
        }
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
      data-testid="redact-page"
    >
      <img src={img.url} alt={`Page ${index + 1}`} className="pointer-events-none h-full w-full" draggable={false} />
      {shown.map((b, k) => (
        <div key={k} aria-hidden className="pointer-events-none absolute bg-black/85 outline outline-1 outline-red-500" style={{ left: pct(b.x, img.w), top: pct(b.y, img.h), width: pct(b.width, img.w), height: pct(b.height, img.h) }} />
      ))}
    </div>
  );
}
