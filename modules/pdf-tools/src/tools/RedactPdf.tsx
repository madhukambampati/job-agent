import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { addRasterPage, newPdf, savePdf } from "../engine";
import { searchPage, openForView, pageText, rasterize, redactionAreasAreBlack, renderPage, type Box } from "../browser/pdfjs";
import { errorText, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";

type Boxes = Record<number, Box[]>;
const VIEW_WIDTH = 720;

/** Only fresh lossless page images cross into the output. The source PDF is
 * never copied, including pages without boxes and their linked objects. */
export default function RedactPdf() {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [page, setPage] = useState(0);
  const [boxes, setBoxes] = useState<Boxes>({});
  const [matches, setMatches] = useState<Boxes>({});
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<string | null>(null);
  const [dpi, setDpi] = useState(150);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<PdfResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const revision = useRef(0);
  const pages = it?.pages ?? 0;
  const invalidate = () => {
    revision.current++;
    setResults([]);
    setError(null);
  };
  const total = Object.values(boxes).reduce((n, b) => n + b.length, 0);
  const redactedPages = Object.keys(boxes).map(Number).filter((i) => boxes[i]!.length).sort((a, b) => a - b);

  useEffect(() => {
    const cancelPending = () => { revision.current++; };
    setPage(0);
    setBoxes({});
    setMatches({});
    setQuery("");
    setFound(null);
    setError(null);
    setResults([]);
    setBusy(null);
    return cancelPending;
  }, [it?.id]);

  const edit = (i: number, next: Box[]) => {
    invalidate();
    setFound(null);
    setBoxes(prev => ({ ...prev, [i]: next }));
  };
  const uncovered = Object.entries(matches).some(([key, hits]) => hits.some(hit =>
    !boxes[Number(key)]?.some(b => b.x <= hit.x && b.y <= hit.y &&
      b.x + b.width >= hit.x + hit.width && b.y + b.height >= hit.y + hit.height)));

  const search = async () => {
    if (!it?.view || !query.trim() || busy) return;
    invalidate();
    const token = revision.current;
    setBusy("Searching…");
    setFound(null);
    let count = 0;
    const on: number[] = [], noText: number[] = [];
    const next = { ...boxes }, required = { ...matches };
    try {
      for (let i = 0; i < pages; i++) {
        const { boxes: b, hasText } = await searchPage(it.view, i, query, true);
        if (!hasText) noText.push(i + 1);
        if (revision.current !== token) return;
        if (b.length) {
          next[i] = [...(next[i] ?? []), ...b];
          required[i] = [...(required[i] ?? []), ...b];
          count += b.length;
          on.push(i + 1);
        }
      }
      setBoxes(next);
      setMatches(required);
      const summary = count ? `Marked ${count} ${count === 1 ? "match" : "matching text areas"} on page${on.length === 1 ? "" : "s"} ${on.join(", ")}.` : "No matching text found.";
      const skipped = noText.length === pages
        ? "This PDF has no searchable text. Words in pictures or scans cannot be found. Draw boxes over the visible text on every page."
        : noText.length ? `No searchable text on page${noText.length === 1 ? "" : "s"} ${noText.join(", ")}. Inspect these pages and draw boxes manually.` : "";
      setFound(noText.length === pages ? skipped : [summary, skipped || (!count && "Draw a box over scanned or split text.")].filter(Boolean).join(" "));
      setQuery("");
    } catch (e) {
      if (revision.current === token) setError(errorText(e));
    } finally {
      if (revision.current === token) setBusy(null);
    }
  };

  const wholePage = async (i: number) => {
    if (!it?.view || busy) return;
    invalidate();
    const token = revision.current;
    try {
      const vp = (await it.view.getPage(i + 1)).getViewport({ scale: 1 });
      if (revision.current === token) edit(i, [{ x: 0, y: 0, width: vp.width, height: vp.height }]);
    } catch (e) {
      if (revision.current === token) setError(errorText(e));
    }
  };

  const run = async () => {
    if (!it?.view || !total || uncovered || busy || query.trim()) return;
    invalidate();
    const token = revision.current;
    const operation = beginToolOperation();
    setBusy("Preparing pages…");
    try {
      const out = await newPdf();
      let pixels = 0;
      for (let i = 0; i < pages; i++) {
        if (revision.current !== token) return;
        setBusy(`Redacting page ${i + 1} of ${pages}…`);
        const vp = (await it.view.getPage(i + 1)).getViewport({ scale: dpi / 72 });
        pixels += Math.ceil(vp.width) * Math.ceil(vp.height);
        if (!Number.isFinite(pixels) || pixels > 60_000_000 || Math.max(vp.width, vp.height) > 16384 || vp.width * vp.height > 16_000_000) {
          throw new Error("This document is too large for this quality. Lower the DPI or split it into smaller files.");
        }
        const image = await rasterize(it.view, i, dpi, 1, boxes[i] ?? []);
        if (revision.current !== token) return;
        await addRasterPage(out, image);
      }
      if (revision.current !== token) return;
      setBusy("Saving and checking…");
      const bytes = await savePdf(out);
      const check = await openForView(bytes);
      try {
        if (check.numPages !== pages || await check.getAttachments() || await check.getFieldObjects()) {
          throw new Error("The exported document failed verification.");
        }
        for (let i = 0; i < pages; i++) {
          if (revision.current !== token) return;
          const saved = await check.getPage(i + 1);
          if ((await pageText(check, i)).trim() || (await saved.getAnnotations()).length ||
              (boxes[i]?.length && !(await redactionAreasAreBlack(check, i, boxes[i]!)))) {
            throw new Error(`Could not verify page ${i + 1}. Review the marks and try again. Nothing was saved.`);
          }
        }
      } finally {
        await check.loadingTask.destroy();
      }
      if (revision.current !== token) return;
      const note = "Checked: redacted pages contain no text layer and marked areas render black. Review every page visually before sharing. Text outside the boxes can still be read.";
      setResults([{ operation, name: "redacted.pdf", blob: pdfBlob(bytes), note }]);
    } catch (e) {
      if (revision.current === token) { operation.failure(); setError(errorText(e)); }
    } finally {
      if (revision.current === token) setBusy(null);
    }
  };

  return (
    <div className="space-y-4" lang="en">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={(f) => list.add(f)} disabled={Boolean(busy)} />
      <PdfFileList list={list} label="Chosen PDF" disabled={Boolean(busy)} />
      {it?.view && (
        <>
          <fieldset className="min-w-0 space-y-4" disabled={Boolean(busy)}>
            <section aria-labelledby="find-heading" className="space-y-3 rounded-2xl border bg-card p-4">
              <h2 id="find-heading" className="font-semibold">Find text to redact</h2>
              <p className="text-sm text-muted-foreground">Search marks the entire PDF text run containing a match, which can include neighbouring words. This avoids guessing individual character widths. Check every page. Search only reads the PDF text layer. Pictures, scans, split words and unusual fonts may be missed. Draw boxes over any missed content.</p>
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void search();
                }}
              >
                <Field label="Word or phrase" hint="Search all pages, then review the marks." className="min-w-0 basis-60 flex-1">
                  {(p) => <input {...p} className={inputClass} value={query} onChange={(e) => { invalidate(); setFound(null); setQuery(e.target.value); }} autoComplete="off" spellCheck={false} />}
                </Field>
                <Button type="submit" disabled={!query.trim() || Boolean(busy)}>Find and mark</Button>
              </form>
              {found && <p role="status" className="text-sm text-muted-foreground">{found}</p>}
            </section>

            <section aria-labelledby="draw-heading" className="space-y-3 rounded-2xl border bg-card p-4">
              <h2 id="draw-heading" className="font-semibold">Mark areas</h2>
              <p className="text-sm text-muted-foreground">Drag on the page to draw a box. Black boxes show what will be removed. The preview and export omit annotations and form fields. Check for text that was hidden behind them.</p>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>Previous page</Button>
                <span aria-live="polite">Page {page + 1} of {pages}</span>
                <Button onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}>Next page</Button>
                <Button variant="ghost" onClick={() => void wholePage(page)}>Black out this whole page</Button>
              </div>
              <PageCanvas key={`${it.id}-${page}`} doc={it.view} index={page} boxes={boxes[page] ?? []} onBox={(b) => { if (!busy) edit(page, [...(boxes[page] ?? []), b]); }} />
              {(boxes[page]?.length ?? 0) > 0 && (
                <ul aria-label={`Marked areas on page ${page + 1}`} className="flex flex-wrap gap-2 text-sm">
                  {boxes[page]!.map((b, k) => (
                    <li key={k} className="flex items-center gap-1 rounded border px-2 py-1">
                      Area {k + 1}
                      <Button variant="ghost" onClick={() => edit(page, boxes[page]!.filter((_, j) => j !== k))} aria-label={`Remove area ${k + 1} on page ${page + 1}`}>✕</Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="apply-heading" className="space-y-3 rounded-2xl border bg-card p-4">
              <h2 id="apply-heading" className="font-semibold">Apply redaction</h2>
              <p className="text-sm text-muted-foreground">
                {total ? `${total} area${total === 1 ? "" : "s"} on page${redactedPages.length === 1 ? "" : "s"} ${redactedPages.map((i) => i + 1).join(", ")}.` : "Nothing marked yet."}{" "}
                All pages become images. Visible content outside the boxes stays readable. Searchable text, links, forms, annotations and document metadata are removed. Screen readers cannot read the exported images.
              </p>
              {uncovered && <p role="alert">A search match is uncovered. Mark it again, black out its page or clear all marks to start over.</p>}
              {query.trim() && <p>Find and mark the text or clear the search field before saving.</p>}
              <Field label="Quality of redacted pages" className="max-w-xs">
                {(p) => (
                  <select {...p} className={inputClass} value={dpi} onChange={(e) => { invalidate(); setDpi(Number(e.target.value)); }}>
                    <option value={100}>100 DPI (smaller file)</option>
                    <option value={150}>150 DPI</option>
                    <option value={200}>200 DPI</option>
                    <option value={300}>300 DPI (print quality)</option>
                  </select>
                )}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={!total || uncovered || Boolean(busy) || Boolean(query.trim())} onClick={() => void run()}>
                  {busy ?? "Redact and save"}
                </Button>
                {(total > 0 || uncovered) && !busy && <Button variant="ghost" onClick={() => { invalidate(); setBoxes({}); setMatches({}); setFound(null); setQuery(""); }}>Clear all marks</Button>}
              </div>
              <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{busy ?? ""}</p>
            </section>
          </fieldset>
          {busy && <Button variant="ghost" onClick={() => { invalidate(); setBusy(null); }}>Cancel</Button>}
        </>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={() => { list.clear(); setResults([]); }} results={results} zipName="redacted.zip" error={error} />
    </div>
  );
}

/** A page picture with the marked boxes over it; dragging draws a new box. */
function PageCanvas({ doc, index, boxes, onBox }: { doc: NonNullable<ReturnType<typeof usePdfList>["items"][number]["view"]>; index: number; boxes: Box[]; onBox: (b: Box) => void }) {
  const [img, setImg] = useState<{ url: string; w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true, url: string | null = null;
    void (async () => {
      const vp = (await doc.getPage(index + 1)).getViewport({ scale: 1 });
      const { canvas } = await renderPage(doc, index, (VIEW_WIDTH * 2 * 72) / vp.width, "redaction");
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      canvas.width = canvas.height = 0;
      if (!blob && live) setFailed(true);
      if (blob && live) {
        url = URL.createObjectURL(blob);
        setImg({ url, w: vp.width, h: vp.height });
      }
    })().catch(() => { if (live) setFailed(true); });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc, index]);

  /** Pointer position in page points. */
  const at = (e: ReactPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const k = img!.w / r.width;
    return { x: Math.min(Math.max(0, (e.clientX - r.left) * k), img!.w), y: Math.min(Math.max(0, (e.clientY - r.top) * img!.h / r.height), img!.h) };
  };

  if (failed) return <p role="alert">This page could not be displayed. Choose a readable PDF before sharing.</p>;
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
      onPointerUp={(e) => {
        if (drag) {
          const p = at(e);
          const b = { x: Math.min(drag.x0, p.x), y: Math.min(drag.y0, p.y), width: Math.abs(p.x - drag.x0), height: Math.abs(p.y - drag.y0) };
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
