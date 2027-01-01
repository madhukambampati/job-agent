import { useEffect, useRef, useState } from "react";
import { Button } from "@platform/ui";
import { deleteOrder, openPdf, pickPages, savePdf } from "../engine";
import { judgePage } from "../engine/forms";
import { pageSigns } from "../browser/pdfjs";
import { errorText, outName, PageThumb, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

type Judged = ReturnType<typeof judgePage>;
const pagesText = (n: number) => `${n} page${n === 1 ? "" : "s"}`;
const listed = (pages: number[]) => `page${pages.length === 1 ? "" : "s"} ${pages.map(i => i + 1).join(", ")}`;

/** Finds pages with nothing on them and removes the ones the person picks and then confirms. */
export default function BlankPages() {
  const list = usePdfList(false), it = list.ready[0];
  const [judged, setJudged] = useState<Judged[]>([]), [chosen, setChosen] = useState<ReadonlySet<number>>(new Set()), [asking, setAsking] = useState(false), [busy, setBusy] = useState(""), [failed, setFailed] = useState("");
  const { results, error, beginExport } = usePdfResults([list.items, chosen]);
  const question = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    setJudged([]); setChosen(new Set()); setAsking(false); setFailed(""); setBusy("");
    if (!it?.view) return;
    let live = true; const view = it.view, found: Judged[] = [];
    void (async () => {
      for (let i = 0; i < it.pages!; i++) {
        setBusy(`Looking at page ${i + 1} of ${it.pages}…`);
        found.push(judgePage(await pageSigns(view, i))); if (!live) return;
      }
      setJudged(found); setChosen(new Set(found.flatMap((p, i) => p.state === "blank" ? [i] : []))); setBusy("");
    })().catch(e => { if (live) { setBusy(""); setFailed(errorText(e)); } });
    return () => { live = false; };
  }, [it?.id, it?.view, it?.pages]);
  useEffect(() => { if (asking) question.current?.focus(); }, [asking]);

  const of = (state: Judged["state"]) => judged.flatMap((p, i) => p.state === state ? [i] : []);
  const blank = of("blank"), unsure = of("unsure"), kept = of("keep"), going = [...chosen].sort((a, b) => a - b), all = going.length === judged.length;
  const tick = (i: number, on: boolean) => { setAsking(false); setChosen(s => { const n = new Set(s); if (on) n.add(i); else n.delete(i); return n; }); };
  const run = async () => {
    setAsking(false); setBusy("Saving…");
    const { setResults, setError } = beginExport();
    try { const doc = await openPdf(it!.bytes!, it!.password), out = await pickPages(doc, deleteOrder(doc.getPageCount(), new Set(going)).map(index => ({ index }))); setResults([{ name: outName(it!.file.name, "-no-blanks"), blob: pdfBlob(await savePdf(out)), note: `${pagesText(out.getPageCount())} kept` }]); }
    catch (e) { setError(errorText(e)); }
    setBusy("");
  };
  const group = (title: string, hint: string, pages: number[]) => pages.length > 0 && <section aria-label={title} className="space-y-2">
    <h2 className="font-semibold">{title}</h2><p className="text-sm">{hint}</p>
    <ul className="flex flex-wrap gap-4">{pages.map(i => <li key={i} className="w-36"><label className="block space-y-1 text-sm"><PageThumb doc={it!.view!} index={i} width={140} alt={`Preview of page ${i + 1}`} /><span className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" disabled={!!busy} checked={chosen.has(i)} onChange={e => tick(i, e.target.checked)} />Page {i + 1}</span></label><p className="text-xs text-muted-foreground">{judged[i]!.reason}</p></li>)}</ul>
  </section>;
  return <div className="space-y-4">
    <PdfPicker multiple={false} label="Choose a PDF" onFiles={list.add} />
    <PdfFileList list={list} label="Chosen PDF" />
    <p role="status" className="text-sm">{busy || (judged.length ? `${blank.length || "No"} blank page${blank.length === 1 ? "" : "s"} found.${unsure.length ? ` ${pagesText(unsure.length)} to check yourself.` : ""}` : "")}</p>
    {failed && <p role="alert" className="text-sm font-medium text-destructive">{failed}</p>}
    {it?.view && judged.length > 0 && <div className="space-y-5 rounded-2xl border bg-card p-4">
      {group("Blank pages", "These are ticked. Untick any page you want to keep.", blank)}
      {group("Pages to check yourself", "These stay in your PDF unless you tick them.", unsure)}
      {kept.length > 0 && <details className="text-sm"><summary className="cursor-pointer font-medium">{pagesText(kept.length)} with content, always kept</summary><ul className="mt-2 max-h-60 list-disc overflow-auto ps-6">{kept.map(i => <li key={i}>Page {i + 1}: {judged[i]!.reason}</li>)}</ul></details>}
      {all && <p className="text-sm font-medium">Every page is ticked. Untick at least one to keep.</p>}
      {(blank.length > 0 || unsure.length > 0) && !asking && <Button variant="primary" disabled={!!busy || !going.length || all} onClick={() => setAsking(true)}>Delete {pagesText(going.length)}…</Button>}
      {asking && <section role="group" aria-labelledby="confirm-delete" className="space-y-3 rounded-xl border-2 border-destructive p-4">
        <h2 id="confirm-delete" ref={question} tabIndex={-1} className="font-semibold">Delete {listed(going)}?</h2>
        <p className="text-sm">{pagesText(judged.length - going.length)} will be kept. Your original file does not change.</p>
        <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => void run()}>Yes, delete {listed(going)}</Button><Button onClick={() => setAsking(false)}>Cancel</Button></div>
      </section>}
    </div>}
    <PdfResults busy={!!busy} onRestart={list.clear} results={results} zipName="no-blanks.zip" error={error} />
  </div>;
}
