import { beginToolOperation } from "@platform/core";
import { useState } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { PdfPreview, PdfResults, type PdfResult } from "@platform/pdf-tools/results";
import { missing, PAPERS, textHtml, type Paper, type PaperField, type Values } from "./engine";

const start = (p: Paper): Values => Object.fromEntries(p.fields.map(f => [f.key, f.def ?? ""]));

/** Fill in a form, check the wording where there is any, and save a PDF. */
export default function PaperMaker({ id }: { id: string }) {
  const tx = useToolText();
  const papers = PAPERS[id]!;
  const [paper, setPaper] = useState(papers[0]!);
  const [values, setValues] = useState(() => start(paper));
  const [photo, setPhoto] = useState<Uint8Array | null>(null);
  const [text, setText] = useState("");
  const [results, setResults] = useState<PdfResult[]>([]);
  const [error, setError] = useState<string | null>(null), [status, setStatus] = useState(""), [busy, setBusy] = useState(false);

  const clear = () => { setResults([]); setError(null); setStatus(""); };
  const set = (key: string, value: string) => { clear(); setText(""); setValues(v => ({ ...v, [key]: value })); };
  const choose = (next: Paper) => { clear(); setText(""); setPaper(next); setValues(v => ({ ...start(next), ...Object.fromEntries(next.fields.filter(f => v[f.key]).map(f => [f.key, v[f.key]!])) })); };
  const attempt = async (work: (operation: ReturnType<typeof beginToolOperation>) => Promise<void> | void) => {
    clear();
    const gaps = missing(paper, values);
    if (gaps.length) return setError(`${tx("Fill in:")} ${gaps.map(g => tx(g)).join(", ")}`);
    const operation = beginToolOperation();
    setBusy(true);
    try { await work(operation); } catch (e) { operation.failure(); setError(e instanceof Error ? tx(e.message) : tx("This could not be made. Check the form and try again.")); }
    setBusy(false);
  };
  const pdf = (html: string) => attempt(async operation => {
    setStatus(tx("Making PDF…"));
    const { htmlToPdf } = await import("@platform/pdf-tools/html-pdf");
    const r = await htmlToPdf(html, { css: paper.css, landscape: paper.landscape, margin: paper.margin, size: paper.size, footer: paper.notice, files: photo && values.photo ? { photo } : {} });
    setStatus(""); setResults([{ operation, name: `${paper.file}.pdf`, blob: r.blob, note: tx(r.pages === 1 ? "{pages} page" : "{pages} pages", { pages: r.pages }) }]);
  });

  const input = (f: PaperField) => (
    <Field key={f.key} label={f.optional ? `${tx(f.label)} (${tx("optional")})` : tx(f.label)} hint={f.hint && tx(f.hint)} className={f.wide ? "sm:col-span-2" : ""}>
      {p => f.type === "area" ? <textarea {...p} rows={3} className={inputClass} value={values[f.key]} onChange={e => set(f.key, e.target.value)} />
        : f.type === "select" ? <select {...p} className={inputClass} value={values[f.key]} onChange={e => set(f.key, e.target.value)}>{f.choices!.map(([k, l]) => <option key={k} value={k}>{tx(l)}</option>)}</select>
        : f.type === "photo" ? <input {...p} type="file" accept="image/jpeg,image/png,image/webp" className={inputClass} onChange={async e => {
          const file = e.target.files?.[0];
          if (file && file.size > 15 * 1024 * 1024) { e.target.value = ""; set(f.key, ""); setError(tx("Choose a photo of 15 MB or less.")); return; }
          setPhoto(file ? new Uint8Array(await file.arrayBuffer()) : null); set(f.key, file?.name ?? "");
        }} />
        : <input {...p} type={f.type === "number" ? "text" : f.type ?? "text"} inputMode={f.type === "number" ? "decimal" : undefined} placeholder={f.type === "month" ? "2026-04" : undefined} autoComplete="off" className={inputClass} value={values[f.key]} onChange={e => set(f.key, e.target.value)} />}
    </Field>);

  return (
    <div className="space-y-4">
      <form className="space-y-4 rounded-2xl border bg-card p-4" onSubmit={e => { e.preventDefault(); if (paper.html) void attempt(() => pdf(paper.html!(values))); else void attempt(() => setText(paper.text!(values))); }}>
        {papers.length > 1 && <Field label={tx("Letter")}>{p => <select {...p} className={inputClass} value={paper.id} onChange={e => choose(papers.find(x => x.id === e.target.value)!)}>{papers.map(x => <option key={x.id} value={x.id}>{tx(x.name)}</option>)}</select>}</Field>}
        <div className="grid gap-3 sm:grid-cols-2">{paper.fields.map(input)}</div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={busy}>{paper.html ? tx("Make PDF") : tx("Write the draft")}</Button>
          <Button disabled={busy} onClick={() => { clear(); setText(""); setPhoto(null); setValues({ ...start(paper), ...Object.fromEntries(paper.fields.filter(f => f.example).map(f => [f.key, f.example!])) }); }}>{tx("Fill with an example")}</Button>
          <Button variant="ghost" disabled={busy} onClick={() => { clear(); setText(""); setPhoto(null); setValues(start(paper)); }}>{tx("Clear")}</Button>
        </div>
      </form>
      {text && <section aria-label={tx("Draft")} className="space-y-3 rounded-2xl border bg-card p-4">
        <Field label={tx("Read it and change anything you need")}>{p => <textarea {...p} rows={18} className={`${inputClass} font-mono text-sm`} value={text} onChange={e => { clear(); setText(e.target.value); }} />}</Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy || !text.trim()} onClick={() => void pdf(textHtml(text))}>{tx("Make PDF")}</Button>
          <Button onClick={() => void navigator.clipboard.writeText(paper.notice ? `${text.trimEnd()}\n\n${paper.notice}\n` : text).then(() => setStatus(tx("Copied")), () => setStatus(tx("Your browser blocked copying. Select the text and copy it yourself.")))}>{tx("Copy")}</Button>
        </div>
      </section>}
      {paper.notice && <p className="text-sm text-muted-foreground">{tx("Printed at the foot of each page:")} <span lang="en" dir="ltr">{paper.notice}</span></p>}
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
      <PdfResults results={results} zipName={`${paper.file}.zip`} error={error} />
      {results[0] && <PdfPreview blob={results[0].blob} />}
    </div>
  );
}
