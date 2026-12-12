import { useToolText } from "@platform/ui";
import { useEffect, useRef, useState } from "react";
import { Button, downloadFile, Field, inputClass } from "@platform/ui";
import { ComparePreview, DEFAULT_AREA, DEFAULT_DONOR, RepairArea, RepairClient, RepairControls, useBlobUrl, type PercentRect, type RepairMethod } from "@platform/image-tools/repair";
import { addRasterPage, newPdf, openPdf, parseRanges, pickPages, savePdf } from "../engine";
import { canvasToBlob, openForView, pageText, renderPage } from "../browser/pdfjs";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";

export default function PdfWatermark() {
  const tx = useToolText();
  const list = usePdfList(false), item = list.ready[0];
  const [page, setPage] = useState(0);
  const [scope, setScope] = useState("all");
  const [range, setRange] = useState("");
  const [area, setArea] = useState<PercentRect>(DEFAULT_AREA);
  const [donor, setDonor] = useState(DEFAULT_DONOR);
  const [method, setMethod] = useState<RepairMethod>("blend");
  const [original, setOriginal] = useState<{ blob: Blob; width: number; height: number } | null>(null);
  const [after, setAfter] = useState<Blob | null>(null);
  const [results, setResults] = useState<PdfResult[]>([]);
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = useRef(new RepairClient()), abort = useRef<AbortController | null>(null);
  const beforeUrl = useBlobUrl(original?.blob ?? null), afterUrl = useBlobUrl(after);
  const invalidate = () => { setAfter(null); setResults([]); setError(null); };
  useEffect(() => { abort.current?.abort(); setPage(0); setOriginal(null); setAfter(null); setResults([]); setError(null); }, [item?.id]);
  useEffect(() => () => { abort.current?.abort(); client.current.dispose(); }, []);
  useEffect(() => {
    let active = true;
    setOriginal(null); setAfter(null); setResults([]); setLoading(true);
    if (!item?.view) { setLoading(false); return; }
    void (async () => {
      try {
        const vp = (await item.view!.getPage(page + 1)).getViewport({ scale: 1 });
        const { canvas } = await renderPage(item.view!, page, Math.min(100, 72 * Math.sqrt(12_000_000 / (vp.width * vp.height))));
        try {
          const blob = await canvasToBlob(canvas, "image/png");
          if (active) setOriginal({ blob, width: canvas.width, height: canvas.height });
        } finally { canvas.width = canvas.height = 0; }
      } catch (e) { if (active) setError(errorText(e)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [item?.view, page]);

  const repair = async (index: number, signal: AbortSignal) => {
    const view = item!.view!;
    const vp = (await view.getPage(index + 1)).getViewport({ scale: 1 });
    // Bound full-page memory to 12 MP. Display the selected percentage at exactly the export resolution.
    const dpi = Math.min(150, 72 * Math.sqrt(12_000_000 / (vp.width * vp.height)));
    const { canvas } = await renderPage(view, index, dpi);
    try {
      const context = canvas.getContext("2d"); if (!context) throw new Error("The browser could not create a drawing surface.");
      await client.current.paint(context, canvas.width, canvas.height, area, method, donor, signal);
      const blob = await canvasToBlob(canvas, "image/png");
      return { blob, px: [canvas.width, canvas.height] as [number, number], pt: [vp.width, vp.height] as [number, number] };
    } finally { canvas.width = canvas.height = 0; }
  };
  const selectedPages = () => {
    if (scope === "current") return [page];
    if (scope === "all") return Array.from({ length: item!.pages! }, (_, i) => i);
    const parsed = parseRanges(range, item!.pages!);
    if (!parsed.ok) throw new Error(parsed.error);
    return [...new Set(parsed.ranges.flat())];
  };
  const run = async (preview: boolean) => {
    if (!item?.view || !item.bytes) return;
    setError(null); setResults([]); setAfter(null);
    const ctrl = abort.current = new AbortController(); setBusy(preview ? "Preparing repair preview…" : "Preparing new PDF…");
    try {
      if (preview) { const result = await repair(page, ctrl.signal); if (!ctrl.signal.aborted) setAfter(result.blob); }
      else {
        const selected = new Set(selectedPages());
        if (selected.size > 200) throw new Error("Process up to 200 pages at a time. Choose a smaller custom range.");
        const source = await openPdf(item.bytes, item.password), output = await newPdf();
        let copied: number[] = [], outputBytes = 0;
        const flush = async () => { if (copied.length) await pickPages(source, copied.map((index) => ({ index })), output); copied = []; };
        for (let i = 0; i < item.pages!; i++) {
          if (ctrl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
          if (!selected.has(i)) { copied.push(i); continue; }
          await flush(); setBusy(`Replacing area on page ${i + 1} of ${item.pages}…`);
          const result = await repair(i, ctrl.signal);
          outputBytes += result.blob.size;
          if (outputBytes > 200_000_000) throw new Error("The new page images exceed 200 MB. Choose fewer pages per run.");
          await addRasterPage(output, { bytes: new Uint8Array(await result.blob.arrayBuffer()), kind: "png", px: result.px, pt: result.pt });
        }
        await flush(); setBusy("Saving and checking new PDF…");
        const bytes = await savePdf(output);
        const check = await openForView(bytes);
        try {
          if (check.numPages !== item.pages) throw new Error("The saved page count could not be verified.");
          for (const index of selected) if ((await pageText(check, index)).trim()) throw new Error("A processed page still contains underlying text. Nothing was saved.");
        } finally { void check.loadingTask.destroy(); }
        if (!ctrl.signal.aborted) setResults([{ name: outName(item.file.name, "-cleaned"), blob: pdfBlob(bytes), note: `${selected.size} pages repaired as pictures. Original file unchanged. Review the downloaded copy; covered detail cannot be recovered.` }]);
      }
    } catch (e) { setError(ctrl.signal.aborted ? "Cancelled." : errorText(e)); }
    finally { setBusy(""); abort.current = null; }
  };
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">{tx("Replace a small watermark area with estimated surrounding colours or a clean patch. Processed pages become pictures and lose selectable text, links, fields and screen-reader text. This cannot recover text beneath a mark. Everything stays on this device.")}</p>
    <p className="text-sm">{tx("Use only on documents you own or have permission to modify. Large or diagonal marks over detailed content may leave visible patches.")}</p>
    <PdfPicker multiple={false} label={tx("Choose a PDF")} onFiles={list.add} disabled={!!busy} /><PdfFileList list={list} label={tx("Chosen PDF")} />
    {item?.view && <>
      <fieldset disabled={!!busy || loading} className="flex flex-wrap items-center gap-2 text-sm"><legend className="sr-only">{tx("Preview page")}</legend><Button disabled={page === 0} onClick={() => setPage(page - 1)}>{tx("Previous page")}</Button><span>{tx("Page {page} of {total}", { page: page + 1, total: item.pages ?? item.view.numPages })}</span><Button disabled={page >= item.pages! - 1} onClick={() => setPage(page + 1)}>{tx("Next page")}</Button></fieldset>
      <RepairControls area={area} onArea={(v) => { invalidate(); setArea(v); }} method={method} onMethod={(v) => { invalidate(); setMethod(v); }} donor={donor} onDonor={(v) => { invalidate(); setDonor(v); }} disabled={!!busy} />
      {original && beforeUrl && <RepairArea src={beforeUrl} width={original.width} height={original.height} area={area} onArea={(v) => { invalidate(); setArea(v); }} donor={method === "patch" ? donor : undefined} disabled={!!busy} label={`Original page ${page + 1}`} />}
      {afterUrl && beforeUrl && original && <ComparePreview before={beforeUrl} after={afterUrl} width={original.width} height={original.height} label={`Before and after repair — page ${page + 1}`} />}
      <fieldset disabled={!!busy} className="space-y-3"><legend className="font-semibold">{tx("Pages to process")}</legend><Field label={tx("Apply the same area to")}>{(p) => <select {...p} className={inputClass} value={scope} onChange={(e) => { setResults([]); setScope(e.target.value); }}><option value="all">{tx("All pages")}</option><option value="current">{tx("Current page only")}</option><option value="range">{tx("Custom page range")}</option></select>}</Field>{scope === "range" && <Field label={tx("Page range")} hint={tx("For example 1-3, 5. Up to 200 processed pages per run.")}>{(p) => <input {...p} className={inputClass} value={range} onChange={(e) => { setResults([]); setRange(e.target.value); }} />}</Field>}<p className="text-sm text-muted-foreground">{tx("Preview each affected page first. The area uses the same percentages on every selected page, even when page sizes differ. Untouched pages keep their content. Bookmarks, document metadata and form fields are not carried over. Digital signatures become invalid.")}</p></fieldset>
      <div className="flex flex-wrap gap-2"><Button disabled={!!busy || loading} onClick={() => void run(true)}>{tx("Preview repair")}</Button><Button variant="primary" disabled={!!busy || loading || !after} onClick={() => void run(false)}>{tx("Repair and save PDF")}</Button><Button disabled={!!busy} onClick={() => { invalidate(); setArea(DEFAULT_AREA); setDonor(DEFAULT_DONOR); setMethod("blend"); }}>{tx("Reset")}</Button><Button disabled={!!busy || (!after && !results.length)} onClick={invalidate}>{tx("Undo repair")}</Button><Button disabled={!!busy} onClick={() => downloadFile(item.file.name, item.file)}>{tx("Download original")}</Button>{busy && <Button onClick={() => abort.current?.abort()}>{tx("Cancel")}</Button>}</div>
      {!after && !busy && <p className="text-sm text-muted-foreground">{tx("Preview the repair before saving a new PDF. Each retry starts from the original.")}</p>}
    </>}
    <p role="status" className="text-sm text-muted-foreground">{tx(busy || (loading ? "Loading preview…" : ""))}</p>{(busy || loading) && <progress aria-label={tx("PDF repair progress")} className="w-full" />}<PdfResults busy={Boolean(busy)} onRestart={() => { list.clear(); setResults([]); }} results={results} error={error} zipName="cleaned.zip" />
  </div>;
}
