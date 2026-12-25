import { useEffect, useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { deleteOrder, openPdf, pickPages, savePdf } from "../engine";
import { inkOf } from "../engine/forms";
import { renderPage } from "../browser/pdfjs";
import { errorText, outName, PageThumb, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

/** Finds pages with nothing on them and removes the ones the person confirms. */
export default function BlankPages() {
  const list = usePdfList(false), it = list.ready[0];
  const [ink, setInk] = useState<number[]>([]), [level, setLevel] = useState(0.1), [chosen, setChosen] = useState<ReadonlySet<number>>(new Set()), [busy, setBusy] = useState(""), [failed, setFailed] = useState("");
  const { results, setResults, error, setError } = usePdfResults([list.items, chosen]);
  useEffect(() => {
    setInk([]); setChosen(new Set()); setFailed(""); setBusy("");
    if (!it?.view) return;
    let live = true; const view = it.view, found: number[] = [];
    void (async () => {
      for (let i = 0; i < it.pages!; i++) {
        const { canvas } = await renderPage(view, i, 50, "display"), data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
        canvas.width = canvas.height = 0; if (!live) return;
        found.push(inkOf(data)); setBusy(`Looking at page ${i + 1} of ${it.pages}…`);
      }
      setInk(found); setBusy("");
    })().catch(e => { if (live) { setBusy(""); setFailed(errorText(e)); } });
    return () => { live = false; };
  }, [it?.id, it?.view, it?.pages]);
  const blank = ink.flatMap((n, i) => n <= level ? [i] : []);
  useEffect(() => { setChosen(new Set(ink.flatMap((n, i) => n <= level ? [i] : []))); }, [ink, level]);
  const all = chosen.size === ink.length;
  const run = async () => {
    setBusy("Saving…"); setError(null);
    try { const doc = await openPdf(it!.bytes!, it!.password), out = await pickPages(doc, deleteOrder(doc.getPageCount(), new Set(chosen)).map(index => ({ index }))); setResults([{ name: outName(it!.file.name, "-no-blanks"), blob: pdfBlob(await savePdf(out)), note: `${out.getPageCount()} page${out.getPageCount() === 1 ? "" : "s"} kept` }]); }
    catch (e) { setError(errorText(e)); }
    setBusy("");
  };
  return <div className="space-y-4">
    <PdfPicker multiple={false} label="Choose a PDF" onFiles={list.add} />
    <PdfFileList list={list} label="Chosen PDF" />
    <p role="status" className="text-sm">{busy || (ink.length ? blank.length ? `${blank.length} blank page${blank.length === 1 ? "" : "s"} found.` : "No blank pages found." : "")}</p>
    {failed && <p role="alert" className="text-sm font-medium text-destructive">{failed}</p>}
    {it?.view && ink.length > 0 && <section aria-label="Blank pages" className="space-y-4 rounded-2xl border bg-card p-4">
      <Field label="How strict" className="max-w-sm">{p => <select {...p} className={inputClass} value={level} onChange={e => setLevel(Number(e.target.value))}><option value={0.1}>Only empty pages</option><option value={2}>Also pages with small specks (scans)</option><option value={8}>Also pages with a line or a page number</option></select>}</Field>
      {blank.length > 0 && <>
        <p className="text-sm">Ticked pages will be deleted. Look at each one first: faint pencil or very light text can look blank.</p>
        <ul className="flex flex-wrap gap-3">{blank.map(i => <li key={i}><label className="block space-y-1 text-sm"><PageThumb doc={it.view!} index={i} width={120} alt={`Page ${i + 1}`} /><span className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" checked={chosen.has(i)} onChange={e => setChosen(s => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n; })} />Page {i + 1}</span></label></li>)}</ul>
        {all && <p className="text-sm font-medium">Every page is ticked. Untick at least one to keep.</p>}
        <Button variant="primary" disabled={!!busy || !chosen.size || all} onClick={() => void run()}>Delete {chosen.size} page{chosen.size === 1 ? "" : "s"}</Button>
      </>}
    </section>}
    <PdfResults busy={!!busy} onRestart={list.clear} results={results} zipName="no-blanks.zip" error={error} />
  </div>;
}
