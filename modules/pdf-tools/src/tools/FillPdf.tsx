import { useEffect, useState } from "react";
import { Button, inputClass } from "@platform/ui";
import { openPdf, savePdf } from "../engine";
import { fillForm, readForm, type FormField, type FormValue } from "../engine/forms";
import { errorText, outName, PageThumb, pdfBlob, PdfFileList, PdfPicker, PdfPreview, PdfResults, usePdfList, type PdfItem } from "../components/pdf-list";
import { usePdfOutput, usePdfResults } from "../components/usePdfOutput";

/** Fills the fields of a PDF form. */
export default function FillPdf() {
  const list = usePdfList(false), it = list.ready[0];
  return <div className="space-y-4">
    <PdfPicker multiple={false} label="Choose a PDF form" onFiles={list.add} />
    <PdfFileList list={list} label="Chosen PDF" />
    {it?.view && <Form key={it.id} item={it} onRestart={list.clear} />}
  </div>;
}

function Form({ item, onRestart }: { item: PdfItem; onRestart: () => void }) {
  const [fields, setFields] = useState<FormField[] | null>(null), [failed, setFailed] = useState("");
  const [values, setValues] = useState<ReadonlyMap<string, FormValue>>(new Map()), [flatten, setFlatten] = useState(false), [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([values, flatten]);
  const [shown, setShown] = usePdfOutput<Blob | null>([values, flatten], null);
  useEffect(() => { let live = true; openPdf(item.bytes!, item.password).then(readForm).then(f => { if (live) setFields(f); }, e => { if (live) setFailed(errorText(e)); }); return () => { live = false; }; }, [item]);
  if (failed) return <p role="alert" className="text-sm font-medium text-destructive">{failed}</p>;
  if (!fields) return <p role="status" className="text-sm">Reading the form…</p>;
  const usable = fields.filter(f => !f.readOnly);
  if (!usable.length) return <p role="alert" className="rounded-xl border bg-card p-4 text-sm">This PDF has no fields to fill. It may be a scan or a printed form. Use <a className="font-medium text-primary underline" href="/annotate-pdf">Annotate PDF</a> to write on it instead.</p>;
  const set = (name: string, v: FormValue) => setValues(m => new Map(m).set(name, v));
  const missing = usable.filter(f => { const v = values.get(f.name) ?? f.value; return f.required && (Array.isArray(v) ? !v.length : !v); });
  const run = async () => {
    setBusy(true);
    const { setResults, setError } = beginExport();
    try {
      const doc = await openPdf(item.bytes!, item.password); await fillForm(doc, new Map(values), flatten);
      const blob = pdfBlob(await savePdf(doc));
      const name = outName(item.file.name, "-filled").replace(/(?:-filled){2,}\.pdf$/i, "-filled.pdf");
      setShown(blob); setResults([{ name, blob }]);
    } catch (e) { setError(e instanceof Error && /^(Form fields can|This form cannot)/.test(e.message) ? e.message : errorText(e)); }
    setBusy(false);
  };
  const pages = [...new Set(usable.map(f => f.page))];
  return <form className="space-y-4" onSubmit={e => { e.preventDefault(); void run(); }}>
    {pages.map(p => <section key={p} aria-label={`Page ${p + 1}`} className="grid gap-4 rounded-2xl border bg-card p-4 md:grid-cols-[14rem_1fr]">
      <div><h2 className="mb-2 font-semibold">Page {p + 1}</h2><PageThumb doc={item.view!} index={p} width={220} alt={`Page ${p + 1}`} /></div>
      <div className="min-w-0 space-y-3">{usable.filter(f => f.page === p).map((f, i) => {
        const id = `field-${p}-${i}`, v = values.get(f.name) ?? f.value;
        if (f.kind === "check") return <label key={f.name} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={!!v} onChange={e => set(f.name, e.target.checked)} /><span className="break-words">{f.label}</span></label>;
        return <div key={f.name} className="space-y-1"><label htmlFor={id} className="block break-words text-sm font-medium">{f.label}{f.required && " (required)"}</label>
          {f.kind === "text" ? f.multiline ? <textarea id={id} rows={3} maxLength={f.max} className={inputClass} value={String(v)} onChange={e => set(f.name, e.target.value)} /> : <input id={id} autoComplete="off" maxLength={f.max} className={inputClass} value={String(v)} onChange={e => set(f.name, e.target.value)} />
            : f.free ? <><input id={id} list={`${id}-list`} autoComplete="off" className={inputClass} value={(v as string[])[0] ?? ""} onChange={e => set(f.name, e.target.value ? [e.target.value] : [])} /><datalist id={`${id}-list`}>{f.options.map(o => <option key={o} value={o} />)}</datalist></>
            : <select id={id} multiple={f.many} className={inputClass} value={f.many ? v as string[] : (v as string[])[0] ?? ""} onChange={e => set(f.name, [...e.target.selectedOptions].map(o => o.value).filter(Boolean))}>{!f.many && <option value="">Not chosen</option>}{f.options.map(o => <option key={o} value={o}>{o}</option>)}</select>}
        </div>;
      })}</div>
    </section>)}
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={flatten} onChange={e => setFlatten(e.target.checked)} />Lock the answers so that they can't be changed in the new file</label>
    {missing.length > 0 && <p className="text-sm">Still empty: {missing.slice(0, 5).map(f => f.label).join(", ")}{missing.length > 5 ? ` and ${missing.length - 5} more` : ""}.</p>}
    <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save filled PDF"}</Button>
    <PdfResults busy={busy} onRestart={onRestart} results={results} zipName="filled.zip" error={error} />
    {shown && <PdfPreview blob={shown} />}
  </form>;
}
