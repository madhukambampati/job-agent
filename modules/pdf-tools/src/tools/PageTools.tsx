import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { deleteOrder, describePages, duplicateOrder, interleaveOrder, newPdf, oddEvenOrder, openPdf, pickPages, reverseOrder, rotatePages, savePdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";
import { PagesField, usePagesValue } from "../components/pages-field";

export type PageMode = "delete" | "rotate" | "reverse" | "duplicate" | "odd-even" | "interleave";

const ACTION: Record<PageMode, string> = { delete: "Delete pages", rotate: "Rotate pages", reverse: "Reverse page order", duplicate: "Duplicate pages", "odd-even": "Extract pages", interleave: "Merge front and back scans" };

/** One-step page jobs on a PDF: delete, rotate, reverse, duplicate, odd/even pages, and interleaving two scans. */
export default function PageTools({ mode }: { mode: PageMode }) {
  const two = mode === "interleave";
  const list = usePdfList(two);
  const [pagesText, setPagesText] = useState("");
  const [angle, setAngle] = useState<90 | 180 | 270>(90);
  const [copies, setCopies] = useState(1);
  const [placement, setPlacement] = useState<"after" | "end">("after");
  const [which, setWhich] = useState<"odd" | "even">("odd");
  const [backsReversed, setBacksReversed] = useState(true);
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([list.items, mode, pagesText, angle, copies, placement, which, backsReversed]);
  const it = list.ready[0];
  const needsPages = mode === "delete" || mode === "duplicate" || mode === "rotate";
  const pv = usePagesValue(pagesText, it?.pages, mode === "rotate");
  const canRun = two ? list.ready.length === 2 : !!it && (!needsPages || (pv.set !== null && (mode === "rotate" || pv.set.size > 0)));

  const run = async () => {
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      if (two) {
        const [a, b] = list.ready as [typeof it & object, typeof it & object];
        const [da, db] = [await openPdf(a.bytes!, a.password), await openPdf(b.bytes!, b.password)];
        const order = interleaveOrder(da.getPageCount(), db.getPageCount(), backsReversed);
        const out = await newPdf();
        // Copy page by page so the order alternates between the two files.
        for (const p of order) await pickPages(p.doc === 0 ? da : db, [{ index: p.index }], out);
        setResults([{ name: outName(a.file.name, "-interleaved"), blob: pdfBlob(await savePdf(out)), note: `${order.length} pages` }]);
        return;
      }
      const n = it!.pages!;
      const src = await openPdf(it!.bytes!, it!.password);
      let bytes: Uint8Array, note: string, suffix: string;
      if (mode === "rotate") {
        const targets = pv.set!.size ? [...pv.set!] : src.getPageIndices();
        rotatePages(src, targets, angle);
        bytes = await savePdf(src); note = `${targets.length} page${targets.length === 1 ? "" : "s"} rotated`; suffix = "-rotated";
      } else {
        const order = mode === "delete" ? deleteOrder(n, pv.set!) : mode === "reverse" ? reverseOrder(n) : mode === "duplicate" ? duplicateOrder(n, pv.set!, copies, placement) : oddEvenOrder(n, which);
        if (!order.length) throw new Error("There are no such pages in this PDF.");
        bytes = await savePdf(await pickPages(src, order.map((index) => ({ index }))));
        note = `${order.length} page${order.length === 1 ? "" : "s"}`;
        suffix = mode === "delete" ? "-pages-removed" : mode === "reverse" ? "-reversed" : mode === "duplicate" ? "-duplicated" : `-${which}-pages`;
        if (mode === "delete") note += ` (removed ${describePages([...pv.set!])})`;
      }
      setResults([{ name: outName(it!.file.name, suffix), blob: pdfBlob(bytes), note }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={two} label={two ? "Choose the fronts PDF, then the backs PDF" : "Choose a PDF"} onFiles={list.add} disabled={busy} />
      <PdfFileList list={list} reorder={two} label={two ? "Fronts first, then backs" : "Chosen PDF"} />
      {(two ? list.ready.length > 0 : it) && (
        <section aria-labelledby="page-options" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="page-options" className="font-semibold">Options</h2>
          {mode === "delete" && <PagesField label="Pages to delete" value={pagesText} onChange={setPagesText} error={pv.error} hint={`This PDF has ${it?.pages} pages. For example 2, 5-7.`} />}
          {mode === "duplicate" && (
            <>
              <PagesField label="Pages to duplicate" value={pagesText} onChange={setPagesText} error={pv.error} hint={`This PDF has ${it?.pages} pages.`} />
              <div className="grid max-w-md gap-3 sm:grid-cols-2">
                <Field label="Extra copies">{(p) => <select {...p} className={inputClass} value={copies} onChange={(e) => setCopies(Number(e.target.value))}>{[1, 2, 3, 4, 5, 9].map((c) => <option key={c} value={c}>{c}</option>)}</select>}</Field>
                <Field label="Put copies">{(p) => <select {...p} className={inputClass} value={placement} onChange={(e) => setPlacement(e.target.value as "after" | "end")}><option value="after">Right after each page</option><option value="end">At the end</option></select>}</Field>
              </div>
            </>
          )}
          {mode === "rotate" && (
            <div className="grid max-w-xl gap-3 sm:grid-cols-2">
              <Field label="Turn">{(p) => <select {...p} className={inputClass} value={angle} onChange={(e) => setAngle(Number(e.target.value) as 90 | 180 | 270)}><option value={90}>90° clockwise</option><option value={180}>180°</option><option value={270}>90° anticlockwise</option></select>}</Field>
              <PagesField label="Pages (empty for all)" value={pagesText} onChange={setPagesText} error={pv.error} />
            </div>
          )}
          {mode === "odd-even" && (
            <fieldset className="space-y-1 text-sm">
              <legend className="mb-1 font-medium">Keep</legend>
              {(["odd", "even"] as const).map((w) => (
                <label key={w} className="flex items-center gap-2"><input type="radio" name="odd-even" className="accent-[var(--primary)]" checked={which === w} onChange={() => setWhich(w)} /> {w === "odd" ? "Odd pages (1, 3, 5…)" : "Even pages (2, 4, 6…)"}</label>
              ))}
            </fieldset>
          )}
          {mode === "reverse" && <p className="text-sm text-muted-foreground">The last page becomes the first. Useful for scans fed in the wrong order.</p>}
          {two && (
            <>
              <p className="text-sm text-muted-foreground">Scanned the fronts of a stack, then turned it over and scanned the backs? This puts them back in order: front 1, back 1, front 2, back 2…</p>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={backsReversed} onChange={(e) => setBacksReversed(e.target.checked)} /> The backs were scanned last page first (usual when the stack is turned over)</label>
              {list.ready.length < 2 && <p className="text-sm font-medium">Add the second PDF.</p>}
            </>
          )}
          <Button variant="primary" disabled={!canRun || busy} onClick={() => void run()}>{busy ? "Working…" : ACTION[mode]}</Button>
        </section>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName="pages.zip" error={error} />
    </div>
  );
}
